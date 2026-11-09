---
description: Close a finished sprint — record committed and completed points for future velocity, what was accepted and what carried over, and the outcome of the review and retrospective. Use for "close the sprint", "the sprint ended", "record the retro", "cierra el sprint".
---

# Close sprint: $ARGUMENTS

Close the sprint named in `$ARGUMENTS` (the active one if it doesn't say), following
`${CLAUDE_PLUGIN_ROOT}/AGENTS.md` → "Closing a sprint".

## Steps

1. **Find the sprint file** under `<backlog>/sprints/` and read its committed items. If it's
   already `state: closed`, stop and say so.
2. **Get the real state first.** If the backlog syncs with GitHub, run the plan from
   `/scrum-agent:sync-backlog`, because closed issues are what mark a story `done`. Then ask about
   anything still open: it's the team's call whether each one met the Definition of Done.
3. **Count honestly:** a story counts only if it meets the Definition of Done. There's no partial
   credit, and stretch items that finished count as completed but not as committed.
4. **Ask for the review and retrospective outcomes:** what stakeholders accepted or asked to change,
   what went well or badly, and which improvement actions the team agreed, each with an owner. If
   these meetings haven't happened, leave the sections empty and say so. Don't write them yourself.
5. **Record** via `[SubAgent] Task Planner`: `committed_points`, `completed_points` and
   `state: closed` in the frontmatter, plus the Review and Retrospective sections. Unfinished stories
   go back to `state: ready` for the next planning unless the team says otherwise; re-estimating
   them is the team's call.
6. **Report** committed vs. completed, what carried over, and the velocity range the next planning
   will use. Velocity is an observation, not a target, and never a per-person metric, so don't
   comment on who delivered what.

Refresh `<backlog>/README.md`. Close with the invoked-agents footer.
