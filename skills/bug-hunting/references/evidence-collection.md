# Evidence Collection (Phase 1)

## Overview

Evidence collection is not investigation. Do not interpret while collecting.
Collect first, classify, then analyze. Mixing phases causes premature conclusions.

**Core rule:** Every statement about the bug must trace to a piece of evidence.
"Almost certainly X" is not evidence. Running the code and observing X is evidence.

---

## Evidence Classification

Mark every piece of evidence before proceeding to Phase 2:

| Class | Meaning | Example |
|-------|---------|---------|
| ✅ CONFIRMED | Directly observed, reproducible | "Stack trace shows line 47 throws NPE on every run" |
| 🔍 SUSPECTED | Correlated, not yet proven | "Error started after config change" |
| 💭 THEORETICAL | Logical inference, not observed | "jwt.verify could return null if secret is wrong" |

**Rule:** You may not write "root cause is X" if X is SUSPECTED or THEORETICAL.
Only CONFIRMED evidence can support a root cause claim.

---

## Single-Component Bug: Checklist

```
□ Read full error message and stack trace (every line)
□ Note: file path, line number, function name, error type
□ Build a red-capable feedback loop and run it once (see below)
□ No feedback loop yet → keep building one; do not theorise or fix
□ Minimise the reproduction
□ Check git log: what changed in the last N commits?
□ Check environment: versions, config, env vars
□ Classify evidence before moving to Phase 2
```

---

## Multi-Component Bug: Diagnostic Instrumentation

When the system has multiple components (API → service → database, CI → build → deploy),
instrument EACH boundary before drawing any conclusions.

**Template:**

```
For EACH component boundary:
  1. Log what data ENTERS the component
  2. Log what data EXITS the component
  3. Verify state/config at this layer
  4. Run once — observe where it breaks
  THEN: identify the failing boundary
  THEN: investigate that specific component
```

**Example — auth pipeline:**
```bash
# Layer 1: Check token at entry point
echo "[DEBUG-a4f2] Token received: ${TOKEN:+SET (${#TOKEN} chars)}${TOKEN:-NOT SET}"

# Layer 2: Check what JWT decode receives
echo "[DEBUG-a4f2] Decoding with secret: ${JWT_SECRET:+SET}${JWT_SECRET:-NOT SET}"

# Layer 3: Check decoded value
# (add console.error before the crash line)
console.error('[DEBUG-a4f2] decoded:', JSON.stringify(decoded), 'type:', typeof decoded)

# Layer 4: Check what gets passed to downstream
console.error('[DEBUG-a4f2] userId:', userId, 'from decoded:', decoded?.id)
```

Run, observe output. The layer where value goes wrong is your investigation target.

**Do not guess which layer is broken before running this.**

---

## Building a Feedback Loop (Reactive Gate)

Phase 1 in reactive mode is done only when you can name **one command** you
have already run, and show its invocation and redacted output. The command must be:

| Property | Meaning |
|----------|---------|
| **Red-capable** | Drives the real bug code path and asserts the reported symptom. A command that cannot fail on this bug proves nothing. |
| **Deterministic** | Same result every run. For a flaky bug: a pinned, high reproduction rate (for example 18/20 runs with a fixed seed or load). |
| **Fast** | Seconds. A slow loop makes every hypothesis expensive. |
| **Agent-runnable** | The agent runs it. A human runs it only through a structured HITL script with exact steps and the observation to report. |

No such command, no Phase 3.

**Ways to build one, in order of preference** (take the first that works):

1. **Failing test** at the closest seam that still exercises the real pattern
2. **HTTP script** (`curl` or a small client) against a local instance
3. **CLI invocation + snapshot diff** of the output
4. **Headless browser** script for UI-only symptoms
5. **Trace replay** of a captured request, event log, or message
6. **Purpose-built harness** that calls the component directly
7. **Fuzz or property loop** when the trigger input is unknown (see `property-based-testing.md`)
8. **Bisection** (`git bisect run <command>`) when a known-good revision exists
9. **Differential run** against a known-good version or reference implementation
10. **HITL script** as the last resort

