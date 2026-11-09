---
description: Break an Epic into Features (the Azure DevOps level between Epic and User Story), and each Feature into vertical-slice User Stories, then INVEST-review the result. Use for "break down this epic", "what features does X need", "decompose EPIC-003".
---

# Decompose epic: $ARGUMENTS

Decompose the Epic named in `$ARGUMENTS` into **Features**, then into **User Stories**,
following `${CLAUDE_PLUGIN_ROOT}/AGENTS.md`. This is the level chain that makes a big outcome
plannable: Epic (outcome) → Feature (shippable capability) → Story (demonstrable slice).

## Steps

1. **Read the epic** and its existing children. If the epic has no measurable outcome, fix that
   first via `[SubAgent] Epic Author` — decomposing an unmeasurable epic just distributes the
   vagueness across ten items.
2. **Plan** with `scrum-master`: an ordered, `[SubAgent]`-tagged list of the Features and their
   stories. Gather the missing product facts *before* delegating.
3. **Features** via `[SubAgent] Feature Author` — one per shippable capability (1–3 sprints
   each), with a value statement tied to the epic's metric, both halves of scope (in *and* the
   adjacent thing people will assume), feature-level acceptance, and dependencies.
   - More than ~8 features → this is really two epics.
   - Exactly one feature → the epic isn't an outcome. Flag it.
4. **Stories** via `[SubAgent] Story Author` — vertical slices per feature, each demonstrable
   alone, with Gherkin criteria covering happy and unhappy paths. Use the SPIDR/workflow
   patterns in `AGENTS.md` to decide where the slices fall.
   - **Never** slice by layer ("frontend story"/"backend story"), team, or phase
     ("design"/"build"/"test").
5. **Review** every item via `[SubAgent] Backlog Reviewer`: INVEST per letter with rewrites,
   Definition of Ready, and a split proposal for anything oversized.
6. **Estimate** the stories via `[SubAgent] Backlog Reviewer` — proposals against the reference
   story, as input to planning poker.
7. **Record**: write each file, keep the parent's child-list consistent with the files on disk,
   refresh `<backlog>/README.md`.
8. **Offer** `/scrum-agent:sync-backlog` to project everything to GitHub Issues — as an offer,
   not an action.

Sequence the features by value and dependency, and say which one you'd ship first and why.
Close with the invoked-agents footer.
