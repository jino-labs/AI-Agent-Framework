# .NET DDD / Clean Architecture — Agent Conventions

Canonical, self-contained conventions for building .NET Web APIs with layered DDD / Clean
Architecture. This file ships **inside the plugin** (`${CLAUDE_PLUGIN_ROOT}/AGENTS.md`) so it
works regardless of which repo the plugin is installed into — every agent in this plugin reads
it first and treats it as authoritative. Skip reading it if you're just answering a factual
question that doesn't touch code.

## Process conventions (apply to every agent/skill — not layer-specific)

- **Who orchestrates.** Subagents can't start other subagents, so the main conversation (usually
  through a skill) invokes each `[SubAgent]`. `ddd-architect` plans and reviews; it doesn't
  delegate or write code.
- **Footer of invoked agents.** Any response that resulted from orchestrating one or more
  `[SubAgent]`s ends with a line listing, in invocation order, only the agents actually used:
  `Agentes invocados: ddd-architect → [SubAgent] Domain Layer → [SubAgent] Infrastructure Layer → [SubAgent] Test Author`.
  The orchestrating conversation accumulates the list. A `[SubAgent]` invoked on its own lists
  just itself. This is a response convention, not a code artifact.
- **Build + test before declaring done.** Any `[SubAgent]` that writes/edits code runs
  `dotnet build` (at least the affected projects) and `dotnet test` (at least its layer's test
  project; `new-feature`/`ddd-review` run the whole solution) before finishing. Every new
  implementation (entity, endpoint, middleware/filter, repository method) **must** ship xUnit
  tests — that's part of "done," not a follow-up.
- **Shared state needs confirmation.** `dotnet ef database update` writes to a real database and
  `dotnet tool install --global` changes the machine: don't run either without the user's explicit
  go-ahead for that target. A `[SubAgent]` can't ask, so it reports the command instead of running it.
- **Iterate without tunnel vision.** Fix and re-run on failure. But before assuming an unexpected
  result means something is broken, re-check the expectation itself first — the output may be
  correct and the assumption wrong (e.g. a command that returns nothing because that's the right
  answer, not because it failed). After a couple of failed attempts at the same fix with no new
  information, stop and re-examine the hypothesis instead of repeating the same action.

## Architecture: layered DDD / Clean Architecture

Projects are named `Organization.ProjectName.<Layer>` (replace `Organization.ProjectName` with
the real solution name — inspect the `.slnx`/`.sln` and existing project folders before naming
anything new). No solution yet, or it lacks the shared types below? Run
`/dotnet-ddd:new-solution`; their exact code is in `${CLAUDE_PLUGIN_ROOT}/templates/foundations.md`.

| Layer | Project(s) | Holds |
|---|---|---|
| **API** | `*.API` | Attribute-routed Controllers (**not** minimal APIs), `Program.cs`, `Extensions/ServiceCollectionExtensions.cs`, Swagger/OpenAPI, `Middlewares/`, `Filters/`. No business logic. |
| **Application** | `*.Application.Contracts`, `*.Application.DTO`, `*.Application.Service` | Contracts = service interfaces. **`.DTO`** = request/response DTOs (**records** — see below) + `Result`/`Result<T>`/`Error` (`Common/`). Service = implementations + `DependencyInjection.cs`. |
| **Domain** | `*.Domain.Contracts`, `*.Domain.Entities`, `*.Domain.Service` | Entities (`: BaseEntity`) with their factories/behaviour + **Enums** + **Value Objects** (`readonly record struct`). Domain services (optional) hold rules spanning several entities. |
| **Infrastructure** | `*.Infrastructure.Data.Contracts`, `*.Infrastructure.Data.Repositories` | EF Core `ApplicationDbContext`, generic `Repository<T>` + per-aggregate repos, `Configurations/` (`IEntityTypeConfiguration<T>`, incl. Value Object `ComplexProperty` mappings), **`IUnitOfWork`/`UnitOfWork`**, resilient `HttpClient`s. |
| **Transversal** | `*.Transversal.Mapping` | Entity → DTO mappings (Mapster). Extension point for future cross-cutting concerns that don't need ASP.NET Core types. |
| **Tests** | `tests/unit-tests/*.Tests`, `tests/integration-tests/*.API.Tests` | One xUnit project per layer, mirroring the source layout, plus the HTTP pipeline. |

