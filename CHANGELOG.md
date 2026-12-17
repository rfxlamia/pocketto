# Changelog

All notable changes to Pocketto are documented here, newest first. Dates are the tag's commit date.

## Unreleased

## 4.2.3 — 2026-12-17

**Bug-hunting feedback loop and ranked hypotheses (issue #89).** Reactive Phase 1 now completes only when the agent has already run one command that is red-capable (drives the real code path and asserts the reported symptom), deterministic or pinned at a high reproduction rate for flaky bugs, fast, and agent-runnable (a human only through a structured HITL script); without it there is no Phase 3. `references/evidence-collection.md` lists the ways to build that loop in order of preference, adds a minimisation step before root-cause tracing, tags debug logs (`[DEBUG-xxxx]`) so cleanup is one grep, and gives performance regressions a baseline-plus-bisection branch. Phase 3 generates 3-5 ranked, falsifiable hypotheses and shows the batch before testing; two refuted batches end in an inconclusive report rather than an automatic architecture verdict. A regression test that could only sit at a seam too shallow to reproduce the real pattern is recorded as a "no correct seam" finding. Adapted from `diagnosing-bugs` in [mattpocock/skills](https://github.com/mattpocock/skills) (v1.3.1, MIT). See [issue #89](https://github.com/rfxlamia/pocketto/issues/89).

**Property-based evidence discovery and proactive hunt outcomes (issue #92).** Proactive hunts start from invariants taken from independent contracts and may use property-based testing, described in the new conditional reference `skills/bug-hunting/references/property-based-testing.md` (eligibility and skip criteria, valid and invalid input domains, shrinking and seeded replay, run/time/scope budgets, isolation, Education and read-only boundaries, and validating the property and harness before calling a counterexample a product defect). No dependency, CLI command, phase, or subagent is added. Phases 2-4 run only for a confirmed candidate, and a proactive hunt ends with confirmed findings, no findings within the tested scope and budget, or inconclusive with blockers. Blast radius no longer requires a minimum number of suspects: the agent logs an evidence-backed search across every angle, and zero additional suspects is a valid result. This replaces the fixed suspect quota that issue #89 had asked to keep. See [issue #92](https://github.com/rfxlamia/pocketto/issues/92).

**Added.** Standalone `hotfix-in-loop` skill (16 skills total) for a clear issue that is too large for one safe hotfix. It freezes the issue's acceptance criteria, splits them into vertical-slice chunks, and runs the full `hotfix` flow per chunk: independent plan review, pasted verification, and one `refs #N` commit per chunk with no closing keyword. Progress lives in a local ledger under `docs/pocket/hotfix-loop/`, with an optional, consented issue progress comment edited in place. `Closes #N` is written only in the final PR body, after every non-deferred criterion is re-verified on the final HEAD and an independent auditor confirms it; deferral needs explicit user approval and a linked follow-up issue. The skill runs fully without `gh`. The content guard for Core skills now exempts only GitHub CLI and issue/PR wording inside `skills/hotfix-in-loop/`, while Enterprise wording, `create-pr`, credentials, and Enterprise metadata stay forbidden there. `hotfix` and `pocket-grinding` now offer it as the middle tier between a single hotfix and the full pipeline. Package version is `4.2.3`.

**Missing lifecycle document (issue #84).** A missing `<spec_dir>/lifecycle.json` is no longer reported as a path-containment violation. Enterprise handlers, including `publish-phase`, now return `PHASE_LIFECYCLE_MISSING` with the `lifecycle transition … spec-approved` recovery command; a dangling `lifecycle.json` symlink is still `PHASE_LIFECYCLE_PATH_INVALID`, and the duplicated "Lifecycle lifecycle" label is gone. Core now reports a `LIFECYCLE_DOCUMENT_MISSING` entry in `data.warnings` (additive, `CONTRACT` unchanged) from `log init`, phase-level `log update`, `log close`, and a `log handoff` that skipped its `phase-closed` event, when a stacked or adapter-registered plan has no lifecycle document. The recovery command is a warning `fix`, never a required `next_actions` entry, because it approves the spec.

**Evidence-based maintainability review (issue #87).** The in-loop audit no longer treats LOC heuristics as automatic failures: a modified file crossing ~300 lines, a function exceeding ~50 lines, and identical logic appearing 3+ times are prompts to inspect, not independent proof of a defect. An Important finding requires a cited concrete maintainability risk (mixed responsibilities, difficult-to-test boundaries, duplicated behavior likely to drift, or tightly coupled unrelated logic) with an explanation of why a targeted refactor materially improves the code; a size-only observation is Minor or omitted with a non-blocking cleanup suggestion. The severity vocabulary (`Critical | Important | Minor`), the `REVIEW_PASS` / `REVIEW_FAIL` / `REVIEW_BLOCKED` verdict contract, the mechanical gate, the read-only auditor boundary, and bounded recovery semantics are unchanged. See [issue #87](https://github.com/rfxlamia/pocketto/issues/87).

## 4.2.2 — 2026-10-16

**Handoff worktree handling.** `log handoff` now refuses only when Pocket parallel-group worktrees remain registered: entries inside the main worktree's `.worktree/` directory or checked out on a `task/*` branch. Worktrees owned by unrelated sessions no longer block handoff; they are reported as `HANDOFF_FOREIGN_WORKTREE` entries in `data.warnings` (additive, `CONTRACT` unchanged) and as a `warning` line in human output, with path and branch escaped. `HANDOFF_WORKTREES_ACTIVE` is unchanged in code but now lists only parallel-group worktrees. Worktree listing uses NUL-delimited output so paths with spaces or newlines are handled.

## 4.2.1 — 2026-10-13

**Enterprise adapter portability (issue #74).** Default Enterprise registrations now use portable runtime-token arguments instead of machine-specific absolute paths. Core resolves the bundled tokens and preflight validates the resolved executable and dispatcher before remote operations. This requires Core `4.2.1` or later; upgrade the matching Core before installing or reinstalling Enterprise. Existing absolute-path registrations remain usable but preflight reports `ADAPTER_REGISTRATION_NOT_PORTABLE`; reinstall after upgrading Core to migrate them. Replacing a custom registration still requires explicit authorization and preserving its `--argv` entries.

**Enterprise recovery documentation.** Adds consent-based recovery guidance for a missing `pocket-plan` label after `GH_UNKNOWN`; see [issue #70](https://github.com/rfxlamia/pocketto/issues/70) and [the procedure](skills/pocket-enterprise/references/issue-reconciliation.md#missing-label-consent-recovery). This is a documented workaround, not a runtime fix or a claim that #70 is closed.

## 4.2.0 — 2026-10-12

**Breaking (Enterprise).** Adapter contract 2 makes every existing Enterprise registration incompatible until the adapter is reinstalled. This release stays on 4.x because `CONTRACT` is unchanged; see the reinstall notes below.

**Protocol bumps.** Lifecycle schema is now `2` (maximum supported) and adapter contract is now `2`. `CONTRACT=3`, `PIPELINE=5`, and `SURFACE_MANIFEST=1` are unchanged. Lifecycle documents stay on schema `1` unless a stacked plan patch is applied, which writes schema `2`.

**Lifecycle schema 2.** Adds the `phase-closed` event and `plan.phases` identity. The `phase-closed` event is emitted by `log handoff` on stacked plans only, and is committed at most once per phase.

**Adapter contract 2 (Enterprise reinstall required).** Adapter responses may carry display-only `notices`. A registration written under adapter contract 1 is now incompatible and is rejected by Enterprise preflight with `ENTERPRISE_ADAPTER_CONTRACT_MISMATCH`, and lifecycle drains report `ADAPTER_CONTRACT_MISMATCH` and leave events pending without a remote call. After upgrading, reinstall the Enterprise adapter (`pocket-enterprise` onboarding) so the registration declares contract 2.

**Stacked phase PRs are the install default.** Reinstalling without flags now records `phase_branches: stacked`, so each phase gets its own branch and PR, and a plan that used the 4.1 flow moves to per-phase PRs. To keep the non-stacked flow, reinstall with `--phase-branches none`. Under a `main-local` branch strategy, `stacked` is overridden to `none` and reported as a warning.

**CLI additions.** `log handoff` commits the plan artifacts and moves to the next phase branch. `publish-phase` repairs a phase PR manually. Git-ignored artifacts now produce a warning. Command output includes `next_actions`.

**Stacked phase PRs.** A child phase whose parent PR is already merged now reuses its open PR when that PR targets the base the parent merged into, instead of ending the lifecycle event. With no such PR the event is retryable (`parent PR merged`): open or retarget the child PR on GitHub, then run `publish-phase` again; Pocket reuses that PR. Each lifecycle drain rerun spends one of 6 delivery attempts, after which the event is terminal. Multi-phase PR bodies end with `refs #N` rather than `closes #N`, so close the linked issue by hand after the last phase. Pocket still never creates a PR on a merged parent, and never retargets or rebases. A fork PR that reuses a phase head name is ignored with a `FORK_PR_IGNORED` notice.

**Behavior change (stacked plans only).** For stacked plans, phase PR lookup now requires the head to live in this repository (`isCrossRepository === false`). Non-stacked plans are unchanged: a fork-headed PR is still accepted.

## 4.1.0 — 2026-10-09

**Fixed (issue #64, artifact lifecycle).** Event validation no longer masks nested artifact-ref errors: a bad `root`, escaping `path`, invalid `sha256`, or stale digest now surfaces its specific `LIFECYCLE_*` code instead of collapsing to `LIFECYCLE_BAD_ARTIFACT`. Artifact-ref canonicalization treats `path` as an exact code-point identity rather than normalizing it, so two references that differ only by Unicode normalization no longer hash the same.

**Fixed (CLI correctness).** `structure` now rejects duplicate task IDs, unknown task references, dependency cycles, and dependency-order inversions, and fails cleanly when the plan file is missing. `reconcile` requires each finding to carry a non-empty string `fingerprint`. The Enterprise `install`/`preflight` parser accepts exactly one project root and rejects unknown options. Enterprise retry redaction also masks `--token`, `--secret`, `--password`, `--auth`, and `--credential` flags.

**Added.** Standalone `validate-plan` skill — reviews a plan against DRY, YAGNI, TDD, and codebase context (15 skills total). `pocket-development` writes durable phase completion notes and an append-only closeout journal, with a new `parallel-group.md` reference for parallel execution.

**Pin guidance.** `PIPELINE_FLOOR_CLI` moves `3.0.1` → `3.1.3`, so a plan stuck under the prior pipeline pins to the release that last spoke it; the README recovery command now uses `npx -y pocketto-pi@3.1.3`.

No protocol change: `CONTRACT=3`, `PIPELINE=5`, `LIFECYCLE_SCHEMA=1`, `ADAPTER_CONTRACT=1`, and `SURFACE_MANIFEST=1` are unchanged from 4.0.0.

## 4.0.0 — 2026-09-19

**Core / Enterprise split.** Package version `4.0.0` ships four manifest roles: `pi/core`, `pi/enterprise`, `claude/core`, and `claude/enterprise`. Core is local-first and commits neutral lifecycle state/events without GitHub calls. Enterprise is an optional additive adapter that requires matching Core and fails closed on missing or incompatible installations.

**Protocol versions:** `CONTRACT=3`, `PIPELINE=5`, `LIFECYCLE_SCHEMA=1`, `ADAPTER_CONTRACT=1`, and `SURFACE_MANIFEST=1`. These versions identify separate boundaries and must not be treated as interchangeable.

Core provides `lifecycle transition`, `lifecycle drain`, and `lifecycle repair`; the registered Enterprise adapter owns issue/PR reconciliation. It never auto-creates a PR, merges a pull request, or closes an issue. Human operators retain those gates.

**Compatibility and migration.** A v3 Core + v3 Enterprise installation remains operational with a v4 warning. v4 Core + v4 Enterprise is supported; v4 Core without Enterprise remains local-first. Mixed-major Enterprise combinations fail closed with upgrade guidance while Core remains usable and pending events are preserved. Use `pocketto-pi lifecycle migrate <spec_dir> --from v3 --json --contract 3` only for a pristine v3 plan with no execution progress. A progressed or non-pristine plan returns `PIN_V3_REQUIRED` without file or remote changes and must finish on v3. Migration is never silent or destructive.

**Rollback.** Disable by removing `.pocket/lifecycle-adapter.json` after the read-only preflight, and keep Core, `lifecycle.json`, `.pocket-meta.json`, `log.json`, and remote markers. A drain with no registration leaves events pending with `adapter-unavailable` and does not replay. Pin or reinstall the adapter, then replay the original event IDs with `lifecycle drain`. The two command lists are in the README section "Lifecycle commands, migration, and rollback". Keep active v3 plans on their v3 path; do not automatically downgrade or convert them.

**Pocket Education** (#55) — an opt-in mentor mode where the human writes the code and the agent teaches, reviews, and guides. New standalone skill `pocket-education` runs Understand → Investigate → learner plans → learner implements → review → guided correction → re-review → learning summary, with a one-rung-at-a-time hint ladder and review findings phrased as traces instead of verdicts. Teaching depth is skill-specific (`foundation` / `guided` / `independent` per skill) and comes from a learner profile that `pocket-init`'s new Education Gate calibrates once and persists in a `## Pocket Education` block of `CLAUDE.md`/`AGENTS.md` — separate from the regenerable project guide, so refreshing it never resets calibration. Levels change only with the learner's explicit consent. New CLI command `pocketto-pi edu` (read / `init` / `set`) owns profile writes: `init` refuses to overwrite an existing profile without `--reset`, `set` reports each change as more/less guidance, and malformed profiles fail loudly (`EDU_CONFIG_INVALID`) instead of reading as disabled. `hotfix`, `bug-hunting`, and `pocket-development` gain a guard that asks before implementing in an Education repo; without a `## Pocket Education` block they are unchanged and make no extra call. Education is independent of Enterprise and makes no GitHub calls. Additive to the v4 Core surface and contract 3.

## 3.1.3 — 2026-09-19

`pocket-development` and `pocket-planning` SKILL.md files no longer restate normative contracts — they cite the canonical references instead (`two-stage-review.md`, `phase-level-pass.md`, `plan-template.md`), closing the drift risk from duplicated rules (#48). The in-loop audit gains a bounded retry ladder (3 attempts, no fix-round consumed) before `auditor-unavailable` escalates to BLOCKED (#52). `pocket-closing` now distinguishes `REVIEW_BLOCKED` by category: infra blocks (`auditor-unavailable`) re-run development, escalations print `fix_instructions`, and stale stubs without a category re-run the phase-level pass instead of closing. Parallel-merge conflicts get one bounded merge-recovery attempt (implementer → gate → auditor → merge retry) scoped to the plan dir's review artifacts, with `parallel-conflict` as a terminal stage so resume can't re-enter recovery. Adds `rebuild-skills.sh` to rebuild bundled `.skill` archives from source.

## 3.1.2 — 2026-08-23

`pocket-planning` replaces test-architect codegen with test-intent planning (auditor-judged, not self-reported). GATE 4 is now anchored to the approval gate instead of the plan-write step. `pocket-development` unblocks single-task plans and fixes parallel test execution; closes QC findings on the state-machine contracts.

## 3.1.1 — 2026-08-23

Docs-only: backfills the 3.1.0 changelog entry for `index.md` task-index ordering. No functional change.

## 3.1.0 — 2026-08-23

`pocket-structuring` now decomposes every plan into `execution-plan/index.md` + per-task files (phase manifests only when `phaseCount > 1`), instead of passthrough below 7 tasks. `structure` gains `--reset` to rebuild layout and replace `log.json` when execution progress exists (explicit, discards state); `--force` now only rebuilds + reconciles when there is no execution progress, refusing otherwise, and always refreshes the log's pipeline marker when it rebuilds. A `log.json` that exists but fails to parse is now refused (`LOG_JSON_UNPARSEABLE`) instead of being silently treated as absent — `--reset` is the explicit way to discard it. `index.md`'s Task Index table now renders in phase-group (execution) order instead of numeric task ID, matching `phase-N.md`; for single-phase plans this is also the order `log init` uses to seed dispatch state, so a plan authored out of numeric sequence now dispatches in the order it's written, not by ID.

**Migrating to 3.1.0:** this release bumps the pipeline generation (`PIPELINE` 3 → 4): `pocket-structuring` now always writes `execution-plan/index.md` + per-task files, where before it only split into phases at 7+ tasks. Plans that already have a `log.json` are unaffected until you next run `structure` against them — a plain run repairs/no-ops without touching state; a source-plan change with execution progress still requires `--force` or `--reset` as before.

If you interrupt `structure` while it's writing `execution-plan/` or `log.json` (killed process, crashed machine), re-run `structure --reset` on that plan before continuing — it rebuilds both from scratch and is the only way to guarantee they're back in sync. Don't hand-edit `log.json` to try to fix a partial write.

If a plan's `log.json` reports `PIPELINE_TOO_OLD` with a numeric (not absent) pipeline marker, pin `npx -y pocketto-pi@3.0.1` to finish it under the old pipeline, then update once it's closed — same recovery pattern as 3.0.0's migration below, but for this newer boundary.

## 3.0.1 — 2026-08-18

Removes lingering references to the deprecated `pocket-review` and `pocket-correction` skills.

## 3.0.0 — 2026-08-17

**Breaking.** Introduces the in-loop build cycle: `pocket-development` now runs an audit per task and a phase-level pass before handoff, and — as part of that — plans started under an older pipeline are refused, not repaired. `log.json` gains a pipeline-version marker; a log without one (or with a lower one) makes any state-changing CLI command exit non-zero rather than silently continuing on stale assumptions. `pocket-review` and `pocket-correction` are deprecated (superseded by the in-loop audits) and removed in 3.0.1.

**Migrating to 3.0.0:** close any in-flight plan before updating. A plan that has an open `log.json` from before 3.0.0 will be refused by the new CLI the next time a state-changing command runs against it — the refusal writes nothing, so nothing is lost, but the plan is stuck until you act.

If you're already updated and stuck mid-plan, recover by pinning:

- **CLI:** run the plan out with `npx -y pocketto-pi@2.4.4 …` instead of an unpinned `npx -y pocketto-pi …` until the plan closes.
- **Plugin (Claude Code):** the marketplace entry installs via `source: url` with no version field, so it always tracks the latest commit — there is no version to roll back to. Do not run `/plugin update` (or reinstall) until the in-flight plan closes; simply leave the currently installed plugin in place.

Once the plan is closed under the pinned CLI, drop the pin and update normally — new plans initialize with the current pipeline marker and are unaffected.

## 2.4.4 — 2026-07-05

- `fix(cli)`: refuse duplicate `done_sha` in `log update` instead of warning
- `fix(skills)`: close structural tech-debt and dependency-blindness gaps across the pocket pipeline

## 2.4.2 — 2026-07-03

- `feat(brand-design)`: add opt-in token export step

## 2.4.1 — 2026-07-03

- `feat(cli)`: enterprise integration groundwork — English issue body + `specMarkdown`, `format tasklist`, `mode --file/--require-approval`, `scaffold github`
- `feat(skills)`: add `pocket-init` — brownfield onboarding, enterprise opt-in, GitHub scaffolding
- `feat(skills)`: enterprise team layer — issue task-checklist sync + PR approval gate
- `feat(pocket-grinding)`: upload the full approved spec inside the GitHub issue

## 2.4.0 — 2026-06-14

- `feat(skills)`: add `pocket-correction` — REVIEW_FAIL correction cycle with cross-task attribution (#34)
- `feat(cli)`: add `getCommitFiles`/`getRangeFiles` git helpers
- `feat(pocket-review)`: attribute corrections per-file, union review range
- `feat(pocket-closing)`: anchor freshness to the latest owned correction SHA

## 2.3.1 — 2026-06-14

- `fix(pocket-review)`: document safe SHA refresh path
- `fix`: separate `PHASE_BLOCKED` from `REVIEW_FAIL` in chain-to-closing guidance

## 2.3.0 — 2026-06-10

- `feat(cli)`: add `mode` command + Pocket Enterprise heading parser
- `feat(cli)`: add `.pocket-meta.json` model + `meta` command
- `feat(cli)`: add issue/PR body formatters (`--body-file`), `reconcile` set-diff command, closeout formatters
- `feat(pocket-grinding, create-pr, pocket-review, pocket-closing)`: enterprise issue/PR integration hooks (issue-creation, PR offer, verdict posting, closeout comment)

## 2.2.3 — 2026-06-06

- `fix(pocket-development)`: stop parallel tasks collapsing onto one `done_sha` (#28)
- `fix(pocket-development)`: correct step-numbering gap in Sample Flow

## 2.2.2 — 2026-06-06

- `feat(pocket-review)`: auto-chain to `pocket-closing` on all-pass phase
- `fix(pocket-review)`: write `REVIEW_PASS` stub for empty-diff DONE tasks

## 2.2.1 — 2026-06-05

- `feat(skills)`: add `structured-research` standalone skill (#19)
- `feat(pocket-grinding)`: add advisory triviality off-ramp to hotfix
- `fix(pocket-grinding)`: make edge-case hunter a hard gate (#24)

## 2.2.0 — 2026-06-05

- `feat(cli)`: add `doctor` + `setup-extensions` commands (#17)
- `docs(pocket-help)`: add Context7 MCP setup (API key + `mcp.json`)

## 2.1.1 — 2026-06-05

- `feat(brand-design)`: enforce creative brief via `SessionStart` hook (#15)

## 2.1.0 — 2026-06-04

- `feat(structure)`: surface execution flow + validate passthrough plans (#13)
- `feat(pocket-planning)`: validate + route in Phase 7 via `structure --dry-run`

## 2.0.4 — 2026-06-04

- `feat(skills)`: add `pocket-closing` terminal stage (#11)
- `fix(pocket-closing)`: close stale-verdict gate hole + review nits

## 2.0.3 — 2026-06-04

- `feat(skills)`: add `pocket-help` onboarding skill; rename `pocket-branding` → `brand-design`

## 2.0.2 — 2026-06-04

- `fix(skills)`: slim `pocket-planning` → `pocket-structuring` handoff (#7)
- `fix(pocket-structuring)`: resolve ≤6-task routing policy conflict

## 2.0.1 — 2026-06-02

First tagged release. `feat`: replace the Python `pocket-*` scripts with a cross-platform `npx` CLI (v2.0). `fix`: handle dual annotations in the `structure` command parser; harden `parseAnnotation` against empty values and duplicate tags.

Untagged history folded into this release (1.1.0–1.2.2): initial Pi package + npm publish setup, `pocket-review` reworked into a standalone post-phase parallel-subagent model, `pocket-branding` skill added, parallel group execution support.
