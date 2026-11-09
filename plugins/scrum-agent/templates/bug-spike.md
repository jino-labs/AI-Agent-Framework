# Bug and Spike templates

Two item types that are not user stories. Copy the relevant half.

## Bug

```markdown
---
id: BUG-000
type: bug
title: <what is broken, from the user's side>
parent: FEAT-000        # the feature whose behavior is wrong, when identifiable
state: new
rank:
points:                 # sized like a story once understood
labels: [bug]
---

# BUG-000 — <title>

## Observed

<What actually happens. Include the exact error, screenshot reference, or log line.>

## Expected

<What should happen, and which acceptance criterion or documented behavior says so.>

## Steps to reproduce

1. <step>
2. <step>

**Environment:** <version / browser / OS / tenant> · **Frequency:** <always | intermittent, N%>
· **First seen:** <date or release>

## Impact

<Who is affected, how many, and what the workaround is — this is what drives priority.>

## Acceptance criteria

```gherkin
Scenario: <the previously broken path now works>
  Given <the reproduction state>
  When <the action>
  Then <the expected result>
```

- [ ] A regression test covers this path
```

## Spike

A spike buys information. It is **timeboxed, never estimated in story points**, and its
deliverable is a written answer — not shippable code.

```markdown
---
id: SPIKE-000
type: spike
title: <the question, phrased as a question>
parent: FEAT-000
state: new
rank:
timebox: 2d             # hours or days — never points
labels: [spike]
---

# SPIKE-000 — <title>

## Question

<The single decision this spike unblocks. If there are two questions, there are two spikes.>

## Why now

<Which story is un-estimable or un-startable until this is answered.>

## Timebox

<n> days, ending <date>. The timebox is the exit condition — when it expires the spike ends,
answered or not, and what was learned is written down either way.

## Deliverable

- [ ] A written recommendation with the options considered and the trade-offs
- [ ] An estimate for the blocked story, or a statement of what still blocks it
- [ ] <throwaway prototype, benchmark numbers, vendor comparison — as applicable>

## Findings

<Filled in as the spike runs. This section is the actual product of the spike.>
```
