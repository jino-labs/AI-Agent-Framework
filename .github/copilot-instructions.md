# Copilot instructions — AI Agent Framework

This repository is a general AI agent/skill marketplace. It currently covers two domains:

- **Car domain knowledge** — reference knowledge about car anatomy/mechanics for answering questions or writing content (not a code-scaffolding domain). Full skill in [`plugins/car-agent/skills/anatomia-coche/SKILL.md`](../plugins/car-agent/skills/anatomia-coche/SKILL.md); short version in [`.github/instructions/car-agent.instructions.md`](instructions/car-agent.instructions.md) (applies repo-wide).
- **.NET DDD / Clean Architecture** — layered API/Application/Domain/Infrastructure/Transversal conventions, Result pattern with self-contained errors, UnitOfWork, EF Core, HTTP resilience (`Microsoft.Extensions.Http.Resilience`), `IMiddleware`/attribute filters, xUnit. Full ruleset in [`plugins/dotnet-ddd/AGENTS.md`](../plugins/dotnet-ddd/AGENTS.md) (Copilot also reads `AGENTS.md` automatically when present in a project); per-layer detail in `.github/instructions/{domain,application,infrastructure,api,transversal,tests}.instructions.md`.

Per-domain detail lives in `.github/instructions/*.instructions.md`, scoped by `applyTo`.
