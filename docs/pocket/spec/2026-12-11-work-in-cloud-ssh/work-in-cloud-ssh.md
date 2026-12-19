# Work in Cloud over SSH

**Date:** 2026-12-11
**Status:** draft — for review in the implementing PR
**Issue:** #51 (scope changed from GitHub Codespaces to personal SSH hosts)
**Spec path:** docs/pocket/spec/2026-12-11-work-in-cloud-ssh/work-in-cloud-ssh.md

---

## Summary

`work-in-cloud` is a new Enterprise-only skill plus a deterministic `pocketto-pi cloud` command group that moves `pocket-development` execution from the developer's laptop to a machine the developer already owns and reaches over SSH. The laptop pushes the Pocket traveling state, starts a detached run on the host, and may then disconnect. The host clones the execution branch into an isolated run directory, runs the coding agent the user chose (Claude Code, Codex, Pi, or a custom command), pushes the result, and records a report. Runs can be resumed from `log.json` and started on a schedule by the host's crontab.

```text
work-in-cloud     where execution happens   (SSH host, v1)
pocket-development how implementation runs  (unchanged)
create-pr          how work enters GitHub   (unchanged recorder)
Enterprise report  how the team sees it     (GitHub canonical)
```

---

## Context

### Current state

- Core and Enterprise are split (#50, `surfaces.json`). Enterprise-only CLI commands load lazily through the `cli_boundary` in `cli/index.js` (`mode`, `format` today). Enterprise-owned GitHub behavior lives in `enterprise/` behind `enterprise/cli.js preflight`.
- Enterprise mode is a `## Pocket Enterprise` fenced `key: value` block in `AGENTS.md` / `CLAUDE.md`, parsed by `cli/lib/mode.js`. It is deliberately flat.
- Pushes made on the user's behalf already need explicit consent (`--push-consent phase-branches` or `consent-push --sha`, see `skills/pocket-enterprise/references/onboarding.md`).
- `log.json` records per-task `DONE` status and `done_sha`; `pocket-development` already continues from the next pending task.
- Pocket traveling state lives under `docs/pocket/spec/<slug>/` and `docs/pocket/plans/<slug>/`. In this repository `docs/pocket/` is in `.gitignore` and existing specs and plans are force-added, so "committed" cannot be assumed.

### Problem / motivation

Issue #51 asked for remote, recoverable, auditable Pocket runs and scoped v1 to GitHub Codespaces. The owner changed the scope: v1 targets a personal server reached over SSH, because that is what individual developers and small teams actually have, it has no per-hour cost, and it allows scheduled runs while the laptop is off. Three requirements were added:

1. The agent on the server varies (Claude Code, Codex, Pi, others), so it must be asked of the user, not assumed.
2. Users on Windows (PowerShell or cmd) must be able to drive runs from their machine.
3. Runs must be able to start automatically at set times.

### Related areas

`cli/index.js` (lazy Enterprise command registry), `cli/lib/mode.js` (Enterprise detection), `cli/lib/envelope.js` (`ok` / `fail` / `CliError`), `cli/lib/atomic-file.js`, `cli/lib/logjson.js`, `cli/lib/git.js`, `enterprise/cli.js` (preflight, push consent), `skills/pocket-development`, `skills/create-pr`, `surfaces.json`, `package.json` `files`.

---

## Design Decisions

### D1 — Keep the provider interface; v1 ships one provider, `ssh`

The conceptual `CloudProvider` from #51 stays: `provision`, `exec`, `status`, `collect`, `destroy`. v1 implements only `ssh`. Codespaces and Docker remain possible later providers and must not require changes to the skill or to `pocket-development`. The provider is a plain module exporting those five functions; no plugin loader in v1.

### D2 — Connection details stay in the user's SSH config

Pocket stores only a **host alias**. User, hostname, port, key, `ProxyJump` and the like stay in the user's own SSH config (`~/.ssh/config` on macOS/Linux, `%USERPROFILE%\.ssh\config` on Windows). Pocket never reads keys, never writes SSH config, and never asks for a password: every call uses `ssh -o BatchMode=yes`, so a missing key fails fast instead of hanging.

### D3 — Configuration in `.pocket/`, shared plus local

The `## Pocket Enterprise` block keeps its role as the on/off switch (`enterprise: true` is still required). Cloud settings are nested, so they live in JSON, as #51 proposed:

- `.pocket/enterprise.json` — committed, team defaults, no secrets.
- `.pocket/enterprise.local.json` — personal overrides (host alias, agent), never committed. `cloud setup` adds it to `.git/info/exclude`, so the repository's `.gitignore` is not touched.

Local values override shared values key by key. Unknown keys and secret-looking values (`password`, `token`, `key` material, `-----BEGIN`) are rejected with `CLOUD_CONFIG_INVALID`.

```json
{
  "cloud": {
    "provider": "ssh",
    "ssh": {
      "host": "pocket-box",
      "remoteRoot": "~/pocket-cloud",
      "cloneUrl": null
    },
    "agent": {
      "name": "claude",
      "args": null,
      "command": null
    },
    "timeoutMinutes": 240,
    "cleanup": "on-success",
    "pr": "manual"
  },
  "reporting": {
    "github": true,
    "email": false
  }
}
```

| Key | Meaning | Default |
|-----|---------|---------|
| `cloud.provider` | Only `ssh` in v1. | `ssh` |
| `cloud.ssh.host` | Host alias from the user's SSH config. | required |
| `cloud.ssh.remoteRoot` | Absolute path or `~/…` on the host. | `~/pocket-cloud` |
| `cloud.ssh.cloneUrl` | URL the host clones from, when it differs from local `origin`. | local `origin` URL |
| `cloud.agent.name` | `claude`, `codex`, `pi`, or `custom`. | required, asked at setup |
| `cloud.agent.args` | Extra arguments for a built-in adapter, replacing its defaults. | adapter default |
| `cloud.agent.command` | Required for `custom`: a command template (see D5). | `null` |
| `cloud.timeoutMinutes` | Hard limit for one run; the runner stops the agent after it. | `240` |
| `cloud.cleanup` | `always`, `on-success`, or `never`. | `on-success` |
| `cloud.pr` | `manual` (create-pr after collect) or `remote` (host runs create-pr). | `manual` |

### D4 — Agent choice is asked, never assumed

`cloud setup` asks which agent runs on the host and writes it to the local file. The skill asks the same question when `cloud.agent.name` is missing. Each built-in agent is a small adapter: an object with `name`, `binary`, `versionArgs`, `buildCommand(ctx)`, and `doctorChecks`. Adapters only differ in how they receive a prompt non-interactively. Starting defaults, verified against current docs on 2026-12-11 and re-checked by `cloud doctor` at run time:

| Agent | Non-interactive form (prompt arrives on stdin from `prompt.md`) |
|-------|------------------------------------------------------------------|
| `claude` | `claude -p --output-format json <args> < prompt.md` |
| `codex` | `codex exec --sandbox workspace-write -C <workdir> <args> - < prompt.md` |
| `pi` | `pi -p <args> "Follow the instructions on stdin." < prompt.md` |
| `custom` | `cloud.agent.command` with `{prompt_file}`, `{workdir}`, `{run_dir}` placeholders |

Permission flags (for example Claude Code's `--permission-mode` / `--allowedTools`, Pi's `--approve`) are the user's choice: setup shows the adapter's default `args`, and the user confirms or edits them. Pocket does not silently add "skip all permissions" flags.

The agent **does not push**. It implements and commits as `pocket-development` already does. The runner script pushes after the agent exits (D7). This keeps git credentials out of agent sandboxes (Codex's `workspace-write` sandbox may have no network) and makes the push deterministic.

The prompt is generated from one template, the same for every agent: load `pocket-development`, execute `<plan_dir>` phase `<phase>`, never ask the user questions, and when a human gate is reached write `NEEDS_INPUT` with the reason to `run/needs-input.md`, commit state, and stop.

### D5 — Windows works because the logic is in Node, not in a local shell

- The local side needs only `ssh` on `PATH`. Windows 10/11 ship OpenSSH Client; `cloud doctor` reports it missing with install guidance.
- `pocketto-pi` spawns `ssh` with an argument array and `shell: false`, so PowerShell and cmd quoting never applies.
- Remote work is sent as a script on stdin to `ssh <host> sh -s -- <args>`. This also sidesteps the user's remote login shell (fish, zsh) because `sh -s` runs the script under POSIX `sh`.
- Files for a run (`run.json`, `prompt.md`, `runner.sh`) are written by Node with LF line endings and streamed to the host with `ssh <host> sh -c 'cat > <path>'`. No `scp`, no CRLF.
- Remote paths are built with `path.posix` only. Local paths use `path`.
- SSH connection multiplexing (`ControlMaster`) is not relied on; Windows OpenSSH does not support it.
- **Remote Windows hosts are out of scope for v1.** The host must be Linux (macOS best-effort).

### D6 — One isolated directory per run, fresh clone

The host is long-lived, not disposable, so isolation is by directory:

```text
<remoteRoot>/
├── runs/<run-id>/
│   ├── run.json        # immutable inputs: branch, sha, plan_dir, phase, agent, timeout
│   ├── state.json      # lifecycle state, written atomically by runner.sh
│   ├── prompt.md
│   ├── runner.sh
│   ├── agent.log       # agent stdout/stderr, stays on the host
│   ├── report.json     # normalized report (see D9)
│   └── repo/           # fresh clone of the execution branch at run.json.sha
├── locks/<branch-hash>/ # mkdir lock: one active run per branch
└── schedules/<id>.json
```

Run id format: `<UTC yyyymmddThhmmssZ>-<plan-slug>-p<phase>-<4 hex>`. A fresh clone per run means a previous run's leftovers can never leak into the next one. `destroy` deletes `runs/<run-id>/`.

### D7 — Detached execution under tmux, state in `state.json`

`provision` creates the run directory and clone; `exec` starts `tmux new-session -d -s pocket-<run-id> sh runner.sh`. The SSH session then exits, so a laptop disconnect does not kill the run. `runner.sh` owns the run:

1. Take the branch lock (`mkdir locks/<branch-hash>`); if held, write `state: SKIPPED_LOCKED` and exit.
2. Write `RUNNING`, start the agent with a `timeout` of `timeoutMinutes`.
3. When the agent exits (any code): if the clone has new commits, `git push origin HEAD:<branch>` (fast-forward only, never `--force`).
4. Write `report.json`, then the final state, release the lock.
5. Apply `cleanup` policy, except that a run whose push failed is always kept.

States: `PREPARED → PROVISIONED → RUNNING → PUSHED → DONE`, or `FAILED` with a `stage` (`provision`, `agent`, `push`, `timeout`), `NEEDS_INPUT`, `CANCELLED`, `SKIPPED_LOCKED`. Reporting and cleanup outcomes are separate fields (`report.email`, `cleanup`), so an email or cleanup failure never turns `DONE` into `FAILED`.

`tmux` is required on the host in v1 and checked by `cloud doctor`.

### D8 — Credentials on the host belong to the host

- The host pushes with its own credential: a deploy key with write access, or the host user's own `gh`/git login. Pocket never forwards the laptop's SSH agent (`ForwardAgent` is passed as `no`) and never copies local environment variables or files beyond the run's own inputs.
- The agent is logged in on the host by the user (`claude` login, `codex` login, Pi provider key in the host's environment). `cloud doctor` checks that it is authenticated, but never reads or prints the secret.
- `run.json`, `state.json`, `report.json` and anything committed contain no secrets. Redaction is applied to any agent output Pocket copies back (`collect` copies `report.json` and the last lines of `agent.log` only).

### D9 — Traveling state and push consent

Before any provisioning, `cloud run` checks that the spec dir, plan dir, `log.json`, structured execution plan, and `.pocket-meta.json` (where present) are **tracked** and that the local branch has no uncommitted changes to them. If they are ignored or untracked it stops with `CLOUD_STATE_NOT_TRACKED` and lists the paths (they may need `git add -f`, as in this repo). It does not commit on its own.

Pushing the execution branch is a push on the user's behalf, so it follows the existing Enterprise consent model: `cloud run` pushes only with `--push-consent` for that invocation or a recorded consent, and otherwise returns `CLOUD_PUSH_CONSENT_REQUIRED` with the exact SHA. After the push, `run.json` pins that SHA, and the host clone verifies it.

### D10 — Status, resume, collect

- `cloud status [<run-id>]` reads `state.json` over SSH and prints the state, stage, last pushed SHA, and the last lines of `agent.log` with `--log-tail N`. Without a run id it lists runs recorded in `.pocket/runs/` (local index, excluded from git).
- `cloud resume <run-id>` creates a **new** run linked to the old one (`resumed_from`) on the same branch: fetch the latest pushed branch, re-provision a fresh clone, and run the agent again. `pocket-development` reads `log.json` and continues from the next pending task; DONE tasks are never re-run because the runner never resets `log.json`.
- `cloud collect <run-id>` fetches the branch locally, copies `report.json`, and prints next steps. With `cloud.pr: manual` the next step is the existing `create-pr` flow. Lifecycle events that the remote `pocket-development` recorded in the branch are drained where an Enterprise preflight passes (locally after collect, or on the host with `cloud.pr: remote`).

`report.json` follows the shape in #51:

```json
{
  "run_id": "20261211T020000Z-auth-p1-a3f9",
  "status": "DONE",
  "phase": 1,
  "tasks": { "done": 7, "pending": 0, "failed": 0 },
  "branch": "pocket/auth-phase-1",
  "pushed_sha": "<40-hex>",
  "pr": null,
  "agent": "claude",
  "cloud": { "provider": "ssh", "host": "pocket-box" },
  "report": { "github": "PENDING", "email": "SKIPPED" },
  "cleanup": "PENDING"
}
```

### D11 — Scheduling lives on the host

The laptop may be off, so schedules are entries in the host user's crontab, managed only by Pocket and only inside one marked block:

```text
# >>> pocket-cloud (managed, do not edit) >>>
CRON_TZ=Asia/Jakarta
0 2 * * * sh '<remoteRoot>/bin/pocket-cloud-tick' 'sch-7c1e' # pocket:sch-7c1e
# <<< pocket-cloud <<<
```

- `cloud schedule add <plan_dir> [phase] --cron "<expr>" [--tz <IANA>]` stores `schedules/<id>.json` on the host and rewrites the managed block. Lines outside the block are never changed.
- `pocket-cloud-tick` does on the host what `cloud run` does locally, minus the laptop: fetch the execution branch, verify the traveling state is present, and start a run. A run already holding the branch lock makes the tick end as `SKIPPED_LOCKED`, so overlapping runs never pile up.
- Time zones: `CRON_TZ` is honored by cronie and systemd-cron, not by every cron. `cloud doctor` detects the implementation. If it is not known to honor `CRON_TZ`, `--tz` is refused with `CLOUD_TZ_UNSUPPORTED` and the schedule is taken in the host's own time zone, which `schedule add` always prints together with the next fire time.
- `cloud schedule list` and `cloud schedule remove <id>` manage entries. A scheduled run with nothing pending ends as `DONE` with no push.
- Scheduled runs need `cloud.pr: remote` to get a PR without the laptop; otherwise they stop at a pushed branch.

### D12 — `cloud setup` and `cloud doctor`

`cloud setup` (interactive through the skill, flag-driven for the CLI) asks for the host alias, remote root, and agent, writes `.pocket/enterprise.local.json`, and runs `doctor`.

`cloud doctor` checks, each as a separate pass/fail line with a fix:

- local: Enterprise enabled, `ssh` on `PATH`, Git remote and branch present;
- connection: `ssh -o BatchMode=yes <host> true` succeeds;
- host: `sh`, `git`, `node >= 18`, `tmux`, `timeout`, `crontab` (only when scheduling), writable `remoteRoot`;
- clone access: `git ls-remote <cloneUrl>` from the host;
- push access: a dry-run push from the host;
- agent: binary present, version prints, authenticated, Pocket skills installed for that agent;
- cron implementation and `CRON_TZ` support.

Doctor is read-only except for creating `remoteRoot` when absent.

---

## Scope

### In scope (v1)

- `skills/work-in-cloud/SKILL.md` (Enterprise-owned) that decides the lifecycle step and calls the CLI.
- `pocketto-pi cloud` as a lazy Enterprise command: `setup`, `doctor`, `run`, `status`, `resume`, `collect`, `cancel`, `destroy`, `schedule add|list|remove`.
- `ssh` provider; agent adapters `claude`, `codex`, `pi`, `custom`.
- Config files and validation (D3), runner script (D7), report (D10), crontab block (D11).
- Local OS: macOS, Linux, Windows (PowerShell / cmd). Host OS: Linux.
- Registration in `surfaces.json` (`cli_boundary.lazy_commands`, ownership `enterprise`) and `package.json` `files`.
- Docs: README, `llms.txt`, `pocket-help`, `pocket-enterprise` onboarding, CHANGELOG.

### Out of scope

- GitHub Codespaces and Docker providers (kept possible by D1).
- Windows hosts.
- Writing or editing the user's SSH config, generating keys, or installing agents on the host.
- Forwarding the laptop's SSH agent or copying local env/secrets.
- A second implementation pipeline; changes to `pocket-development` semantics.
- Turning `create-pr` into a branch or provisioning manager.
- Auto-merging PRs or bypassing review gates.
- Email as a state channel. Email delivery itself is an open question (below).

---

## Acceptance Criteria

```gherkin
Scenario: Config keeps secrets out of the repository
  Given .pocket/enterprise.json contains cloud.ssh.host "pocket-box"
  When cloud setup writes the agent and host to .pocket/enterprise.local.json
  Then .pocket/enterprise.local.json is listed in .git/info/exclude
  And a config value that looks like a key, password, or token is refused with CLOUD_CONFIG_INVALID

Scenario: Agent is asked, not assumed
  Given cloud.agent.name is missing
  When the user starts work-in-cloud
  Then the skill asks which agent runs on the host (claude, codex, pi, custom) before any SSH call

Scenario: Untracked traveling state stops the run early
  Given the plan dir is ignored by .gitignore and not force-added
  When cloud run starts
  Then it fails with CLOUD_STATE_NOT_TRACKED listing the paths
  And no SSH connection is opened

Scenario: Push needs consent
  Given traveling state is committed but not pushed
  When cloud run starts without --push-consent
  Then it fails with CLOUD_PUSH_CONSENT_REQUIRED naming the SHA

Scenario: A run survives the laptop disconnecting
  Given a run was started and the local process exited
  When the agent finishes on the host
  Then runner.sh pushes the new commits fast-forward only
  And state.json reaches DONE and report.json is written

Scenario: Windows local side
  Given pocketto-pi runs under PowerShell or cmd on Windows with OpenSSH Client
  When cloud run starts a run on a Linux host
  Then the same ssh argument arrays and stdin scripts are used as on Linux
  And run files on the host have LF line endings

Scenario: Resume keeps finished tasks
  Given a run stopped with tasks T1 and T2 DONE in log.json
  When cloud resume <run-id> runs
  Then a new run starts from the pushed branch with resumed_from set
  And T1 and T2 are not executed again

Scenario: Overlapping scheduled runs are skipped
  Given a run on branch B holds the branch lock
  When the cron tick for branch B fires
  Then the tick ends as SKIPPED_LOCKED and starts no agent

Scenario: Time zone support is detected
  Given the host cron does not honor CRON_TZ
  When cloud schedule add is given --tz Asia/Jakarta
  Then it fails with CLOUD_TZ_UNSUPPORTED and prints the host time zone

Scenario: Crontab outside the managed block is untouched
  Given the host crontab has user entries before and after the pocket block
  When a schedule is added and later removed
  Then the user entries are byte-for-byte unchanged

Scenario: Reporting failure is not a development failure
  Given development and push succeeded
  When the email reporter fails
  Then state is DONE and report.email is FAILED

Scenario: Push failure keeps the run
  Given cleanup is always
  When the runner's push is rejected
  Then state is FAILED with stage push and runs/<run-id>/ is kept

Scenario: Cleanup policy
  Given cleanup is on-success
  When a run ends DONE
  Then runs/<run-id>/ is deleted after the pushed SHA is verified on the remote
```

Plus, from #51 and still valid: Core `pocket-development` is not forked; PR creation goes through `create-pr`; GitHub stays the canonical report; Pocket never auto-merges; secrets never land in Pocket artifacts or branches; tests cover successful run, provisioning failure, implementation failure, push failure, PR failure, email failure, cleanup failure, and resume.

---

## Dependencies

### Existing

- Node `>=18` built-ins (`child_process.spawn`, `fs`, `path`, `crypto`) — enough for SSH spawning, atomic files, run ids.
- `cli/lib/envelope.js`, `cli/lib/atomic-file.js`, `cli/lib/mode.js`, `cli/lib/logjson.js` — reused.

### New

None in the package. The host needs `sh`, `git`, `node >= 18`, `tmux`, `timeout` (coreutils), and `crontab` for schedules. The local machine needs OpenSSH `ssh`.

---

## Design Decision

**Chosen:** SSH provider behind the existing provider interface, directory-per-run isolation, detached tmux runner that owns the push, config split into shared and local JSON, schedules in a managed crontab block on the host.

**Rejected:**

- *Codespaces first* — owner changed scope; per-hour cost and no scheduled runs while the laptop is off.
- *Storing user/IP/key/port in `.pocket/`* — duplicates SSH config and invites secrets into the repo.
- *Agent pushes from inside its sandbox* — needs network and credentials inside the sandbox, and differs per agent.
- *`nohup` / `setsid` instead of tmux* — `setsid` is missing on macOS; tmux gives one dependency that works everywhere and allows a later `attach`.
- *Scheduling on the laptop* (cron, Task Scheduler) — the laptop being off is the case schedules exist for, and it would need two implementations.
- *Local bash or PowerShell scripts* — two code paths and quoting bugs; Node plus `sh -s` on the host is one path.

**Tradeoffs accepted:**

- The host must have tmux and Linux.
- Default cleanup is `on-success`, not `always` as #51 suggested for Codespaces: a kept failed run on a personal host costs only disk and is the fastest way to debug. `cloud destroy` and `cleanup: always` remain available.
- Time zones depend on the host's cron implementation.

---

## Open Questions / Assumptions

| Question | Resolution | Risk if wrong |
|----------|------------|---------------|
| Ship email reporting in v1, and how is it sent from the host? | assumed: `reporting.email` stays optional and off; delivery mechanism decided in the first implementation chunk or deferred | email AC from #51 slips to a follow-up |
| Does each agent load Pocket skills headlessly on the host (Claude plugin, Pi package, Codex skills)? | assumed: doctor verifies per agent; `custom` is the escape hatch | an agent may run without Pocket skills and fail the phase |
| Default permission args per agent | assumed: user confirms them at setup; no blanket bypass flags added by Pocket | unattended runs stall on permission prompts |
| `cloud.pr: remote` needs `gh` auth on the host | assumed: doctor checks it only when `remote` is set | scheduled runs end at a pushed branch without a PR |
| One active run per branch | assumed: branch lock is enough for v1 | parallel phases on one branch are not possible |
| macOS as host | assumed: best-effort, not tested in CI | macOS hosts may break on `timeout` (needs coreutils) |

---

## Implementation Notes

- Owner's rule for this work: **tests first, then just enough logic to pass them** (logic meets the tests, tests do not lock in logic); no overengineering; **at least one e2e test**; plan each chunk with the pocketto `hotfix` / `hotfix-in-loop` skill instead of long up-front reasoning.
- Suggested chunk order for `hotfix-in-loop`: (1) config load/merge/validation; (2) POSIX quoting + `ssh` spawn wrapper with a fake `ssh` on `PATH`; (3) agent adapters; (4) run files + runner.sh state machine; (5) `run` / `status` / `collect` / `destroy`; (6) `resume`; (7) `schedule` + crontab block; (8) `doctor` + `setup`; (9) skill + docs + `surfaces.json`.
- Unit tests use a fake `ssh` executable (Node script on `PATH`) that runs the received `sh -s` script against a temp dir acting as the host. This works on Windows CI too.
- The e2e test runs a full `run → DONE → collect` against a local `sshd`-less host by pointing the fake `ssh` at a temp dir with a bare git remote and a stub agent that commits one task and marks it DONE in `log.json`.
- Every remote command is a script sent on stdin to `sh -s`; one helper builds it and one helper single-quotes arguments. No string concatenation of user input into commands anywhere else.
- Error codes follow the `CLOUD_*` prefix and the existing JSON envelope.

---

## Rollback Plan

- `work-in-cloud` is additive and Enterprise-only. Remove or disable the skill and the lazy `cloud` command; Core is unaffected.
- On a host: `cloud schedule remove` for each schedule (or delete the managed crontab block), then remove `<remoteRoot>`.
- Branches and PRs created by runs are normal Git artifacts; nothing needs migrating back.
