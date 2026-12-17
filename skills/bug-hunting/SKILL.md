---
name: bug-hunting
description: "Use when fixing bugs, debugging failures, or proactively reviewing code for hidden bugs. Reactive mode: fix known bugs. Proactive mode: hunt for bugs in code. Enforces confirmed root cause before any fix."
---

# Bug Hunting

## Overview

Bugs have root causes. Symptoms have patches. Patches create future bugs.

**Core principle:** A claim is not evidence. Evidence is not root cause. Root cause is not a fix.

**Violating the letter of this process is violating the spirit of bug hunting.**

## Two Modes

| Mode | Trigger | First Question |
|------|---------|----------------|
| **Reactive** | "Fix this bug", "test failing", "production error" | What is the confirmed root cause? |
| **Proactive** | "Review this code", "find bugs in...", "audit this" | What could go wrong? Where are the weakest points? |

Both modes follow the same 5 phases (Phases 2-4 only for a confirmed candidate, see below). Entry point differs; discipline does not.

**Pocket Education guard (reactive mode).** If the memory file in your context (`CLAUDE.md` / `AGENTS.md`) has **no** `## Pocket Education` heading, ignore this paragraph. If it has one, confirm with `npx -y pocketto-pi edu --json --contract 3`; when `data.education` is `true` (or the command errors), ask before Phase 0: "Pocket Education is on here. Do you want to hunt this bug yourself with guidance (→ `pocket-education`), or should I fix it?" Make no fix until the user explicitly chooses. An explicit handover already given in `pocket-education` for this task counts as the answer. Proactive audits that change no code are unaffected; a proactive probe or property test runs only in an isolated temporary location outside the repository, or with the user's authorization, otherwise report the limitation.

## The Three Iron Laws

```
LAW 1: NO FIX WITHOUT CONFIRMED ROOT CAUSE
LAW 2: NO CLAIM WITHOUT EVIDENCE
LAW 3: FIX THE SOURCE, NOT THE SYMPTOM
```

**The Laws are non-negotiable. All three must hold for every bug.**

If you haven't confirmed root cause → you cannot propose a fix.
If you have evidence → state it explicitly. Never say "probably" or "almost certainly."
If the fix is at the crash site → trace back further. The source is upstream.

## The Five Phases

