# Closing Gate

`Closes #N` tells the tracker, reviewers, and stakeholders the issue is finished.
Merging it auto-closes the issue. Load this in Phase 2 and complete every step in
order.

## Preconditions

- No chunk is `TODO`, `IN_PROGRESS`, or `BLOCKED`.
- Every AC is `PASS` or `DEFERRED`. `DEFERRED` needs quoted user approval in the
  ledger's Amendments and a linked follow-up issue.
- Working tree is clean except the ledger, which is never committed. HEAD is the
  commit you will push.

## Re-verify on HEAD

Per-chunk evidence was true for its commit. Later chunks may have broken it.
1. Run the full test suite, plus lint and build if the project has them.
2. Re-run every `PASS` AC's verification command or manual check on HEAD.
3. Record fresh evidence (command, output excerpt, HEAD SHA) in the ledger.
4. Any failure → that AC goes back to `FAILING`. Fix it as a new chunk through the
   loop, then restart this gate.

## Independent AC Audit

Dispatch a fresh-context subagent (general-purpose; read-only). Do not audit
yourself. Paste the inputs verbatim. Do not summarize them.

## Auditor Prompt

```
You are an independent acceptance auditor. You did not write this code. Your job is
to try to FALSIFY each acceptance criterion, not to confirm it.

## Issue #<N> — frozen acceptance criteria
<paste AC table: id, statement, verification method>

## Deferred criteria (do not audit; check the approval and link exist)
<paste DEFERRED rows + amendment quotes>

## Branch diff (whole PR, including commits made before the loop)
Run: git diff <merge-base>..HEAD (read-only), where <merge-base> is
`git merge-base <default-branch> HEAD`. Read the changed files as needed.

## Fresh evidence on HEAD <sha>
<paste re-verification outputs>

For each non-deferred AC return:
- AC id
- Verdict: MET | NOT_MET | UNVERIFIABLE
- Evidence: file:line or command output supporting the verdict
- Gap: what is missing (if not MET)

Also flag closing keywords (close/fix/resolve variants + any #<number>) in every
commit message: git log --format=%B <merge-base>..HEAD

Final line: AUDIT: PASS (all non-deferred MET, no keyword in commits) or AUDIT: FAIL
```

## Decide the Keyword

| Audit result | Action |
|---|---|
| `AUDIT: PASS` | PR body uses `Closes #N` |
| Any `NOT_MET` | New chunk(s) through the loop, then rerun the gate |
| Any `UNVERIFIABLE` | Make it verifiable (test or concrete check), then rerun. If the user declines, ship `Refs #N` |
| Commit has a closing keyword | Report to the user; propose rewording (history rewrite needs their consent). Until reworded, no PR may be merged in a way that keeps that commit (merge or rebase), even a `Refs #N` draft — state this in the PR body |

If the user wants to ship before the gate passes, open a **draft** PR with `Refs #N`
and list the open ACs. Never write `Closes #N` to make a board look done.

Push and `gh pr create` only after the user confirms.

## PR Body Template

```markdown
## Summary
<1–3 sentences>

Closes #<N>

## Acceptance criteria
| AC | Statement | Evidence on <HEAD sha> | Chunk commit |
|----|-----------|------------------------|--------------|
| AC1 | ... | `<command>` → <result> | <sha> |
| AC3 | ... | DEFERRED → #<M> (approved <date>) | — |

## Independent audit
AUDIT: PASS — <one-line summary>
```

For an incomplete ship, replace `Closes #<N>` with `Refs #<N> — open: AC<k> (<reason>)`
and replace the audit line with the actual result, or `AUDIT: not run`.
