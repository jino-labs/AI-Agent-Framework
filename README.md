# AI Agent Framework

A general-purpose **marketplace of AI agents and skills**, installable as **Claude Code
plugins** via a plugin marketplace. It currently contains four plugins:

| Plugin | Domain | Source |
|---|---|---|
| **`car-agent`** | **Car anatomy & mechanics reference knowledge** — components, categories/segments, trade-offs. Answers questions / writes content; doesn't scaffold code. | [`SKILL.md`](./plugins/car-agent/skills/anatomia-coche/SKILL.md) |
| **`scrum-agent`** | **Scrum backlog management** — an Azure DevOps-style Epic → Feature → User Story → Task hierarchy, INVEST-checked stories with Gherkin acceptance criteria, story splitting, estimation, sprint planning, and a deterministic markdown ↔ GitHub Issues sync. | [`AGENTS.md`](./plugins/scrum-agent/AGENTS.md) |
| **`dotnet-ddd`** | **.NET DDD / Clean Architecture knowledge** — API/Application/Domain/Infrastructure/Transversal layering, Result pattern with self-contained errors, UnitOfWork, EF Core, HTTP resilience, `IMiddleware`/attribute filters, xUnit. Agents + skills that write and verify code. | [`AGENTS.md`](./plugins/dotnet-ddd/AGENTS.md) |
| **`statusline`** | **A two-line powerline status line for Claude Code** — path, agent/model and a context bar; provider-coloured repo, branch-type-coloured branch and session/weekly usage with warning colours. | [`statusline.js`](./plugins/statusline/scripts/statusline.js) |

## `car-agent` plugin

A pure knowledge plugin — no agents, hooks, or MCP, just a skill Claude loads when the topic
comes up.

| Component | What it does |
|---|---|
| **Skills** | `/car-agent:anatomia-coche` — car anatomy/mechanics reference (engine & fuel, wheels & tyres, lighting, transmission & brakes, suspension & steering, body & exterior, body-type/segment classification), with per-topic reference files under `skills/anatomia-coche/references/`. Auto-triggers on car-component questions even without an explicit invocation. |

## `dotnet-ddd` plugin

A self-contained agent framework for building .NET Web APIs with layered DDD / Clean
Architecture. All conventions live in [`AGENTS.md`](./plugins/dotnet-ddd/AGENTS.md), packaged
inside the plugin (`${CLAUDE_PLUGIN_ROOT}/AGENTS.md`) so it works in any repo the plugin is
installed into — it doesn't depend on an external template repo or on the consumer already
having its own `AGENTS.md`.

| Component | What it does |
|---|---|
| **Planner** | `ddd-architect` — holds the layer map and returns an ordered plan tagged with the `[SubAgent]` for each step. Writes no code and starts no subagents; the main conversation or a skill runs the plan. |
| **Subagents** | `[SubAgent] Domain Layer`, `[SubAgent] Application Layer`, `[SubAgent] Infrastructure Layer`, `[SubAgent] API Layer`, `[SubAgent] Transversal Layer`, `[SubAgent] Test Author` — one per layer, invoked by the main conversation or a skill. Each writes its layer, then runs `dotnet build`/`dotnet test` before finishing. |
| **Skills** | `/dotnet-ddd:new-solution`, `/dotnet-ddd:new-feature`, `/dotnet-ddd:new-endpoint`, `/dotnet-ddd:add-migration`, `/dotnet-ddd:ddd-review`, `/dotnet-ddd:new-middleware` — workflow entry points that orchestrate the subagents above. |
| **Templates** | `templates/foundations.md` — the shared types every aggregate builds on (`Result`, `Error`, `BaseEntity`, `Repository<T>`, `UnitOfWork`, `ResultFilter`, `ExceptionHandlingMiddleware`) and the project reference table. |
| **Hooks** | `UserPromptSubmit` injects a short convention reminder, in .NET projects only, when the prompt (in English or Spanish) mentions DDD/layers, UnitOfWork, EF Core migrations, testing, the Result pattern, DTOs/Value Objects/mapping, HTTP resilience, or middlewares/filters. `PreToolUse` runs a safety guard — see below. |