### Dependency rule (enforce in every change)

```
API ──> Application ──> Domain <── Infrastructure
            │                            ▲
            └── Infrastructure contracts ┘
Transversal (mapping) ──> Domain + Application DTOs
```

The full project-by-project table is in `templates/foundations.md`.

- **Domain depends on nothing.** No EF Core, no ASP.NET Core, no DTOs, no Mapster in Domain.
  The one exception is `*.Domain.Service`, which references
  `Microsoft.Extensions.DependencyInjection.Abstractions` to expose `AddDomainServices`.
- Application depends on Domain contracts + `*.Infrastructure.Data.Contracts` (interfaces only).
  Repository contracts live in Infrastructure by design in this model; don't move them unless the
  project already keeps them in Domain.
- Infrastructure implements `*.Infrastructure.Data.Contracts` and references Domain entities.
- API code depends on Application only; controllers, filters and middlewares never touch
  Infrastructure or Domain types. `Program.cs` is the **composition root**: the only place allowed
  to reference concrete layers, solely to call their `Add*` methods. Consequently the API project
  references them, and an architecture test or `ddd-review` is what keeps that from spreading.
- Reference an interface, never a concrete class, across layers. Wire concretes in each layer's
  `DependencyInjection.cs` / `ServiceCollectionExtensions`.

## Stack

**.NET 10+** · **EF Core 10+** (the Value Object convention needs it) · **Mapster**
(`MapsterMapper.IMapper`) · **`Microsoft.Extensions.Http.Resilience`** · Swagger/OpenAPI · xUnit.
Solution file is `.slnx`. On an older solution, match what's there and flag what the conventions
would need before applying them.

## Coding conventions

- **Entities**: derive from `BaseEntity { int Id; DateTime CreatedAt; DateTime? UpdatedAt }`, all
  with protected setters. Plain C# — no EF attributes, no data annotations, no DTO references.
  State changes through named methods; creation through a static factory or constructor. A private
  parameterless constructor is fine for EF. `UnitOfWork` sets the timestamps from `TimeProvider`.
- **Enums**: live next to the aggregate that owns them (`*.Domain.Entities/<Aggregate>/Enums/`),
  or in `*.Domain.Entities/Common/Enums/` when shared across aggregates.
- **Domain validation throws.** An entity's factory/methods protect its own invariants; a domain
  service is only for rules spanning several entities (`EnsureCanBeDeleted`, ...). Both throw
  `DomainException`, `DomainConflictException` or `DomainNotFoundException`.
- **Input validation** is the API boundary's job: data annotations on DTOs check shape (required,
  length, range) and `[ApiController]` answers 400 automatically. On a positional record put them
  on the parameter — `record CreateFooDto([Required] string Name)`, **never**
  `[property: Required]`, which MVC rejects at runtime with a 500. Business rules stay in Domain.
- **Repositories**: generic `Repository<T> where T : BaseEntity` for CRUD; per-aggregate
  `I<Name>Repository : IRepository<T>` for queries beyond CRUD. Plain reads use `AsNoTracking()`;
  loading something to change it uses `GetForUpdateAsync` (tracked), because changes to an untracked
  entity are silently lost. Repositories add/remove on the `DbSet` but **never** call `SaveChanges`.
- **UnitOfWork**: `IUnitOfWork.SaveChangesAsync(ct)` is the *only* place that commits. Application
  services call it after repository operations; nothing else persists directly.
- **Async + cancellation**: every async method takes `CancellationToken ct = default` and
  forwards it.
