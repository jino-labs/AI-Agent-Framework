---
description: Review a diff or set of files in a .NET DDD API for layer-boundary and dependency-rule violations, Result/Error misuse, UnitOfWork/resilience/middleware convention drift, and missing tests. Use for "review this for DDD/architecture issues".
---

# DDD architecture review: $ARGUMENTS

Review the current diff (or the files/scope in `$ARGUMENTS`) against
`${CLAUDE_PLUGIN_ROOT}/AGENTS.md`. This is a read-only review — report problems only, one line
each, location + issue + fix. No praise, no style nits that don't change meaning.

## Check for

- **Dependency-rule breaks:** Domain referencing EF Core / ASP.NET Core / DTOs / other layers;
  API code outside `Program.cs` touching Infrastructure or Domain types; a DTO exposing a Domain
  type; a layer depending on a concrete type instead of an interface; a middleware/filter placed in
  Transversal instead of API.
- **Layer leakage:** business logic in controllers; persistence logic in application services;
  invariants outside the domain (an entity's own rules belong in its methods, rules spanning several
  entities in a domain service); public setters that let callers bypass them.
- **Result pattern:** application services throwing for expected failures instead of
  `Result.Fail(Error)`; a broad `catch (Exception)`/`ArgumentException` hiding bugs; a bare string
  used as an error instead of the `Error` record; a controller hand-translating `Result` instead of
  relying on the shared filter; `ErrorType` mapped to the wrong HTTP status; an action missing
  `[ProducesResponseType]`.
- **DTOs & Value Objects:** a DTO not modeled as a `record`/`readonly record struct` (see
  `AGENTS.md` → "DTOs: record types"); a request DTO as a struct; `[property: Required]` on a
  positional record (500 at runtime); a Value Object modeled as a mutable class or mapped via
  `OwnsOne` instead of `ComplexProperty`.
- **Persistence:** `SaveChangesAsync` called inside a repository instead of via `IUnitOfWork`; a
  plain read not using `AsNoTracking()`; an entity loaded untracked and then changed (the change is
  silently lost).
- **Resilience:** outbound `HttpClient` registered without `AddStandardResilienceHandler()`/a
  resilience pipeline; retries left on for `POST` or other unsafe methods on a non-idempotent
  endpoint; resilience config inline in Application/Domain instead of Infrastructure.
- **Security basics:** an endpoint left anonymous by accident; a secret in a committed file; secrets
  or personal data logged.
- **Middlewares/Filters:** a middleware not implementing `IMiddleware`; missing
  `ExceptionHandlingMiddleware` coverage; a filter that duplicates the shared `Result` filter's
  job instead of reusing it.
- **Async:** missing `CancellationToken` parameter or not forwarding it.
- **DI:** new service/repo/middleware/filter not registered in the layer's
  `DependencyInjection.cs`/`ServiceCollectionExtensions`/`Program.cs`.
- **Mapping:** hand-mapping entity → DTO instead of using Mapster in Transversal; mapping DTO →
  entity in a way that skips the entity's factory/methods.
- **Tests:** new behavior with no xUnit coverage in the matching layer test project — this is a
  hard requirement per `AGENTS.md`, not a nice-to-have.

Get the diff with `git diff` if no scope is given. End with a short pass/fail verdict. Add the
invoked-agents footer only if you actually delegated a check to an agent.