Every response that orchestrates one or more `[SubAgent]`s ends with a footer listing which
ones were invoked, and every code change ships with passing xUnit tests — see `AGENTS.md` for
the full process rules.

### The safety guard

**Enabling this plugin turns the guard on for every project and session**, not only .NET ones,
because plugin hooks are global. It answers allow, ask or deny:

| Action | Allowed | Asks | Denied |
|---|---|---|---|
| **Read** | Anywhere, including other plugins and NuGet sources | `.env`, key files (`.pem`, `.key`, `.pfx`, `.p12`) | Secrets: `~/.ssh`, `~/.aws`, Claude credentials, private keys... |
| **Write** | Project, temp, assistant memory and plans | Outside the project, `.env`, project agents/skills/commands | Secrets, shell profiles, Claude settings and hooks, git hooks, system locations |
| **Shell** | Everything else | Recursive delete outside the project or of an unresolved path, running a file it just downloaded, scheduled tasks | `rm -rf` of root/home/project, download piped into an interpreter, reverse shells, encoded PowerShell, touching secrets, modifying executable configuration |

It fails closed: unreadable input or an internal error denies the call. It's a **guard rail, not a
sandbox**: command analysis is pattern matching, so a determined script can get past it, and MCP
tools aren't covered. Use OS-level sandboxing for real isolation.

Optional policy files take the shape `{ "allowPaths": [...], "denyCommandPatterns": [...] }`.
`~/.claude/security-policy.json` honours both. `<project>/.claude/security-policy.json` honours only
`denyCommandPatterns`: a cloned repo can tighten the rules but never widen its own permissions.

## `scrum-agent` plugin

A self-contained agent framework for running a product backlog with Scrum. All conventions live
in [`AGENTS.md`](./plugins/scrum-agent/AGENTS.md), packaged inside the plugin
(`${CLAUDE_PLUGIN_ROOT}/AGENTS.md`) so it works in any repo it is installed into.

| Component | What it does |
|---|---|
| **Planner** | `scrum-master` — holds the work-item routing map and returns an ordered plan tagged with the `[SubAgent]` for each step. Writes no files and starts no subagents; the main conversation or a skill runs the plan. |
| **Subagents** | `[SubAgent] Epic Author`, `[SubAgent] Feature Author`, `[SubAgent] Story Author`, `[SubAgent] Bug Spike Author`, `[SubAgent] Task Planner`, `[SubAgent] Backlog Reviewer`, `[SubAgent] Tracker Sync` — one per work-item level plus review and sync, invoked by the main conversation or a skill. Each loads only the conventions its own level needs. |
| **Skills** | `/scrum-agent:new-epic`, `/scrum-agent:decompose-epic`, `/scrum-agent:new-story`, `/scrum-agent:new-bug-spike`, `/scrum-agent:refine-backlog`, `/scrum-agent:split-story`, `/scrum-agent:sprint-plan`, `/scrum-agent:close-sprint`, `/scrum-agent:sync-backlog`. |
| **Templates** | `templates/{epic,feature,user-story,sprint,bug-spike}.md` — the body shape each author agent fills in. |
| **Sync engine** | `scripts/backlog-sync.js` — dependency-free Node. Parses frontmatter, projects issue bodies, hashes them, classifies drift and writes back, deterministically. The subagent and CI run the *same* engine, so they can't disagree. `scripts/backlog-sync.test.js` covers the logic; `tests/sync-e2e.test.js` runs the real engine, `--apply` included, against an in-memory GitHub. |
| **Hooks** | `UserPromptSubmit` runs the sync **plan** phase (read-only, cached, `gh`-gated) before answering a backlog-shaped prompt, so the model starts from the real drift state rather than a stale assumption — and, in projects with a backlog or on prompts clearly about one, in English or Spanish, injects the matching convention snippet. It never runs `--apply`: that's a shared-state write needing confirmation, and a hook fires with no chance to ask. |
| **CI** | [`.github/workflows/scrum-backlog-sync.yml`](./.github/workflows/scrum-backlog-sync.yml) — a **reusable workflow other repos import**. Copy-paste caller: [`examples/backlog-sync.caller.yml`](./plugins/scrum-agent/examples/backlog-sync.caller.yml). |

