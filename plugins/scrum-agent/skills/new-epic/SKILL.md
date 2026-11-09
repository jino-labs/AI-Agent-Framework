---
description: Create an Epic — business outcome, hypothesis, success metrics with baselines, and non-goals — as the top of a new backlog branch. Use for "start an epic for X", "we're planning a big initiative around Y".
---

# New epic: $ARGUMENTS

Frame `$ARGUMENTS` as an Epic, following `${CLAUDE_PLUGIN_ROOT}/AGENTS.md`.

## Steps

1. **Check the level first.** An Epic is a business outcome spanning quarters. If `$ARGUMENTS`
   could be built and shipped as one thing, it's a **Feature** — say so and use
   `[SubAgent] Feature Author` instead. Getting this wrong produces an epic that's really a
   story with ceremony around it.
2. **Locate the backlog** (`docs/backlog/`, `docs/product/`, `backlog/`, `.backlog/`) or
   propose creating `docs/backlog/` with the layout from `AGENTS.md`. Scan for the highest
   allocated `EPIC-###`.
3. **Gather the outcome facts** — ask, don't assume: which metric should move, its current
   baseline, which persona benefits, what's explicitly a non-goal, and the deadline or
   constraint driving it. A baseline you invent will be quoted back as fact.
4. **Write** via `[SubAgent] Epic Author`: outcome, hypothesis (`We believe that… will result
   in… we will know when…`), success metrics table with baselines, non-goals, open questions.
5. **Decompose** into Features with `/scrum-agent:decompose-epic` — or say explicitly that
   decomposition is the next step, and stop. A one-Feature Epic means it isn't an outcome.
6. **Record**: write `<backlog>/epics/EPIC-###-<slug>.md`, refresh `<backlog>/README.md`.

Ask what outcome the epic is chasing if `$ARGUMENTS` only names a project. Close with the
invoked-agents footer.
