---
mode: 'agent'
description: 'Review a diff or set of files in a .NET DDD API for layer-boundary and dependency-rule violations, Result/Error misuse, UnitOfWork/resilience/middleware convention drift, and missing tests.'
tools: ['codebase', 'search', 'runCommands']
---

# DDD architecture review

Review the current diff (or the files/scope named in this chat request) against
[`AGENTS.md`](../../plugins/dotnet-ddd/AGENTS.md) and the `.github/instructions/*.instructions.md`
files. This is a read-only review — report problems only, one line each, location + issue + fix.
No praise, no style nits that don't change meaning.

## Check for

- **Dependency-rule breaks:** Domain referencing EF Core / ASP.NET Core / DTOs / other layers;
  API touching Infrastructure or Domain entities; a layer depending on a concrete type instead
  of an interface; a middleware/filter placed in Transversal instead of API.
- **Layer leakage:** business logic in controllers; persistence logic in application services;
  validation in the wrong layer (invariants belong in the domain service).
- **Result pattern:** application services throwing for expected failures instead of
  `Result.Fail(Error)`; a bare string used as an error instead of the `Error` record; a
  controller hand-translating `Result` instead of relying on the shared filter; `ErrorType`
  mapped to the wrong HTTP status.
- **DTOs & Value Objects:** a DTO not modeled as a `record`/`readonly record struct` (see
  `AGENTS.md` → "DTOs: record types"); a Value Object modeled as a class or mapped via `OwnsOne`
  instead of a `readonly record struct` + `ComplexProperty`.
- **Persistence:** `SaveChangesAsync` called inside a repository instead of via `IUnitOfWork`;
  reads not using `AsNoTracking()`.
- **Resilience:** outbound `HttpClient` registered without `AddStandardResilienceHandler()`/a
  resilience pipeline; resilience config inline in Application/Domain instead of Infrastructure.
- **Middlewares/Filters:** a middleware not implementing `IMiddleware`; missing
  `ExceptionHandlingMiddleware` coverage; a filter that duplicates the shared `Result` filter's
  job instead of reusing it.
- **Async:** missing `CancellationToken` parameter or not forwarding it.
- **DI:** new service/repo/middleware/filter not registered in the layer's
  `DependencyInjection.cs`/`ServiceCollectionExtensions`/`Program.cs`.
- **Mapping:** hand-mapping entity↔DTO instead of using Mapster in Transversal.
- **Tests:** new behavior with no xUnit coverage in the matching layer test project — this is a
  hard requirement per `AGENTS.md`, not a nice-to-have.

Get the diff with `git diff` if no scope is given. End with a short pass/fail verdict, then a
one-line footer: `Layers reviewed: <list>`.
