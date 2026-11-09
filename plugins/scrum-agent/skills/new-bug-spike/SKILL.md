---
description: Create a Bug (observed vs. expected behavior, reproduction, impact) or a Spike (a timeboxed question with a written answer) in the backlog. Use for "log this bug", "file a defect", "we need to investigate X before estimating", "registra este bug".
---

# New bug or spike: $ARGUMENTS

Turn `$ARGUMENTS` into a Bug or a Spike, following `${CLAUDE_PLUGIN_ROOT}/AGENTS.md`.

## Steps

1. **Pick the type.** Something behaves differently from what's expected: **Bug**. The team can't
   estimate or decide until it learns something: **Spike**. A change to what's expected is neither:
   it's a story, so route to `/scrum-agent:new-story`.
2. **Gather the facts.** Bug: the exact observed behavior, where it's documented as different, how
   to reproduce it, who's affected. Spike: the single question, what it unblocks, the timebox. Ask
   for what's missing. Anything still unknown becomes `> **Open question:**`, never a guess.
3. **Write** via `[SubAgent] Bug Spike Author`, which allocates the ID and writes
   `<backlog>/bugs/` or `<backlog>/spikes/`. A bug needs no Epic above it, and links a parent
   Feature only when one is identifiable.
4. **Review** via `[SubAgent] Backlog Reviewer`: a bug gets reproducible steps and falsifiable
   criteria. INVEST doesn't apply to a spike; check that it has one question and a timebox, and no
   points.
5. **Offer** `/scrum-agent:sync-backlog` to project it to GitHub Issues — as an offer, not an action.

Close with the invoked-agents footer.