### The sync paradigm: folder first, tracker projected

**Backlog files are the source of truth; GitHub Issues are a projection — and nothing syncs
automatically.** There is no daemon and `gh` has no watch mode, so a sync happens only when
`/scrum-agent:sync-backlog` (or the CI workflow) runs. Drift is therefore expected, and it's
handled by splitting ownership per field instead of merging everything both ways:

| Field | Owner | Direction |
|---|---|---|
| Title, body, acceptance criteria, scope, labels, parent links | **File** | file → issue |
| Issue number + URL, open/closed state | **GitHub** | issue → file |
| Checkbox ticks in the issue | **GitHub** | never mirrored; not drift, and kept when the file is pushed |
| Assignee, milestone, Project fields, comments | **GitHub** | never written by the sync |

`state`, `rank`, tasks and sprints stay in the files. Closing an issue sets `state: done`.

Items are paired by *two* independent links — `github_number:` in frontmatter and a hidden
`<!-- scrum-agent:id=US-021 -->` marker ending the issue body — so a lost frontmatter re-pairs
instead of creating duplicates. A `synced_hash` ancestor gives a three-way check: file-only
changes push, while an issue edit or **both sides changing blocks until someone picks a side**
with `--apply --accept-file <id>` or `--accept-issue <id>`. Anything else the engine can't safely
decide blocks too: a linked issue that no longer exists, several issues claiming one id, a duplicate
id or unknown parent, or an issue list too long to rule out duplicates. Every run is plan →
confirm → apply, and the frontmatter write-back is what makes re-running a no-op.

### Use the CI workflow from another repo

```yaml
jobs:
  backlog:
    uses: jino-labs/AI-Agent-Framework/.github/workflows/scrum-backlog-sync.yml@main
    permissions:
      contents: write   # only needed to commit the frontmatter write-back
      issues: write
    with:
      backlog-dir: docs/backlog
      apply: ${{ github.event_name == 'push' }}   # plan-only on pull requests
```

On pull requests it runs the **read-only plan** and fails the job when files and Issues have
drifted in a way only a human should resolve; on `main` it applies and commits the write-back, so
that branch has to accept the workflow's push. Blocked items are skipped and fail the job rather
than being overwritten, and picking a side stays a manual step. To target another repository, pass
`target-repo` plus a `backlog_token` secret, since `GITHUB_TOKEN` can't reach it.

## `statusline` plugin

A status line for Claude Code, drawn as powerline segments with Nerd Font glyphs:

```
 <os> ▶[ path ]▶[ @agent [model] ]▶[ Context ███████▍░░ 74% · 1M ]▶
[ owner/repo ]▶[ branch ● worktree ]▶ Session 31% · 2h14m | Weekly 88%
```

| Segment | What it shows |
|---|---|
| **OS** | Windows / macOS / Linux icon on the terminal background. |
| **Path** | The session's working directory (`~` for home). |
| **Agent / model** | `@agent` when the session runs as an agent, then `[model]`. |
| **Context** | Context window used, as a bar and %, plus the window size (`200k`, `1M`). |
| **Repo** | `owner/repo` from `origin`, coloured by provider: GitHub black, Azure DevOps blue, GitLab orange, Bitbucket light blue, any other host git orange. |
| **Branch** | Green for the default branch (`origin/HEAD`, else `main`/`master`), blue for `feat/…`, red for `rls/…` or a tag, grey otherwise. `●` when there are uncommitted changes; a worktree icon and path inside a linked worktree. |
| **Session / Weekly** | 5-hour and 7-day usage %, the session's time to reset. Each turns orange above 70% and red above 90%, independently. |

Segments without data are left out: no git segments outside a repo, no usage before Claude Code
reports it.

| Component | What it does |
|---|---|
| **Skills** | `/statusline:setup` — runs the installer. `/statusline:setup --force` replaces a status line something else configured; `/statusline:setup --uninstall` removes it. |
| **Scripts** | `scripts/install.js` copies `statusline.js` into the Claude config directory (`$CLAUDE_CONFIG_DIR` or `~/.claude`) and sets `statusLine` in its `settings.json`, backing the file up first and touching no other key. The script is copied rather than referenced from the plugin folder because that path changes with every plugin version. Re-run setup after updating the plugin to pick up the new script. |

