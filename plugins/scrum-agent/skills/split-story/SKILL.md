---
description: Split an oversized user story into vertical slices using SPIDR and workflow patterns, each slice keeping its own acceptance criteria. Use for "this story is too big", "split US-021", "how do we break this down".
---

# Split story: $ARGUMENTS

Split the story named in `$ARGUMENTS` into slices that are each still **demonstrable**,
following `${CLAUDE_PLUGIN_ROOT}/AGENTS.md` → splitting patterns.

## Steps

1. **Read the story** and confirm it actually needs splitting: > 8 points, > ~10 scenarios,
   "and"/"or" in the title, multiple personas, or it doesn't fit the sprint. If none of those
   hold, say so — splitting a story that fits just creates coordination overhead.
2. **Diagnose *why* it's big** before choosing a pattern. The reason picks the split:
   | Symptom | Pattern |
   |---|---|
   | Unknowns dominate the estimate | **S**pike — carve out the investigation, timeboxed |
   | Several routes through it (card/PayPal/gift card) | **P**aths — happy path first |
   | Several clients or channels | **I**nterfaces — web, then mobile, then API |
   | Many data shapes or locales | **D**ata — one format/currency first |
   | Stacked business rules | **R**ules — basic validation first, rules layered on |
   | A multi-step process | **Workflow steps** — thinnest end-to-end path first |
   | It's really four operations | **CRUD** — create/read/update/delete |
   | Performance is half the work | **Defer performance** — make it work, then fast |
3. **Propose the slices** via `[SubAgent] Backlog Reviewer` before writing anything: the slice
   titles, what each demonstrates, and the shipping order with the reasoning. Get agreement.
4. **Write** the slices via `[SubAgent] Story Author`. Each one gets its **own** acceptance
   criteria — copy the relevant scenarios in, never cross-reference the original — its own new
   `US-###`, and the same parent Feature.
5. **Resolve the original explicitly**: either close it as replaced (record the successor IDs
   in it) or promote it to a Feature with the slices as its children. Say which, and why.
6. **Re-estimate** each slice. Slices that sum to far more than the original usually mean the
   split introduced coupling — check that before accepting the numbers.
7. **Record**: update the parent Feature's story list and `<backlog>/README.md`.

## Rules

- **Vertical only.** Never split by layer ("frontend story"/"backend story"), by team, or by
  phase ("design story"/"build story"). A slice nobody can demo is a Task, not a story.
- Every slice must stand alone — if slice 2 is worthless without slice 3, they're one story.
- Don't split below ~1 point; the coordination cost exceeds the benefit.

Close with the invoked-agents footer.
