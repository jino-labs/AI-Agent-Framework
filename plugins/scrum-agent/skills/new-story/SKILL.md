---
description: Generate well-formed user stories from a feature, a request, or a rough idea — As a/I want/so that, Gherkin acceptance criteria covering happy and unhappy paths, explicit out-of-scope — then INVEST-review them. Use for "write user stories for X", "turn this into stories", "we need a story for Y".
---

# New user story: $ARGUMENTS

Turn `$ARGUMENTS` into one or more **vertical-slice** user stories, following
`${CLAUDE_PLUGIN_ROOT}/AGENTS.md`. Mirror the closest existing story for tone and depth.

## Steps

1. **Locate the backlog and the parent.** Glob for the backlog directory; find the parent
   Feature. If `$ARGUMENTS` describes something bigger than one sprint, it is a **Feature**, not
   a story — say so and route to `/scrum-agent:decompose-epic` instead of writing a giant story.
   If no parent Feature exists, create one via `[SubAgent] Feature Author` rather than orphaning
   the story.
2. **Gather product facts before writing.** Persona, the benefit behind the request, the
   business rules, and what's explicitly out of scope. **Ask now** — one round of questions
   beats six stories built on a guess. Anything still unknown becomes an explicit
   `> **Open question:**` line, never an invented rule.
3. **Write** via `[SubAgent] Story Author`: the story sentence, Context, Gherkin acceptance
   criteria (happy path *and* the unhappy ones — invalid input, empty state, permission denied,
   upstream failure), non-behavioral checklist, and a mandatory Out of scope section.
4. **Review** via `[SubAgent] Backlog Reviewer`: INVEST per letter with concrete rewrites, plus
   the Definition of Ready. Not optional — writing and validating are one unit of work.
5. **Split** anything that fails **S**mall (> 8 points, > ~10 scenarios, "and"/"or" in the
   title) via `/scrum-agent:split-story` rather than shipping an oversized story.
6. **Estimate**: `[SubAgent] Backlog Reviewer` proposes a relative size against the reference
   story, with reasoning — framed as input to planning poker, never as the team's number.
7. **Record**: allocate the next free `US-###`, write
   `<backlog>/stories/US-###-<slug>.md`, add it to the parent Feature's story list, refresh
   `<backlog>/README.md`.
8. **Offer** to project it to GitHub Issues with `/scrum-agent:sync-backlog` — don't do it
   unasked; issues are shared state.

## Rules

- One story = one persona = one capability. A specific persona, never "as a user".
- The `so that` clause carries the benefit — if it restates the capability, dig deeper.
- No solution in the title; no class/table/endpoint names in acceptance criteria.
- Every criterion observable and falsifiable. "Fast", "intuitive" and "works correctly" are not
  criteria.
- Reject `As a developer, I want to refactor…` — that's a Task or a tech-debt item.

Close with the invoked-agents footer.