Needs Node 18+ on `PATH` and a Nerd Font (e.g. CaskaydiaCove Nerd Font) selected in the terminal.
Touch `~/.claude/statusline-debug` to have the script save the last JSON it received to
`~/.claude/statusline-last.json`.

If `dotnet-ddd` is enabled, its safety guard denies writes to Claude settings, so
`/statusline:setup` is blocked while that plugin is on.

## Install

From a clone of this repo (local-path marketplace):

```shell
/plugin marketplace add .
/plugin install car-agent@jino-agents
/plugin install dotnet-ddd@jino-agents
/plugin install scrum-agent@jino-agents
/plugin install statusline@jino-agents
```

Or, once pushed to GitHub, by repo:

```shell
/plugin marketplace add jino-labs/AI-Agent-Framework
/plugin install car-agent@jino-agents
/plugin install dotnet-ddd@jino-agents
/plugin install scrum-agent@jino-agents
/plugin install statusline@jino-agents
```

Try `car-agent`: `/car-agent:anatomia-coche turbo vs atmosférico`, or just ask "qué diferencia
hay entre un SUV y una berlina" and the skill engages automatically.

Try `scrum-agent`: `/scrum-agent:new-story guest checkout`. Asking `scrum-master` to "break down
the checkout epic" returns a plan that names the right `[SubAgent]` for each step.

Try `dotnet-ddd`: `/dotnet-ddd:new-solution Acme.Shop` to start from nothing, or from an existing
solution `/dotnet-ddd:new-feature Order`. Asking `ddd-architect` to "add a search-by-name endpoint
to Products" returns a plan that names the right `[SubAgent]` for each step.

Try `statusline`: `/statusline:setup`, and the status line appears on the next refresh.

### Develop / test locally without installing

```shell
claude --plugin-dir ./plugins/car-agent
claude plugin validate ./plugins/car-agent

claude --plugin-dir ./plugins/dotnet-ddd
claude plugin validate ./plugins/dotnet-ddd
node ./plugins/dotnet-ddd/hooks/security-guard.test.js
node ./plugins/dotnet-ddd/hooks/inject-context.test.js

claude --plugin-dir ./plugins/scrum-agent
claude plugin validate ./plugins/scrum-agent
node ./plugins/scrum-agent/scripts/backlog-sync.test.js
node ./plugins/scrum-agent/tests/sync-e2e.test.js
node ./plugins/scrum-agent/tests/hooks.test.js

claude --plugin-dir ./plugins/statusline
claude plugin validate ./plugins/statusline
node ./plugins/statusline/tests/statusline.test.js
```

## Conventions

- **Car domain** — [`SKILL.md`](./plugins/car-agent/skills/anatomia-coche/SKILL.md): anatomy/
  mechanics explained outside-in (classification → body → wheels/tyres → lighting → engine →
  transmission/brakes → suspension), always with trade-offs, correct Spanish terminology, and
  no invented precise specs.
- **Scrum domain** — [`AGENTS.md`](./plugins/scrum-agent/AGENTS.md): Epic → Feature → User Story
  → Task, vertical-slice stories with observable Gherkin criteria, INVEST and the Definition of
  Ready as a gate, SPIDR splitting, relative estimation that never converts to hours, and a
  files-are-truth GitHub Issues projection with explicit, confirmed syncs. Product facts are
  never invented — missing ones become open questions.
- **.NET DDD domain** — [`AGENTS.md`](./plugins/dotnet-ddd/AGENTS.md): layered Clean
  Architecture on .NET 10+, Result pattern with self-contained errors, UnitOfWork-only persistence,
  resilient outbound HTTP that doesn't retry unsafe methods by default, `IMiddleware`/attribute
  filters in the API layer, and mandatory xUnit coverage with a build-and-test-before-done
  discipline.

## License

MIT — see [LICENSE](./LICENSE).