Complete each phase before proceeding. No skipping. Phases 0–1 always run. Phases 2-4 run only for a confirmed candidate: a reproduced reactive bug, or an observed violation in a proactive hunt. A proactive hunt that confirms nothing goes straight to [Proactive Hunt Outcomes](#proactive-hunt-outcomes); never invent a primary bug to fill the phases.

### Phase 0: Reconnaissance

**BEFORE touching any code or error message:**

1. What is the **expected behavior**? (What should it do, not what it does?)
2. What **type of bug** is this?
   - Logic error, race condition, data corruption, integration failure, performance, security
3. What **components** are involved?
4. What are **common bugs** in this domain/language/framework?
5. **Proactive mode:** pick targets and the invariants they must keep. Take each invariant from an independent contract (spec, documented API, acceptance criteria, established domain rule), never from the implementation under test. Separate the valid input domain from the invalid one.

→ **If expected behavior is unclear: stop and clarify before proceeding.** In proactive mode this applies per target: clarify it, or record "no independent contract" as that target's skip reason and continue with the others.

*This phase prevents "fixing" intentional behavior and grounds your investigation.*

### Phase 1: Evidence Hunt

**Collect evidence. Do not interpret yet.**

→ **Read `references/evidence-collection.md` for the feedback-loop, minimisation, and instrumentation techniques**

1. Read ALL error messages and stack traces — every line, every file path
2. **Build a feedback loop (reactive).** Phase 1 is complete only when you can name one command you have already run, with its invocation and redacted output shown, that is:
   - [ ] **red-capable** — drives the real bug code path and asserts the reported symptom
   - [ ] **deterministic** — or, for a flaky bug, fails at a pinned, high reproduction rate
   - [ ] **fast** — seconds, not minutes
   - [ ] **agent-runnable** — a human runs it only through a structured HITL script

   No such command, no Phase 3. If the bug stays nondeterministic below a usable rate, record the observed frequency and conditions and escalate as inconclusive; do not fix.
3. **Minimise** the reproduction until every remaining element is load-bearing
4. Check recent changes — git diff, recent commits, new dependencies
5. Add diagnostic instrumentation at component boundaries; tag every debug line (`[DEBUG-a4f2]`) so cleanup is one grep. Performance regressions use a baseline measurement and bisection instead of logs.

**Proactive mode:** discovery starts without a known error. The Phase 1 gate is a contract-grounded property with a runnable, bounded probe, or a recorded skip reason for each target. When a target suits generated inputs, read `references/property-based-testing.md` before writing the probe. A counterexample enters Phase 2 only after its property and harness are validated and it replays.

**Classify every piece of evidence:**
- ✅ **CONFIRMED** — reproducible, directly observed
- 🔍 **SUSPECTED** — correlates but not proven
- 💭 **THEORETICAL** — logical inference, not yet observed

**No fix attempts in this phase. Evidence collection only.**

### Phase 2: Blast Radius Mapping

**Before tracing the root cause, map the full surface.**

→ **Read `references/blast-radius.md` before this phase**

1. Document the **primary bug** with its evidence classification
2. **Search for sibling suspects** from every angle, and keep a search log:
   - Other functions with the same pattern
   - Related code paths that could fail the same way
   - Adjacent components that share the broken assumption
   - Related paths that share the violated invariant (reuse the property where it applies)

   Each suspect needs evidence from the search. Zero additional suspects is a valid result when the search log shows the angles were covered; never invent a suspect to fill a quota.
3. Classify each suspect by severity:
   - 🔴 **Critical** — data loss, security breach, crash in production
   - 🟠 **High** — wrong output, significant user impact
   - 🟡 **Medium** — intermittent, workaround exists
   - 🟢 **Low** — cosmetic, rare edge case

*Fixing one bug while missing three siblings is not a fix — it's a delay.*

### Phase 3: Root Cause Trace

**Trace backward to the origin. Not where it crashes — where it starts.**

→ **Read `references/root-cause-tracing.md` for complete backward tracing technique**

For each bug in Phase 2:
1. Where does the bad value **originate**?
2. What **called** this code with the bad value?
3. Keep tracing **up** until you find the source — not the crash site
4. Generate **3-5 ranked, falsifiable hypotheses** before testing any: "If X is the cause, changing Y makes it disappear." Show the batch and continue unless the user objects; in a non-interactive run, record the ranked batch in the report.
5. Test in rank order — one change, one variable per test, using the Phase 1 feedback loop. In a proactive hunt without authorization to edit, run these experiments on a temporary copy outside the repository.

A counterexample is not a root cause. It proves the behavior is wrong, not why.

**Gates:**
- A hypothesis is confirmed → state "Root cause is X because [confirmed evidence Y]" and proceed.
- Every hypothesis in the batch is refuted → return to Phase 1 for new evidence, then form a second batch.
- Two batches are refuted → **stop and report inconclusive** with the evidence and refuted hypotheses. An architectural cause is one possible conclusion and needs its own evidence; refuted hypotheses alone do not prove it.

### Phase 4: Resolution

**Fix confirmed root causes. Make bugs structurally impossible.**

→ **Read `references/defense-in-depth.md` for layered validation patterns**

1. **Create failing test first** — before writing the fix (write a minimal failing test that reproduces the bug; use TDD: test must fail for the right reason before any code is written). If the only available seam is too shallow to reproduce the real pattern, record "no correct seam" as a finding instead of writing a false-confidence test.
2. **Fix one bug at a time** — address the root cause, not the crash site
3. **Apply defense-in-depth** — validate at multiple layers so the bug cannot recur
4. **Verify** — test passes, no regressions, issue resolved; replay any counterexample and rerun the relevant property checks
5. **Clean up** — remove every tagged debug line: grep the source and test files you instrumented for the session tag and get no matches. Documentation and literal test fixtures that mention the tag are not debug lines; a repository-wide search is not the gate.

**Priority order:** 🔴 Critical → 🟠 High → 🟡 Medium → 🟢 Low

## Proactive Hunt Outcomes

A proactive hunt ends with one of these per target, stated with its scope (targets, revision, properties, budget); a report may combine them across targets:

| Outcome | Meaning |
|---------|---------|
| **Confirmed findings** | Each finding has replayable evidence and went through Phases 2-4 as far as the user authorized |
| **No findings within the tested scope and budget** | The probes ran and found nothing; a passing campaign is not proof of correctness |
| **Inconclusive with blockers** | Name what blocked the hunt (unsuitable target, missing contract, unsafe execution, nondeterminism, a budget that cut runs short); list unverified suspicions from source inspection here as 🔍 SUSPECTED, never as findings |

Fix phases still need a confirmed root cause and the user's authorization.

## Evidence Language Rules

| Forbidden phrase | Why | Required replacement |
|------------------|-----|----------------------|
| "almost certainly" | Claim disguised as evidence | State the actual evidence or say "SUSPECTED" |
| "probably X" | Guess dressed as diagnosis | Reproduce it or mark as 💭 THEORETICAL |
| "appears to be" | Hedged assumption | Run the trace. Confirm or mark SUSPECTED. |
| "root cause is X" | May be proximate, not source | Complete Phase 3 trace first |
| "fix is safe regardless of cause" | Skips Law 1 entirely | No. Root cause first. Always. |
| "investigate later/next sprint" | Deferred symptom patch | Do not ship a fix without its root cause confirmed |

## Red Flags — STOP and Return to Phase 0

- "Quick fix for now, investigate later"
- "The correlation is too strong to be coincidence" → correlation ≠ causation
- "The fix is minimal/one-line, it can't hurt anything"
- "Expert/senior/manager already confirmed the root cause" → verify it yourself
- "I don't fully understand but this should work"
- Each fix reveals a new problem in a different place → stop fixing; gather evidence about the shared design before the next attempt

## Quick Reference

| Phase | Purpose | Gate to proceed |
|-------|---------|-----------------|
| **0. Reconnaissance** | What should it do? What type of bug? | Expected behavior (or contract invariant) is clear |
| **1. Evidence Hunt** | Feedback loop, minimise, classify | Red-capable command already run (reactive); probe run or skip reason recorded (proactive) |
| **2. Blast Radius** | Primary + evidence-backed suspects + severity | Search log covers every angle |
| **3. Root Cause Trace** | Ranked hypothesis batch, trace to origin | Root cause CONFIRMED, or inconclusive after two batches |
| **4. Resolution** | Test, fix source, add layers, clean up | All 🔴 Critical resolved, tests pass, no tagged debug lines |

## Supporting Techniques

- **`references/evidence-collection.md`** — Feedback loops, minimisation, tagged instrumentation, performance branch
- **`references/blast-radius.md`** — Surface mapping: finding adjacent bugs before fixing one
- **`references/root-cause-tracing.md`** — Backward tracing and ranked hypothesis batches
- **`references/defense-in-depth.md`** — Layered validation to make bugs structurally impossible
- **`references/property-based-testing.md`** — Load only when a target suits generated inputs (contract invariants, shrinking, replay, budgets)

**Related skills:**
- **TDD skill** (any environment) — For failing test creation (Phase 4, Step 1)
- **Verification** — Verify fix before claiming success: re-run full test suite, confirm issue resolved, no regressions
