# AC Intake and Chunking

Grinding-lite: just enough discovery to get testable ACs and safe chunks. No spec
document, no design proposals. Load this in Phase 0, steps 2–3.

## Extract

Read the issue body and comments. Collect ACs from, in order of preference:
1. An explicit "Acceptance criteria" / "Definition of done" section or task list.
2. Concrete expected-behavior statements ("should", "must", "when X then Y").
3. Maintainer comments that narrow or add requirements (quote the comment).

Keep the issue's own AC numbering when it has one.

## Normalize

Every AC must be testable by a command or a concrete manual check. Rewrite only for
testability. Never change meaning.

| Issue says | Normalized AC |
|---|---|
| "Errors are shown clearly" | "Given an API 4xx/5xx, the form shows the server message below the submit button" |
| "Works on mobile" | "At 375px width the page has no horizontal scroll and all actions are tappable" |
| "Should be fast" | Ask for the number. Do not invent a threshold. |

Each normalized AC gets: a one-line Given/When/Then, how it will be verified
(command or manual check), and the source (issue line or comment).

Ask the user only when the interpretation changes behavior or scope (one question
per message). Otherwise propose a default and label it `assumed`.

## Freeze

Show the full AC list with sources. After the user confirms:
- Write it to the ledger with the freeze date. All statuses `FAILING`.
- From here on, AC text changes only via a user-approved Amendment.

## Chunking Rules

1. **Vertical slice.** Each chunk delivers observable behavior end to end. Do not
   slice by layer ("all migrations", then "all endpoints"), because a layer chunk
   satisfies no AC on its own.
2. **Hotfix-sized.** Brief plan ≤5 bullets, about 1–4 files. If larger, split again.
3. **Covers ≥1 AC** and can be verified alone after its commit.
4. **Dependency-ordered.** A chunk never relies on a later chunk.
5. **Enabling chunks** (a refactor needed by later ACs) are allowed. List the ACs
   they unblock, and they still need verification (the suite stays green).

## Coverage Matrix

Before leaving setup, show:

| AC | Chunks |
|----|--------|
| AC1 | C1 |
| AC2 | C2, C3 |

Every AC needs ≥1 chunk. A chunk with no AC must be an enabling chunk with a stated
reason. An uncovered AC blocks setup.

## Off-Ramps

- One chunk covers everything → tell the user, then use `hotfix` alone.
- More than 8 chunks, or ACs that need architecture decisions or contested trade-offs
  → recommend `pocket-grinding`, and stop unless the user overrides.
