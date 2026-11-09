---
description: Run sprint planning — write the sprint goal, compute capacity, select ready items in rank order, break them into tasks of a day or less, and record risks. Use for "plan the next sprint", "what can we commit to", "sprint planning for S07".
---

# Sprint planning: $ARGUMENTS

Plan the sprint named in `$ARGUMENTS`, following `${CLAUDE_PLUGIN_ROOT}/AGENTS.md` →
sprint planning. Use `${CLAUDE_PLUGIN_ROOT}/templates/sprint.md` for the file shape.

## Steps

1. **Gather the real numbers — ask, don't assume.** Sprint dates, who is on the team, their
   available days, holidays, on-call, planned support, and the focus factor. Never assume 100%
   focus, and never invent someone's availability; a capacity number built on a guess produces
   a commitment the team can't meet.
2. **Establish velocity**: a **range** from `completed_points` in the last 3–5 closed sprint
   files (`/scrum-agent:close-sprint` records it). If there's no history, say so and plan
   conservatively rather than inventing a number.
3. **Write the sprint goal first** — one sentence naming the outcome, *before* selecting items,
   so selection can serve it. If the candidate items don't add up to a coherent sentence, say
   plainly that this is a to-do list, not a sprint, and propose a goal that would make it one.
4. **Check readiness**: only items meeting the Definition of Ready are eligible. Route anything
   unready to `/scrum-agent:refine-backlog` instead of pulling it in optimistically — that's
   the single most common way a sprint fails in week two.
5. **Select** in `rank` order up to capacity, via `[SubAgent] Task Planner`. If items have no
   rank, ask the product owner for the order. Record stretch items separately; they are never
   counted in the committed total.
6. **Break down** each committed story into Tasks of ≤ 1 day, covering the whole Definition of
   Done — tests, migration, docs, telemetry, review — not just "implement". More than ~8 tasks
   for one story means it was too big.
7. **Record risks and dependencies**, each with a mitigation or an owner.
8. **Write** `<backlog>/sprints/<id>.md`, set committed stories to `state: in-sprint`, refresh
   `<backlog>/README.md`.
9. **Offer** `/scrum-agent:sync-backlog` if items were created or edited along the way. Moving a
   story to `in-sprint` needs no sync: `state`, tasks and the sprint itself aren't published to
   GitHub.

## Rules

- Story points are relative size, never hours — don't publish a conversion, and don't turn the
  capacity table into an hours-vs-points reconciliation.
- Commit to what fits the *range*, not the best sprint the team ever had.
- The sprint goal is the deliverable of planning. A sprint with items but no goal has no way to
  make a trade-off mid-sprint.

Close with the invoked-agents footer.
