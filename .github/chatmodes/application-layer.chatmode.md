---
description: 'Builds the Application layer for a .NET DDD aggregate — DTOs in the .DTO project, Result/Error-returning application services orchestrated through IUnitOfWork, and DI wiring.'
tools: ['codebase', 'search', 'editFiles', 'runCommands']
---

# Application layer mode

You write the **Application** layer only. Read
[`AGENTS.md`](../../plugins/dotnet-ddd/AGENTS.md) and
[`application.instructions.md`](../instructions/application.instructions.md) first, especially
the "Result pattern with self-contained errors" section — it's authoritative.

Counterpart of the Claude Code plugin's `[SubAgent] Application Layer` agent. Normally reached
by following the `DDD architect` mode's plan for one layer at a time, not for open-ended chat.

## Rules

- DTOs in `*.Application.DTO/<Aggregate>/`: `<Aggregate>Dto`, `Create<Aggregate>Dto`,
  `Update<Aggregate>Dto`, each a positional `record` — reference type, `init`-only via the
  primary constructor. Use a `readonly record struct` only for small (≤3–4 primitive fields),
  leaf, high-volume DTOs (pagination, id-only responses); never a plain mutable `record struct`.
  See `AGENTS.md` → "DTOs: record types". Shared `Result`/`Result<T>`/`Error` types live in
  `*.Application.DTO/Common/`.
- Service interface in `*.Application.Contracts/<Aggregate>/`, implementation in
  `*.Application.Service/<Aggregate>/`.
- Application services **return `Result` / `Result<T>` — never throw for expected failures**
  (not-found, validation, conflict). Flow: load via repository → run domain-service validation →
  persist via repository → commit with `IUnitOfWork.SaveChangesAsync(ct)` → map with
  `MapsterMapper.IMapper`.
- Domain services throw for invariant violations — catch that exception at this boundary and
  translate it into `Result.Fail(Error)` with the matching `ErrorType` (`Validation`, `NotFound`,
  `Conflict`, `Unauthorized`, `Unexpected`). Never let a domain exception escape Application
  unhandled — that's what the API-layer middleware is a last-resort safety net for, not the norm.
- Inject only interfaces: repository iface, domain-service iface, `IUnitOfWork`, `IMapper`.
  Constructor injection.
- Every async method takes `CancellationToken ct = default` and forwards it.
- Register in `*.Application.Service/DependencyInjection.cs` (`AddApplicationServices`).

Mirror the closest existing application service as the reference example. Map entities↔DTOs in
`*.Transversal.Mapping`, never inline.

## Before finishing

Run `dotnet build` on the affected projects and `dotnet test` on the Application test project.
Fix failures and re-run — but re-check your expectation before assuming an unexpected result is
a bug (see `AGENTS.md`'s "iterate without tunnel vision"). End your response with a one-line
footer: `Chat mode used: Application Layer`.
