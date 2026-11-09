# Acceptance criteria reminder (auto-injected)

Acceptance criteria define **done**, not *how*. Two forms, used together:

1. **Gherkin scenarios** for behavior — one scenario per rule, unhappy paths included:

```gherkin
Scenario: Invalid postcode is rejected
  Given I am on the checkout page
  When I enter an address whose postcode fails validation
  Then I see an inline error naming the postcode field
  And the address is not stored
```

2. **A checklist** for non-behavioral criteria — performance budgets, accessibility,
   telemetry, localization, permissions. Each one measurable.

Rules:

- **Every criterion is observable and falsifiable.** A tester who has never seen the code runs
  it and gets an unambiguous pass/fail. "Works correctly", "user-friendly", "performant" are
  not criteria — replace them with the measurement.
- Cover unhappy paths: invalid input, empty state, permission denied, upstream timeout,
  concurrent edit. Happy-path-only means not refined.
- One Given/When/Then chain per scenario; multiple `When`s usually mean two scenarios.
- 3–7 scenarios is healthy. Over ~10 → the story is too big, split it.
- Criteria never name a class, table, endpoint or framework.

**Definition of Ready**: real persona + genuine benefit · criteria covering happy and unhappy
paths · no blocking open questions · estimated · fits in one sprint · parent feature linked.

**Definition of Done** is the team's — read the repo's (`CONTRIBUTING.md`,
`DEFINITION_OF_DONE.md`) before falling back to the generic one.