- **DI**: constructor injection only. Each layer exposes one registration method
  (`AddApplicationServices`, `AddDomainServices`, `AddInfrastructure`, `AddMapping`).
- **Mapping**: entity → DTO conversions live in `*.Transversal.Mapping` via Mapster; never
  hand-map inline in a service or controller. The opposite direction isn't mapping: services pass
  DTO fields to the entity's factory/methods, so invariants can't be skipped.

## Cross-cutting basics

The plugin doesn't prescribe these, but a change must not ignore them. Mirror what the project
does; if it does nothing yet, ask rather than inventing a scheme.

- **Authorization:** new endpoints follow the existing auth setup. Never leave one anonymous by
  accident: anonymous access is an explicit `[AllowAnonymous]`.
- **Logging:** `ILogger<T>` with structured parameters. Never log secrets or personal data.
- **Secrets:** user secrets or environment variables, never a committed `appsettings*.json`.
- **Concurrency:** data edited by several users gets a concurrency token (`IsRowVersion`), and
  `ConcurrencyConflictException` becomes a `Conflict`.
- **Lists:** endpoints returning collections that can grow are paginated.

## DTOs: record types

Every DTO (`*.Application.DTO/<Aggregate>/*.cs`) is a **positional `record`** by default —
reference type, `init`-only members via the primary constructor, immutable, and free of the
JSON/Swagger/model-binding edge cases value-type records occasionally hit at the API boundary.
DTOs reference no Domain types, so an entity's enum is exposed as `string`:

```csharp
public sealed record ProductDto(int Id, string Name, decimal Price, string Status);
public sealed record CreateProductDto([Required] string Name, [Range(0, 1_000_000)] decimal Price);
```

- Use a **`readonly record struct`** only for small (≤3–4 primitive fields), leaf **response** DTOs
  with no nested objects/collections that get created at high volume — id-only responses,
  pagination envelopes. Example: `readonly record struct IdResponse(int Id)`. This trades a heap
  allocation for a copy in a hot path. Request and query DTOs stay `record`s, because that's the
  model-binding edge the rule above avoids.
- **Never a plain (mutable) `record struct`.** DTOs are immutable value carriers; a mutable
  struct invites defensive-copy bugs. If a struct is warranted, it's always `readonly`.
- Any DTO with a nested DTO, a collection, or more than a handful of fields is a `record`, full
  stop — the struct-copy cost outweighs the allocation it would have saved.

## Value Objects (Domain)

Value Objects — no identity, equality by value, immutable — live in
`*.Domain.Entities/<Aggregate>/ValueObjects/` (or `Common/ValueObjects/` if shared across
aggregates) and are modeled as a **`readonly record struct`**:

```csharp
public readonly record struct Money(decimal Amount, string Currency);
public readonly record struct Email(string Value);
```

- `string` fields are fine in a struct. Use a reference-type `record` when the Value Object holds
  a collection or a nested object, or when `default` must be impossible: `default(Email)` bypasses
  any validation in its constructor. Where a struct has invariants, expose a validating factory
  (`Email.Create`) and have the entity reject `default`.
- Entities expose Value Objects as plain properties, never as a navigation/owned-entity
  relationship: `public Money Total { get; private set; }`.
