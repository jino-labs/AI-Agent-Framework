# Sprint planning reminder (auto-injected)

1. **Sprint goal first** — one sentence naming the outcome, written *before* item selection so
   selection can serve it. If the committed items don't add up to a sentence, it's a to-do
   list, not a sprint.
2. **Capacity** — members × available days × focus factor, minus holidays, on-call, planned
   support and ceremonies. Ask for the real numbers; don't assume a 100% focus factor.
3. **Select** in `rank` order from **ready items only** (Definition of Ready), stopping at
   capacity. Anything not ready gets refined next sprint, not pulled in optimistically.
4. **Break down** committed stories into Tasks of ≤ 1 day.
5. **Record risks and dependencies** with a mitigation or an owner.

Stretch items are recorded separately and are **not** counted in the committed total.

The sprint file (`docs/backlog/sprints/<id>.md`) holds goal, dates, capacity, committed items
with points, stretch items, tasks and risks. Forecast with a velocity **range** from
`completed_points` in the last 3–5 closed sprints — never a single number presented as a promise.
`/scrum-agent:close-sprint` records those points, plus the review and retrospective outcomes.
