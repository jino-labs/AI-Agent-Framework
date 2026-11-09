---
id: US-000
type: user-story
title: <capability, no solution>
parent: FEAT-000
state: new
rank:
points:
labels: []
---

# US-000 — <title>

**As a** <specific persona>
**I want** <capability>
**so that** <benefit — not a restatement of the capability>.

## Context

<Why this story now, what the user does today instead, and links to the parent feature and any
existing code/design it touches.>

## Acceptance criteria

```gherkin
Scenario: <happy path, named by its outcome>
  Given <starting state>
  When <the single action>
  Then <observable result>
  And <second observable result>

Scenario: <unhappy path — invalid input, empty state, permission denied, upstream failure>
  Given <starting state>
  When <the action>
  Then <observable, specific failure behavior>
```

Non-behavioral criteria:

- [ ] <accessibility / performance budget / telemetry / localization — each one measurable>

## Out of scope

- <the adjacent behavior a reviewer will otherwise assume is included>

## Open questions

> **Open question:** <blocking unknown — a story cannot be Ready while one is unresolved>

## Notes

<Technical constraints, affected components, data/migration considerations. Never acceptance
criteria in disguise.>