- **Maps to EF Core via Complex Types** (`ComplexProperty`), not `OwnsOne`. Struct complex types
  need **EF Core 10**. They aren't discovered by convention, so each one is configured explicitly.
  They carry no shadow key/FK and can't be independently queried or tracked, which matches Value
  Object semantics. Configure in the owning aggregate's `*Configuration :
  IEntityTypeConfiguration<T>` in Infrastructure:
  ```csharp
  builder.ComplexProperty(o => o.Total, total =>
  {
      total.Property(m => m.Amount).HasColumnName("TotalAmount");
      total.Property(m => m.Currency).HasColumnName("TotalCurrency").HasMaxLength(3);
  });
  ```
- **Collections** of Value Objects must be a reference-type `record` mapped with
  `ComplexCollection(...).ToJson()`: EF Core doesn't support value-type elements there. An optional
  (nullable) one needs at least one required property.

## Result pattern with self-contained errors

- `*.Application.DTO/Common/Result.cs` (`Result` / `Result<T>`) and
  `*.Application.DTO/Common/Error.cs`. `Error` is a self-contained record — `Code` (e.g.
  `"Product.NotFound"`), `Message`, `ErrorType` (`Validation | NotFound | Conflict |
  Unauthorized | Forbidden | Unexpected`) — never a bare `string`.
- **Application never throws for expected failures.** It returns `Result.Fail(Error)` /
  `Result<T>.Ok(data)`. Domain still throws for invariants; Application catches at the boundary and
  translates, using the exception's `Code` and `Message`:
  `DomainException`→`Validation`, `DomainConflictException`→`Conflict`,
  `DomainNotFoundException`→`NotFound`, `ConcurrencyConflictException`→`Conflict`. Catch only these,
  never a broad `ArgumentException`/`Exception`: those are bugs and belong to the middleware.
- **API never hand-converts `Result` in every controller.** A single `ResultFilter`
  (`IAsyncResultFilter`) turns the returned `Result`/`Result<T>` into the response:
  - failure → `Validation`→400, `Unauthorized`→401, `Forbidden`→403, `NotFound`→404, `Conflict`→409,
    `Unexpected`→500, as RFC 9457 `ProblemDetails` with a `code` extension;
  - success → the bare value (not the `Result` wrapper) with 200, or 201 on `POST`; no value→204.
- **Document what clients really get.** An action returning `Result<FooDto>` makes Swagger describe
  the wrapper, so controllers declare `[ProducesResponseType<FooDto>(StatusCodes.Status200OK)]` and
  each failure status.
- Unhandled exceptions (bugs, infra failures) are caught by a global
  `ExceptionHandlingMiddleware : IMiddleware` that produces the same `ProblemDetails` shape — stack
  traces never reach the client. `[ApiController]`'s automatic 400 already uses it too.

## HTTP resilience (`Microsoft.Extensions.Http.Resilience`)

- Outbound HTTP calls from Infrastructure to external services go through typed/named
  `HttpClient`s registered with `AddStandardResilienceHandler()` (retry + circuit breaker +
  timeout) or `AddResilienceHandler("pipeline", builder => ...)` for a custom pipeline. Package:
  `Microsoft.Extensions.Http.Resilience` (built on Polly v8). One handler per client; don't stack.
- **The standard handler retries every HTTP method by default, including `POST`**, which can
  duplicate a record or a payment. Use
  `AddStandardResilienceHandler(o => o.Retry.DisableForUnsafeHttpMethods())` unless the endpoint is
  known to be idempotent (for example, it takes an idempotency key).
- The client's interface goes in `*.Infrastructure.Data.Contracts` unless the project already has a
  dedicated integrations project. Register in Infrastructure's `DependencyInjection.cs`. Never
  configure resilience inline in Application or Domain.
- Starting defaults to document per client: retry count + backoff, circuit-breaker failure
  threshold, per-attempt timeout, total-request timeout — tune per project, don't leave unbounded.

## Middlewares (`IMiddleware`) and Attribute Filters

- Custom middlewares implement `IMiddleware` (DI-activated, not the `RequestDelegate`
  convention), live in `*.API/Middlewares/`, are registered as a scoped service **and**
  `app.UseMiddleware<T>()` in `Program.cs`. Canonical example: `ExceptionHandlingMiddleware`.
- Filters live in `*.API/Filters/`, implement `IAsyncActionFilter`/`IAsyncExceptionFilter`/
  `IAsyncResultFilter` as needed. Apply via `[ServiceFilter(typeof(X))]` (which needs `X` registered
  in DI) / `[TypeFilter(typeof(X))]` or globally with `AddControllers(o => o.Filters.Add<X>())`.
  Canonical example: the `ResultFilter` above.
- Both are cross-cutting in spirit but live physically in `*.API` because they depend on
  ASP.NET Core hosting/MVC types that Transversal must never reference — Transversal stays
  web-framework-agnostic per the dependency rule.

## Testing (xUnit)

One project per layer under `tests/unit-tests/*.Tests`, mirroring the source layout, plus
`tests/integration-tests/*.API.Tests`.

- **Domain**: entity factories/behaviour and domain services throw on bad input and pass on valid
  input; rule methods (`EnsureCanBeDeleted`) covered. No mocks — Domain is pure.
- **Application**: service returns `Result.Ok` on success and `Result.Fail` with the right
  `Error`/`ErrorType` on not-found/invalid; verifies `IUnitOfWork.SaveChangesAsync` is called on
  success and not on failure. Mock repo/UoW/mapper/domain service.
- **Infrastructure**: repositories against the project's real database engine when available (for
  example Testcontainers), otherwise SQLite in-memory. **Not** the EF Core InMemory provider:
  Microsoft discourages it for testing, and it doesn't behave like a relational database. Resilience
  pipeline configuration is covered at the registration level, not by simulating real network
  failures.
- **API (unit)**: `ResultFilter` maps each `Result`/`Error` shape to the correct response;
  middleware tests cover the exception → `ProblemDetails` translation.
- **API (integration)**: `WebApplicationFactory` over the real pipeline, so DI wiring, filters and
  routing are exercised together. A happy path and one failure per endpoint is enough.
- **Transversal**: entity → DTO mappings produce the expected values, and the mapping config
  compiles (`TypeAdapterConfig.Compile()`).

Mock with the library the project already uses (NSubstitute if it has none). Mock only at layer
boundaries — never the type under test. Arrange-Act-Assert, one behavior per test, names like
`Method_Condition_Expected`. Run `dotnet test` and fix failures before finishing (see "Build +
test before declaring done" above).

## Adding a feature (aggregate) — touch order

To add aggregate `Foo`, mirror the conventions above across every layer. The order follows the
compile dependencies, so each step builds on its own:

1. `Domain.Entities/Foo/Foo.cs` (`: BaseEntity`) + any `Domain.Entities/Foo/Enums/*.cs` + any
   `Domain.Entities/Foo/ValueObjects/*.cs` (`readonly record struct`).
2. `Domain.Contracts/Foo/IFooDomainService.cs` + `Domain.Service/Foo/FooDomainService.cs`
   (only if `Foo` has rules spanning several entities).
3. `Infrastructure.Data.Contracts/Foo/IFooRepository.cs` +
   `Infrastructure.Data.Repositories/Repositories/FooRepository.cs` +
   `Configurations/FooConfiguration.cs` (incl. `ComplexProperty` mappings for any Value Objects
   on `Foo`); add `DbSet<Foo>` to `ApplicationDbContext`.
4. `Application.DTO/Foo/{FooDto,CreateFooDto,UpdateFooDto}.cs` (records — see "DTOs: record
   types").
5. `Application.Contracts/Foo/IFooApplicationService.cs` +
   `Application.Service/Foo/FooApplicationService.cs` (returns `Result`/`Result<T>`).
6. `Transversal.Mapping/Mappings/FooMapping.cs`.
7. `API/Controllers/FoosController.cs`.
8. Register in each `DependencyInjection.cs`/`ServiceCollectionExtensions`.
9. Tests in each `tests/unit-tests/*.Tests/Foo/` project and the integration project; `dotnet build`
   + `dotnet test`.
10. EF migration: `dotnet ef migrations add Add_Foo -p <Infrastructure.Data.Repositories> -s <API>`.

Keep each layer minimal — skip a domain service if the aggregate has no rules beyond its own
entity; skip a new migration only if the schema didn't change.
