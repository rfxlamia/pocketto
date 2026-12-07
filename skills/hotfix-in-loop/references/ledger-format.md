# Ledger Format

The ledger is the loop's working state. It lets a fresh session resume without memory
and is the source for the issue progress comment. Load this in Phase 0 (create) and
on Resume (reconcile).

## Contents
- [Location](#location) · [Template](#template) · [Status Values](#status-values)
- [Update Rules](#update-rules) · [Issue Comment Sync](#issue-comment-sync) · [Resume Reconciliation](#resume-reconciliation)

---

## Location

`docs/pocket/hotfix-loop/YYYY-MM-DD-issue-<N>-<slug>.md`

Often gitignored: it is local working state. Do not force-add it. Commits, the PR
body, and the optional issue comment are the durable record.

---

## Template

```markdown
# Hotfix Loop — #<N>: <issue title>

- Issue: <url>
- Branch: <branch>
- Baseline SHA: <sha at loop start>
- Education: implement-by-agent | handed-off
- Sync: on (comment id: <id>) | off
- Pacing: checkpoint | batch through chunk <K> (authorized <date>)

## Acceptance Criteria (frozen <date>)

| AC | Statement | Status | Evidence |
|----|-----------|--------|----------|
| AC1 | <testable statement> | FAILING | — |
| AC2 | <testable statement> | PASS | `npm test -- export` → 12 passed @ <sha> |
| AC3 | <testable statement> | DEFERRED | user approved <date>; follow-up #<M> |

## Chunks

| # | Scope | ACs | Status | Commit |
|---|-------|-----|--------|--------|
| C1 | <vertical slice> | AC1 | DONE | <sha> |
| C2 | <vertical slice> | AC2 | IN_PROGRESS | — |
| C3 | <vertical slice> | AC3 | TODO | — |

## Log

- <date> C1 DONE <sha>. Verify: `<command>` → <result excerpt>.
- <date> C2 SPLIT → C2a, C2b (plan needed 7 bullets).
- <date> New chunk C4 discovered while implementing C2 (session bug).

## Amendments

- A1 <date> AC3 deferred to #<M> — user: "<quoted approval>".
- A2 <date> AC5 amended. Original: "<old text>" → new: "<new text>" — user: "<quoted approval>".
```

---

## Status Values

**AC:** `FAILING` (initial) → `PASS` (verified, with evidence) | `DEFERRED` (approved).
A `PASS` reverts to `FAILING` if re-verification on HEAD fails.

**Chunk:** `TODO` → `IN_PROGRESS` → `DONE` | `BLOCKED` | `SPLIT`.
`SPLIT` chunks are never implemented; their children carry the work.

---

## Update Rules

- Write the ledger **before** reporting to the user, so a session crash loses nothing.
- Evidence = command + result excerpt + SHA. "Tests pass" alone is not evidence.
- Never rewrite an AC statement on your own. A user-approved amendment updates
  the table row to the new text, marked `(amended A<k>)`, and its Amendments entry
  keeps the original text plus the user's quoted approval. The amended AC resets to
  `FAILING` unless existing evidence already meets the new text on the current HEAD.
- Append to Log; do not edit past Log entries.

---

## Issue Comment Sync

Only with `sync: on`, recorded after explicit user consent.

**First post** (write the body to a temp file first):

```bash
gh issue comment <N> --body-file <tmp-body.md>
```

The command prints the comment URL ending in `#issuecomment-<id>`. Store `<id>` in
the ledger header.

**Every later update** edits that same comment by id:

```bash
gh api -X PATCH "repos/{owner}/{repo}/issues/comments/<id>" -F body=@<tmp-body.md>
```

Do not use `--edit-last`. It edits your most recent comment on the issue, which may
not be the progress comment.

**Body**: the AC table and chunk table from the ledger, plus one line saying
"Progress tracker — updated after each chunk". Use no `@` mentions and no closing
keywords. Local file paths and evidence excerpts are fine. Secrets never go in.

If a sync call fails, record it in Log, tell the user, and continue the loop.
Sync is a mirror, not a gate.

---

## Resume Reconciliation

Run before any implementation in a new session:

1. Read the whole ledger (not only status columns).
2. `git status` and `git branch --show-current`. Is this the ledger's branch?
3. `git log --oneline <baseline>..HEAD`. For each `DONE` commit:
   `git merge-base --is-ancestor <sha> HEAD`.
4. `git diff` / `git diff --staged` for the `IN_PROGRESS` chunk. Does the
   uncommitted work match its reviewed plan? If it diverges, re-run the `hotfix` review.
5. Run the full test suite.
6. Re-read the issue (`gh issue view <N> --comments`) for AC changes since the freeze.
   Changes need user approval as an Amendment.

Any mismatch (a missing SHA, a wrong branch, failing tests, a changed issue) → record
it in Log, report it, and wait. Never "fix up" the ledger to match a guess.
