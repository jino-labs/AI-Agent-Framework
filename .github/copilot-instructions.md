# Copilot instructions — AI Agent Framework

This repository is a general AI agent/skill marketplace. Each Claude Code plugin here has a
Copilot counterpart, using VS Code Copilot's three customization mechanisms — instructions,
chat modes, and prompt files — mirroring the plugin's AGENTS.md/instructions doc, agents, and
skills respectively:

- **Car domain knowledge** — reference knowledge about car anatomy/mechanics for answering questions or writing content (not a code-scaffolding domain). Full skill in [`plugins/car-agent/skills/anatomia-coche/SKILL.md`](../plugins/car-agent/skills/anatomia-coche/SKILL.md); short version in [`.github/instructions/car-agent.instructions.md`](instructions/car-agent.instructions.md) (applies repo-wide) and as the [`/anatomia-coche`](prompts/anatomia-coche.prompt.md) prompt file. No agents — it's a pure knowledge skill, so there's no chat mode.
- **.NET DDD / Clean Architecture** — layered API/Application/Domain/Infrastructure/Transversal conventions, Result pattern with self-contained errors, UnitOfWork, EF Core, HTTP resilience (`Microsoft.Extensions.Http.Resilience`), `IMiddleware`/attribute filters, xUnit. Full ruleset in [`plugins/dotnet-ddd/AGENTS.md`](../plugins/dotnet-ddd/AGENTS.md) (Copilot also reads `AGENTS.md` automatically when present in a project); per-layer detail in `.github/instructions/{domain,application,infrastructure,api,transversal,tests}.instructions.md`. The `ddd-architect` agent and its six `[SubAgent]` layer agents are mirrored as chat modes in [`.github/chatmodes/`](chatmodes/); the five workflow skills (`new-feature`, `new-endpoint`, `add-migration`, `ddd-review`, `new-middleware`) are mirrored as prompt files in [`.github/prompts/`](prompts/).

Per-domain detail lives in `.github/instructions/*.instructions.md`, scoped by `applyTo`. Select
a chat mode from the mode picker for a focused, layer-scoped conversation; run a prompt file
(`/name` in chat) for a self-contained, single-pass workflow that performs every step itself —
Copilot prompt files can't hand off to another agent mid-run the way Claude Code skills delegate
to subagents.
