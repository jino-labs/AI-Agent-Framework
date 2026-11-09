---
description: Run a refinement pass over existing backlog items — INVEST per letter, Definition of Ready, missing unhappy paths, oversized stories, and estimate proposals. Use for "refine the backlog", "is this story ready", "groom these items before planning".
---

# Refine backlog: $ARGUMENTS

Review the items named in `$ARGUMENTS` (IDs, a feature, a state, or the whole backlog if
unspecified) against `${CLAUDE_PLUGIN_ROOT}/AGENTS.md`.

## Steps

1. **Select the items.** Default to everything in `state: new` or `refined` — the ones that
   would otherwise walk into sprint planning unready. Read the repo's own Definition of
   Ready/Done (`CONTRIBUTING.md`, `DEFINITION_OF_DONE.md`, `docs/`) and prefer it over the
   generic one.
2. **Review** each via `[SubAgent] Backlog Reviewer`:
   - INVEST, reported **per letter**, quoting the offending text and giving a concrete rewrite.
   - Definition of Ready: persona, benefit, unhappy paths, open questions, dependencies,
     estimate, size, parent link, rank. A missing rank is a question for the product owner.
   - The usual real findings: happy-path-only criteria, unfalsifiable wording ("fast",
     "intuitive"), acceptance criteria that are really a task list, a missing out-of-scope
     section, an orphaned story, a pointed spike.
3. **Fix what's unambiguous** directly in the files — a missing unhappy path, a vague criterion
   made measurable, a missing out-of-scope section. **Raise, don't invent**, anything needing a
   product decision: a fabricated business rule gets implemented as if it were real.
4. **Split** anything failing **S**mall via `/scrum-agent:split-story`.
5. **Estimate** unestimated items — proposals against the reference story with explicit
   reasoning, as input to planning poker, never as the team's number.
6. **Promote** items that now pass to `state: ready`, and report the ones that don't with
   exactly what's blocking them and who can unblock it.
7. **Summarize**: a table of `Ready` / `Needs work` / `Split`, then the open questions grouped
   by who can answer them — that list is the actual output of a refinement session.

Close with the invoked-agents footer.
