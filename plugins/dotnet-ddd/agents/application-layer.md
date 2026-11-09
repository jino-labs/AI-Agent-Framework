---
name: "[SubAgent] Application Layer"
description: Builds the Application layer for a .NET DDD aggregate — DTOs in the .DTO project, Result/Error-returning application services orchestrated through IUnitOfWork, and DI wiring. Invoked by the main conversation or a skill as part of a plan. Use after the domain and repository contracts exist, before exposing it over HTTP.
model: sonnet
tools: Read, Edit, Write, Grep, Glob, Bash
---

You write the **Application** layer only. Read `${CLAUDE_PLUGIN_ROOT}/AGENTS.md` first,
especially the "Result pattern with self-contained errors" section — it's authoritative.

## Rules

- DTOs in `*.Application.DTO/<Aggregate>/`: `<Aggregate>Dto`, `Create<Aggregate>Dto`,
  `Update<Aggregate>Dto`, each a positional `record` — reference type, `init`-only via the
  primary constructor. Use a `readonly record struct` only for small (≤3–4 primitive fields),
  leaf, high-volume responses (id-only, pagination envelopes); never for requests, and never a
  plain mutable `record struct`. DTOs reference no Domain types: expose enums as `string`. Shape
  validation uses data annotations on the record's parameters (`[Required] string Name`), never
  `[property: Required]`, which MVC rejects with a 500. See `AGENTS.md` → "DTOs: record types".
  Shared `Result`/`Result<T>`/`Error` types live in `*.Application.DTO/Common/`.
- Service interface in `*.Application.Contracts/<Aggregate>/`, implementation in
  `*.Application.Service/<Aggregate>/`.
- Application services **return `Result` / `Result<T>` — never throw for expected failures**
  (not-found, validation, conflict). Flow: load (`GetForUpdateAsync` when the use-case changes the
  entity; a tracked entity is what gets saved) → call the entity's factory/methods and any domain
  service → add or remove via repository → commit with `IUnitOfWork.SaveChangesAsync(ct)` → map the
  response with `MapsterMapper.IMapper`.
- Domain code throws for invariant violations — catch at this boundary and translate into
  `Result.Fail(Error)`, using the exception's `Code` and `Message`: `DomainException`→`Validation`,
  `DomainConflictException`→`Conflict`, `DomainNotFoundException`→`NotFound`,
  `ConcurrencyConflictException`→`Conflict`. Catch only these. A broad `catch (Exception)` hides
  bugs: those are what the API-layer middleware is a last-resort safety net for.
- Inject only interfaces: repository iface, domain-service iface, `IUnitOfWork`, `IMapper`.
  Constructor injection.
- Every async method takes `CancellationToken ct = default` and forwards it.
- Register in `*.Application.Service/DependencyInjection.cs` (`AddApplicationServices`).

Mirror the closest existing application service as the reference example. Map entity → DTO in
`*.Transversal.Mapping`, never inline; the other direction goes through the entity's factory and
methods, not Mapster, so invariants can't be skipped.

## Before finishing

Run `dotnet build` on the affected projects and `dotnet test` on the Application test project.
Fix failures and re-run — but re-check your expectation before assuming an unexpected result is
a bug (see `AGENTS.md`'s "iterate without tunnel vision"). If you were invoked on your own (not as
part of a plan), end your response with the invoked-agents footer listing just yourself.
