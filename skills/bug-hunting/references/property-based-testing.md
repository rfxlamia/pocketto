# Property-Based Evidence Discovery

## Contents
- [Overview](#overview)
- [When to Use](#when-to-use)
- [When to Skip](#when-to-skip)
- [Deriving Properties from Contracts](#deriving-properties-from-contracts)
- [Generators and Input Domains](#generators-and-input-domains)
- [Stateful and Model-Based Checks](#stateful-and-model-based-checks)
- [Shrinking and Replay](#shrinking-and-replay)
- [Tooling](#tooling)
- [Budgets, Isolation, and Authorization](#budgets-isolation-and-authorization)
- [Validating a Counterexample](#validating-a-counterexample)
- [Reporting](#reporting)

## Overview

Property-based testing (PBT) generates many inputs or operation sequences, checks
that a stated invariant holds for each, and shrinks any failure to a small
counterexample. In bug hunting it is an **evidence discovery** technique, mainly
for proactive hunts where no symptom is known yet. In reactive mode, use it only
when it helps reproduce or characterize the reported failure.

PBT is optional. It adds no phase, no mandatory dependency, and no mandatory
command. A counterexample proves that behavior violated a property. It does not
say why: root cause still comes from Phase 3.

---

## When to Use

Good targets have a crisp contract and cheap, side-effect-free execution:

- Pure transformations: parsers, formatters, encoders, math, sorting, normalization
- Round trips: serialize/deserialize, encode/decode, export/import
- State transitions: state machines, reducers, status flows, queues
- Permission and policy checks: "a user without role R never gets access A"
- Idempotence, commutativity, monotonicity, conservation (totals, counts, balances)
- Differential checks against a reference implementation or an older version

## When to Skip

Skip, and record the skip reason in the hunt report, when:

- No independent contract exists for the target's behavior
- Each execution is expensive (network calls, long jobs, paid APIs)
- Execution has live or destructive side effects that cannot be isolated
- The input domain cannot be described without reproducing the implementation
- Proactive scope is read-only and no isolated temporary location is permitted

A skipped target is not a finding. Use source inspection and the other Phase 1
techniques for it.

---

## Deriving Properties from Contracts

Take every property from an independent source: a specification, documented API
behavior, acceptance criteria, a type or schema contract, or an established domain
rule. Cite that source next to the property.

Derive the expected result from the contract, not from the implementation under
test. A property copied from the code only checks that the code agrees with itself.

| Contract source | Example property |
|-----------------|------------------|
| API docs: "`parse(format(x))` returns `x`" | Round trip holds for every valid `x` |
| Acceptance criterion: "cart total never negative" | `total(cart) >= 0` for any sequence of add/remove |
| Domain rule: "a transfer conserves money" | Sum of balances is unchanged by `transfer` |
| Schema: "IDs are unique" | No two created records share an ID |

---

## Generators and Input Domains

- Split the **valid input domain** from the **invalid input domain**. Properties about
  valid inputs use generators constrained to that domain. Invalid inputs get their
  own property, usually "rejected with the documented error".
- Constrain generators to what the contract allows; do not filter most generated
  values away, which starves the run.
- Include edge cases deliberately: empty, single element, maximum length, boundary
  numbers, unicode, duplicate keys, ordering ties.

## Stateful and Model-Based Checks

For stateful systems, generate **sequences of operations** and compare the system
against a simple model (a map, a list, a counter) after each step. Use this only when
the target is a state machine or store and a model is cheap to write; it is optional.

---

## Shrinking and Replay

- Let the framework **shrink** a failure to the smallest counterexample. A local
  harness without shrinking should at least retry with smaller inputs by hand.
- Record the **seed** and any replay path the framework prints.
- **Replay** the exact counterexample at least once before reporting it. Turn it into
  a deterministic example-based test that becomes the Phase 1 feedback loop.
- For nondeterministic failures, record the observed frequency and the conditions;
  do not claim deterministic reproduction.

---

## Tooling

Prefer a framework the repository already depends on, and follow the repository's
test conventions. Examples by ecosystem:

| Ecosystem | Framework |
|-----------|-----------|
| JavaScript / TypeScript | fast-check |
| Python | Hypothesis |
| Rust | proptest |
| Go | rapid |

Never install a new dependency silently. If no framework is available, either ask
the user before adding one or write a small bounded local harness (a seeded loop over
generated inputs) in an isolated temporary location.

---

## Budgets, Isolation, and Authorization

Set explicit budgets before the first run and report them:

- **Runs** per property (for example 200 for a fast pure function, fewer for slow ones)
- **Time** per property and for the whole campaign
- **Scope**: the list of targets and properties; do not drift beyond it

Run against isolated fixtures and temporary directories only. Never use production
data, live services, or destructive side effects.

Respect the hunt's boundaries:

- **Proactive read-only scope:** write probes only to an isolated temporary location
  outside the repository, or ask the user first; otherwise report the limitation.
- **User authorization:** committing a permanent property test is a code change and
  needs authorization like any fix.
- **Pocket Education:** when Education mode is on, do not write probes or tests into
  the learner's repository; use an isolated temporary location or describe the
  property for the learner to write.

---

## Validating a Counterexample

A failing property is a product defect only after the experiment itself is ruled out.
Check, in order:

1. **Invalid property** — does the contract actually promise this? Re-read the source.
2. **Generator** — did it produce an input outside the valid domain?
3. **Harness or fixture** — wrong setup, shared state between runs, stale build?
4. **Environment** — time zone, locale, clock, file system, concurrency limits?
5. **Product defect** — only now classify the observation as ✅ CONFIRMED and take it
   to Phase 2.

If step 1–4 explains the failure, fix the experiment and rerun; it is not a finding.

---

## Reporting

Record each counterexample with the fields in the Evidence Report template of
`evidence-collection.md`: target and revision, contract source, property, generator
and domain, tool and version, command and configuration, configured and actual runs,
seed or replay path, minimised counterexample, observed vs expected, replay result.

A campaign that passes within its budget is not proof of correctness. Report it as
"no findings within the tested scope and budget", with that scope and budget stated.