**Nondeterministic bugs.** Find the variable (load, data, timing, ordering) and pin it.
Looping the test inside one command (for example 200 iterations that fail if any
iteration fails) is a valid way to raise the per-command rate. If the reproduction rate stays too low to be usable, record the observed frequency,
the conditions, and the limitation, and escalate as inconclusive. Do not fix.

**Production-only bugs.** Add production-safe, tagged logging and capture the next
occurrence as a trace you can replay locally.

---

## Minimise the Reproduction

Before root-cause tracing, shrink the reproduction until every remaining element is
load-bearing: remove an input field, a step, a config value, or a dependency, rerun
the loop, and keep the removal only if the loop stays red. A minimal reproduction
shrinks the hypothesis space for Phase 3.

---

## Tagged Debug Logs

Give every temporary debug line one tag for the session, for example `[DEBUG-a4f2]`:

```js
console.error('[DEBUG-a4f2] decoded:', JSON.stringify(decoded));
```

Keep a list of every file you instrument. Cleanup is then mechanical and checkable
before the fix is declared done: scan exactly those files for the tag you used.

```bash
# The files instrumented during this hunt, and this session's tag
grep -n "\[DEBUG-a4f2\]" bin/auth.js src/auth.js test/auth.test.js   # must return nothing
```

Do not scan documentation or literal test fixtures; they may mention the tag on purpose.

## Performance Regressions

Logs distort timing, so performance regressions take a different branch:

1. **Baseline** — measure the good revision and the bad one with the same command,
   input, and machine; repeat runs and report the spread.
2. **Bisect** — `git bisect run` with a threshold check on that measurement.
3. **Profile** the first bad commit only after bisection names it.

---

## Checking Recent Changes

```bash
# What changed recently?
git log --oneline -20

# What exactly changed in a commit?
git show <hash>

# What changed in a specific file?
git log -p -- path/to/file.js

# What's different between working and broken?
git diff <last-good-commit> HEAD -- path/to/affected/area/
```

Look for: dependency updates, config changes, environment variable additions,
schema migrations, new code paths in the affected area.

---

## Common Evidence Mistakes

| Mistake | What it causes | Correct approach |
|---------|---------------|------------------|
| Reading the error and jumping to cause | Skips evidence collection | Write down the evidence first, analyze second |
| "I've seen this before" | Confirmation bias | Treat each bug as new. Verify your pattern. |
| Accepting correlation as causation | Wrong root cause, wrong fix | Deployment ≠ caused the bug. Prove the link. |
| Stopping at first plausible explanation | Symptom fix | Keep tracing. Is this the source or a midpoint? |
| Not classifying evidence | Claims without foundation | Every statement needs a classification (✅/🔍/💭) |

---

## Evidence Report Template

Before moving to Phase 2, write:

```
## Evidence Report

Error: [exact error message]
Location: [file:line]
Feedback loop: [command]  → last output: [redacted]
Reproduction rate: [N/M runs] under [conditions: seed, load, data]
Minimised: [what was removed; what remains load-bearing]

Counterexample (property-based or fuzz evidence only):
  Target / revision: [component, commit SHA]
  Contract source: [spec, documented API, acceptance criterion]
  Property: [invariant checked]
  Generator / domain: [valid input domain and constraints]
  Tool / version: [framework and version, or local harness]
  Command / config: [invocation, run count, time budget]
  Runs: [configured] configured, [actual] executed
  Seed / replay: [seed or replay path]
  Minimised input: [shrunk counterexample]
  Observed vs expected: [observed] vs [expected per contract]
  Replay result: [replayed N/N, or observed frequency if nondeterministic]

CONFIRMED evidence:
- [observation 1]
- [observation 2]

SUSPECTED evidence:
- [correlation 1]
- [correlation 2]

THEORETICAL:
- [inference 1]

Recent changes relevant:
- [commit or change]
```

This report is your Phase 2 input. It must exist before Blast Radius Mapping.

---

## Credits

The feedback-loop gate, minimisation step, ranked hypothesis batches, tagged debug
logs, and performance branch are adapted, in Pocket's own wording, from the
`diagnosing-bugs` skill in [mattpocock/skills](https://github.com/mattpocock/skills)
(v1.3.1, MIT License).
