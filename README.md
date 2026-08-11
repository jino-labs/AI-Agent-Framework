# AI Agent Framework

A general-purpose **marketplace of AI agents and skills** — installable as **Claude Code
plugins** (via a plugin marketplace) and/or as **GitHub Copilot instruction files**, so the
same knowledge applies in both tools. It currently contains two plugins:

| Plugin | Domain | Source |
|---|---|---|
| **`car-agent`** | **Car anatomy & mechanics reference knowledge** — components, categories/segments, trade-offs. Answers questions / writes content; doesn't scaffold code. | [`SKILL.md`](./plugins/car-agent/skills/anatomia-coche/SKILL.md) |
| **`dotnet-ddd`** | **.NET DDD / Clean Architecture knowledge** — API/Application/Domain/Infrastructure/Transversal layering, Result pattern with self-contained errors, UnitOfWork, EF Core, HTTP resilience, `IMiddleware`/attribute filters, xUnit. Agents + skills that write and verify code. | [`AGENTS.md`](./plugins/dotnet-ddd/AGENTS.md) |

## `car-agent` plugin

A pure knowledge plugin — no agents, hooks, or MCP, just a skill Claude (or Copilot) loads
when the topic comes up.

| Component | What it does |
|---|---|
| **Skills** | `/car-agent:anatomia-coche` — car anatomy/mechanics reference (engine & fuel, wheels & tyres, lighting, transmission & brakes, suspension & steering, body & exterior, body-type/segment classification), with per-topic reference files under `skills/anatomia-coche/references/`. Auto-triggers on car-component questions even without an explicit invocation. |
| **Copilot** | `.github/instructions/car-agent.instructions.md` (`applyTo: "**"` — repo-wide, since it's topic knowledge rather than file-type-scoped) + [`/anatomia-coche`](./.github/prompts/anatomia-coche.prompt.md) prompt file. No agents, so no chat mode. |

## `dotnet-ddd` plugin

A self-contained agent framework for building .NET Web APIs with layered DDD / Clean
Architecture. All conventions live in [`AGENTS.md`](./plugins/dotnet-ddd/AGENTS.md), packaged
inside the plugin (`${CLAUDE_PLUGIN_ROOT}/AGENTS.md`) so it works in any repo the plugin is
installed into — it doesn't depend on an external template repo or on the consumer already
having its own `AGENTS.md`.

| Component | What it does |
|---|---|
| **General agent** | `ddd-architect` — the one entry point users/Claude invoke directly. Holds the layer map and delegates to the `[SubAgent]`s below; doesn't write code itself. |
| **Subagents** | `[SubAgent] Domain Layer`, `[SubAgent] Application Layer`, `[SubAgent] Infrastructure Layer`, `[SubAgent] API Layer`, `[SubAgent] Transversal Layer`, `[SubAgent] Test Author` — one per layer, invoked by `ddd-architect` or a skill, not meant for direct user invocation. Each writes its layer, then runs `dotnet build`/`dotnet test` before finishing. |
| **Skills** | `/dotnet-ddd:new-feature`, `/dotnet-ddd:new-endpoint`, `/dotnet-ddd:add-migration`, `/dotnet-ddd:ddd-review`, `/dotnet-ddd:new-middleware` — workflow entry points that orchestrate the subagents above. |
| **Hooks** | `UserPromptSubmit` injects a short convention reminder when the prompt mentions DDD/layers, UnitOfWork, EF Core migrations, testing, the Result pattern, HTTP resilience, or middlewares/filters. `PreToolUse` runs a generic filesystem/shell safety guard. |
| **Copilot** | `.github/copilot-instructions.md` + per-layer `.github/instructions/*.instructions.md`, scoped with `applyTo` to each `*.Domain.*`/`*.Application.*`/`*.Infrastructure.*`/`*.API`/`*.Transversal.*`/`tests` project. `.github/chatmodes/*.chatmode.md` mirrors `ddd-architect` + the six `[SubAgent]` layer agents (one mode each, selectable from VS Code's mode picker). `.github/prompts/*.prompt.md` mirrors the five skills as `/name` slash commands, each self-contained since prompt files can't delegate mid-run the way skills delegate to subagents. |

Every response that orchestrates one or more `[SubAgent]`s ends with a footer listing which
ones were invoked, and every code change ships with passing xUnit tests — see `AGENTS.md` for
the full process rules.

## Install — Claude Code

From a clone of this repo (local-path marketplace):

```shell
/plugin marketplace add .
/plugin install car-agent@jino-agents
/plugin install dotnet-ddd@jino-agents
```

Or, once pushed to GitHub, by repo:

```shell
/plugin marketplace add jino-labs/AI-Agent-Framework
/plugin install car-agent@jino-agents
/plugin install dotnet-ddd@jino-agents
```

Try `car-agent`: `/car-agent:anatomia-coche turbo vs atmosférico`, or just ask "qué diferencia
hay entre un SUV y una berlina" and the skill engages automatically.

Try `dotnet-ddd`, from a .NET DDD solution: `/dotnet-ddd:new-feature Order`, or ask
`ddd-architect` "add a search-by-name endpoint to Products" and it will plan and delegate to
the right `[SubAgent]`s.

### Develop / test locally without installing

```shell
claude --plugin-dir ./plugins/car-agent
claude plugin validate ./plugins/car-agent

claude --plugin-dir ./plugins/dotnet-ddd
claude plugin validate ./plugins/dotnet-ddd
node ./plugins/dotnet-ddd/hooks/security-guard.test.js
```

## Install — GitHub Copilot

The Copilot files are auto-discovered when this repo (or the files themselves) are present in
the workspace — no install step. Three kinds of file, mirroring Claude Code's
AGENTS.md/agents/skills:

| Copilot mechanism | Claude Code counterpart | Where |
|---|---|---|
| Instructions (`applyTo`-scoped) | `AGENTS.md` / plugin instructions | `.github/copilot-instructions.md`, `.github/instructions/*.instructions.md` |
| Chat modes (mode picker) | Agents | `.github/chatmodes/*.chatmode.md` |
| Prompt files (`/name` in chat) | Skills | `.github/prompts/*.prompt.md` |

Copy `.github/instructions/car-agent.instructions.md` and `.github/prompts/anatomia-coche.prompt.md`
into your own project if you just want that one domain; both are self-contained (the
instructions file applies repo-wide, `applyTo: "**"`). For `dotnet-ddd`, copy
`.github/copilot-instructions.md`'s DDD section, the
`.github/instructions/{domain,application,infrastructure,api,transversal,tests}.instructions.md`
files (each scoped via `applyTo` to the matching layer's project(s)), the
`.github/chatmodes/{ddd-architect,domain-layer,application-layer,infrastructure-layer,api-layer,transversal-layer,test-author}.chatmode.md`
files, and the
`.github/prompts/{new-feature,new-endpoint,add-migration,ddd-review,new-middleware}.prompt.md`
files into your .NET project.

## Conventions

- **Car domain** — [`SKILL.md`](./plugins/car-agent/skills/anatomia-coche/SKILL.md): anatomy/
  mechanics explained outside-in (classification → body → wheels/tyres → lighting → engine →
  transmission/brakes → suspension), always with trade-offs, correct Spanish terminology, and
  no invented precise specs.
- **.NET DDD domain** — [`AGENTS.md`](./plugins/dotnet-ddd/AGENTS.md): layered Clean
  Architecture, Result pattern with self-contained errors, UnitOfWork-only persistence, resilient
  outbound HTTP, `IMiddleware`/attribute filters in the API layer, and mandatory xUnit coverage
  with a build-and-test-before-done discipline.

## License

MIT — see [LICENSE](./LICENSE).
