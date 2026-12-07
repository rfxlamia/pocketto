# Ledger Format

The ledger is the loop's working state. It lets a fresh session resume without memory
and is the source for the issue progress comment. Load this in Phase 0 (create) and
on Resume (reconcile).

## Location

`docs/pocket/hotfix-loop/YYYY-MM-DD-issue-<N>-<slug>.md`

Often gitignored: it is local working state. Do not force-add it. Commits, the PR
body, and the optional issue comment are the durable record.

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

| # | Scope | Completes | Advances | Status | Commit |
|---|-------|-----------|----------|--------|--------|
| C1 | <vertical slice> | AC1 | — | DONE | <sha> |
| C2 | <enabling refactor> | — | AC2 | IN_PROGRESS | — |
| C3 | <vertical slice> | AC2, AC3 | — | TODO | — |

## Log

- <date> C1 plan reviewed (APPROVED round 1): <plan bullets verbatim>.
- <date> C1 DONE <sha>. Verify: `<command>` → <result excerpt>.
- <date> C2 SPLIT → C2a, C2b (plan needed 7 bullets).
- <date> New chunk C4 discovered while implementing C2 (session bug).

## Amendments

- A1 <date> AC3 deferred to #<M> — user: "<quoted approval>".
- A2 <date> AC5 amended. Original: "<old text>" → new: "<new text>" — user: "<quoted approval>".
```

## Status Values

- AC: `FAILING` → `PASS` (verified) | `DEFERRED` (approved). Failed re-verification → `FAILING`.
- Chunk: `TODO` → `IN_PROGRESS` → `DONE` | `BLOCKED` | `SPLIT` (children carry the work).

## Update Rules

- Write the ledger **before** reporting to the user, so a session crash loses nothing.
- Evidence = command + result excerpt + SHA. "Tests pass" alone is not evidence.
- Never rewrite an AC statement on your own. A user-approved amendment updates
  the table row to the new text, marked `(amended A<k>)`, and its Amendments entry
  keeps the original text plus the user's quoted approval. The amended AC resets to
  `FAILING` unless existing evidence already meets the new text on the current HEAD.
- Append to Log; do not edit past Log entries.

## Issue Comment Sync

Only with `sync: on`, recorded after explicit user consent.

```bash
gh issue comment <N> --body-file <tmp-body.md>   # first post; store <id> from #issuecomment-<id>
gh api -X PATCH "repos/{owner}/{repo}/issues/comments/<id>" -F body=@<tmp-body.md>   # every update
```

Never `--edit-last` (it may hit another comment). Body: the ledger's AC and chunk
tables plus "Progress tracker — updated after each chunk". No `@` mentions, no
closing keywords, no secrets. A failed sync is logged and reported; the loop
continues (sync is a mirror, not a gate).

## Resume Reconciliation

Run before any implementation in a new session:

1. Read the whole ledger (not only status columns).
2. `git status` and `git branch --show-current`. Is this the ledger's branch?
3. `git log --oneline <baseline>..HEAD`. For each `DONE` commit:
   `git merge-base --is-ancestor <sha> HEAD`.
4. `git diff` / `git diff --staged` for the `IN_PROGRESS` chunk. Does the
   uncommitted work match its reviewed plan in the Log? If it diverges, or no
   reviewed plan and verdict are logged, re-run the `hotfix` review.
5. Run the full test suite.
6. Re-read the issue (`gh issue view <N> --comments`) for AC changes since the freeze.
   Changes need user approval as an Amendment.

Any mismatch (a missing SHA, a wrong branch, failing tests, a changed issue) → record
it in Log, report it, and wait. Never "fix up" the ledger to match a guess.
