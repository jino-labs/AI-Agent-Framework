# Work item hierarchy reminder (auto-injected)

Azure DevOps Agile hierarchy — **Feature is the level between Epic and User Story**:

| Level | Answers | Horizon | Size |
|---|---|---|---|
| **Epic** | Which business outcome? | Quarters | Months |
| **Feature** | Which shippable capability delivers part of it? | 1–3 sprints | Weeks |
| **User Story** | Which single slice of value can a user exercise? | One sprint | 1–8 points |
| **Task** | Which piece of work implements the story? | Hours | ≤ 1 day |

- Every Feature has one parent Epic; every Story has one parent Feature. A story with no
  feature means the feature was skipped, not that it doesn't exist.
- **A story is a vertical slice** — it crosses every layer it needs and is demonstrable alone.
  "Create the table" / "build the backend" are Tasks, not stories.
- Tasks are created at sprint planning by the team, not during refinement.
- Spikes are timeboxed and never pointed. Bugs are sized like stories.

Files live in `docs/backlog/{epics,features,stories,bugs,spikes,sprints}/<ID>-<slug>.md` with YAML
frontmatter (`id`, `type`, `title`, `parent`, `state`, `rank`, `points`, `labels`). `rank` is the
backlog order, lowest first, set by the product owner. Tasks live in the sprint file. IDs are stable
and never reused. Templates: `${CLAUDE_PLUGIN_ROOT}/templates/`.
