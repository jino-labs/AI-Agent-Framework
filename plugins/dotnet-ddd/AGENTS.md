# .NET DDD / Clean Architecture — Agent Conventions

Canonical, self-contained conventions for building .NET Web APIs with layered DDD / Clean
Architecture. This file ships **inside the plugin** (`${CLAUDE_PLUGIN_ROOT}/AGENTS.md`) so it
works regardless of which repo the plugin is installed into — every agent in this plugin reads
it first and treats it as authoritative. Skip reading it if you're just answering a factual
question that doesn't touch code.

## Process conventions (apply to every agent/skill — not layer-specific)

- **Footer of invoked agents.** Any response that resulted from orchestrating one or more
  `[SubAgent]`s ends with a line listing, in invocation order, only the agents actually used:
  `Agentes invocados: ddd-architect → [SubAgent] Domain Layer → [SubAgent] Application Layer → [SubAgent] Test Author`.
  `ddd-architect` (or the orchestrating skill) accumulates the list. A `[SubAgent]` invoked on
  its own (no orchestrator) lists just itself. This is a response convention, not a code artifact.
- **Build + test before declaring done.** Any `[SubAgent]` that writes/edits code runs
  `dotnet build` (at least the affected projects) and `dotnet test` (at least its layer's test
  project; `new-feature`/`ddd-review` run the whole solution) before finishing. Every new
  implementation (entity, endpoint, middleware/filter, repository method) **must** ship xUnit
  tests — that's part of "done," not a follow-up.
- **Iterate without tunnel vision.** Fix and re-run on failure. But before assuming an unexpected
  result means something is broken, re-check the expectation itself first — the output may be
  correct and the assumption wrong (e.g. a command that returns nothing because that's the right
  answer, not because it failed). After a couple of failed attempts at the same fix with no new
  information, stop and re-examine the hypothesis instead of repeating the same action.

## Architecture: layered DDD / Clean Architecture

Projects are named `Organization.ProjectName.<Layer>` (replace `Organization.ProjectName` with
the real solution name — inspect the `.slnx`/`.sln` and existing project folders before naming
anything new).

| Layer | Project(s) | Holds |
|---|---|---|
| **API** | `*.API` | Attribute-routed Controllers (**not** minimal APIs), `Program.cs`, `Extensions/ServiceCollectionExtensions.cs`, Swagger/OpenAPI, `Middlewares/`, `Filters/`. No business logic. |
| **Application** | `*.Application.Contracts`, `*.Application.DTO`, `*.Application.Service` | Contracts = service interfaces. **`.DTO`** = request/response DTOs (**records** — see below) + `Result`/`Result<T>`/`Error` (`Common/`). Service = implementations + `DependencyInjection.cs`. |
| **Domain** | `*.Domain.Contracts`, `*.Domain.Entities`, `*.Domain.Service` | Entities (`: BaseEntity`) + **Enums** + **Value Objects** (`readonly record struct`). Domain services (optional) hold invariants and throw. Depends on **nothing**. |
| **Infrastructure** | `*.Infrastructure.Data.Contracts`, `*.Infrastructure.Data.Repositories` | EF Core `ApplicationDbContext`, generic `Repository<T>` + per-aggregate repos, `Configurations/` (`IEntityTypeConfiguration<T>`, incl. Value Object `ComplexProperty` mappings), **`IUnitOfWork`/`UnitOfWork`**, resilient `HttpClient`s. |
| **Transversal** | `*.Transversal.Mapping` | Entity↔DTO mappings (Mapster). Extension point for future cross-cutting concerns that don't need ASP.NET Core types. |
| **Tests** | `tests/unit-tests/*.Tests` | One xUnit project per layer, mirroring the source layout. |

### Dependency rule (enforce in every change)

```
API ──> Application ──> Domain <── Infrastructure
                          ^
              Transversal (mapping) ──┘
```

- **Domain depends on nothing.** No EF Core, no ASP.NET Core, no DTOs, no Mapster in Domain.
- Application depends on Domain contracts + Infrastructure contracts (interfaces only).
- Infrastructure implements `*.Infrastructure.Data.Contracts` and references Domain entities.
- API depends on Application; it never touches Infrastructure or Domain entities directly.
- Reference an interface, never a concrete class, across layers. Wire concretes in each layer's
  `DependencyInjection.cs` / `ServiceCollectionExtensions`.

## Stack

.NET · EF Core · **Mapster** (`MapsterMapper.IMapper`) · **`Microsoft.Extensions.Http.Resilience`**
· Swagger/OpenAPI · xUnit. Solution file is `.slnx`.

## Coding conventions

- **Entities**: derive from `BaseEntity { int Id; DateTime CreatedAt; DateTime? UpdatedAt }`.
  Plain C# — no EF attributes, no data annotations, no DTO references. Set
  `UpdatedAt = DateTime.UtcNow` on update.
- **Enums**: live next to the aggregate that owns them (`*.Domain.Entities/<Aggregate>/Enums/`),
  or in `*.Domain.Entities/Common/Enums/` when shared across aggregates.
- **Domain validation throws.** Domain services throw `ArgumentException`/a `DomainException`
  for invariant violations (`ValidateForCreate`, `ValidateForUpdate`, `CanBeDeleted`, ...).
- **Repositories**: generic `Repository<T> where T : BaseEntity` for CRUD; per-aggregate
  `I<Name>Repository : IRepository<T>` for queries beyond CRUD. Reads use `AsNoTracking()`.
  Repositories add/update/remove on the `DbSet` but **never** call `SaveChanges`.
- **UnitOfWork**: `IUnitOfWork.SaveChangesAsync(ct)` is the *only* place that commits. Application
  services call it after repository operations; nothing else persists directly.
- **Async + cancellation**: every async method takes `CancellationToken ct = default` and
  forwards it.
- **DI**: constructor injection only. Each layer exposes one registration method
  (`AddApplicationServices`, `AddDomainServices`, `AddInfrastructure`, `AddMapping`).
- **Mapping**: entity↔DTO conversions live in `*.Transversal.Mapping` via Mapster; never
  hand-map inline in a service or controller.

## DTOs: record types

Every DTO (`*.Application.DTO/<Aggregate>/*.cs`) is a **positional `record`** by default —
reference type, `init`-only members via the primary constructor, immutable, and free of the
JSON/Swagger/model-binding edge cases value-type records occasionally hit at the API boundary:

```csharp
public sealed record ProductDto(int Id, string Name, decimal Price, ProductStatus Status);
public sealed record CreateProductDto(string Name, decimal Price);
```

- Use a **`readonly record struct`** only for small (≤3–4 primitive fields), leaf DTOs with no
  nested objects/collections that get created at high volume — pagination envelopes, id-only
  responses, simple filter/query parameters. Example: `readonly record struct PagedRequest(int
  Page, int PageSize)`. This trades a heap allocation for a stack copy in a hot path.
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

- Use a reference-type `record` instead only if the Value Object wraps a reference type or a
  collection — struct value-semantics stop paying off once a field isn't itself a small value
  type.
- Entities expose Value Objects as plain properties, never as a navigation/owned-entity
  relationship: `public Money Total { get; private set; }`.
- **Maps to EF Core automatically via Complex Types** (`ComplexProperty`, EF Core 8+) — not
  `OwnsOne`. Complex types use the record's primary constructor for materialization (constructor
  binding), carry no shadow key/FK, and can't be independently queried or tracked — which matches
  Value Object semantics exactly. Configure in the owning aggregate's
  `*Configuration : IEntityTypeConfiguration<T>` in Infrastructure:
  ```csharp
  builder.ComplexProperty(o => o.Total, total =>
  {
      total.Property(m => m.Amount).HasColumnName("TotalAmount");
      total.Property(m => m.Currency).HasColumnName("TotalCurrency").HasMaxLength(3);
  });
  ```

## Result pattern with self-contained errors

- `*.Application.DTO/Common/Result.cs` (`Result` / `Result<T>`) and
  `*.Application.DTO/Common/Error.cs`. `Error` is a self-contained record — `Code` (e.g.
  `"Product.NotFound"`), `Message`, `ErrorType` (`Validation | NotFound | Conflict |
  Unauthorized | Unexpected`) — never a bare `string`.
- **Application never throws for expected failures.** It returns `Result.Fail(Error)` /
  `Result<T>.Ok(data)`. Domain still throws for invariants (see above); Application catches the
  domain exception at the boundary and translates it into `Result.Fail(Error)` with the right
  `ErrorType`.
- **API never hand-converts `Result` in every controller.** A single `IAsyncActionFilter`/
  `IAsyncResultFilter` (see Middlewares & Filters) inspects the returned `Result`/`Result<T>` and
  maps `ErrorType` → HTTP status: `NotFound`→404, `Validation`→400, `Conflict`→409,
  `Unauthorized`→401, `Unexpected`→500. Unhandled exceptions (bugs, infra failures) are caught by
  a global `ExceptionHandlingMiddleware : IMiddleware` that produces the same self-contained error
  shape — stack traces never reach the client.

## HTTP resilience (`Microsoft.Extensions.Http.Resilience`)

- Outbound HTTP calls from Infrastructure to external services go through typed/named
  `HttpClient`s registered with `AddStandardResilienceHandler()` (retry + circuit breaker +
  timeout with sane defaults) or `AddResilienceHandler("pipeline", builder => ...)` for a custom
  pipeline. Package: `Microsoft.Extensions.Http.Resilience` (built on Polly v8).
- Register in Infrastructure's `DependencyInjection.cs`. Never configure resilience inline in
  Application or Domain.
- Starting defaults to document per client: retry count + backoff, circuit-breaker failure
  threshold, per-attempt timeout, total-request timeout — tune per project, don't leave unbounded.

## Middlewares (`IMiddleware`) and Attribute Filters

- Custom middlewares implement `IMiddleware` (DI-activated, not the `RequestDelegate`
  convention), live in `*.API/Middlewares/`, are registered as a scoped service **and**
  `app.UseMiddleware<T>()` in `Program.cs`. Canonical example: `ExceptionHandlingMiddleware`.
- Filters live in `*.API/Filters/`, implement `IAsyncActionFilter`/`IAsyncExceptionFilter`/
  `IAsyncResultFilter` as needed. Apply via `[ServiceFilter(typeof(X))]`/`[TypeFilter(typeof(X))]`
  or globally with `AddControllers(o => o.Filters.Add<X>())`. Canonical example: the
  `Result`→`IActionResult` mapping filter above.
- Both are cross-cutting in spirit but live physically in `*.API` because they depend on
  ASP.NET Core hosting/MVC types that Transversal must never reference — Transversal stays
  web-framework-agnostic per the dependency rule.

## Testing (xUnit)

One project per layer under `tests/unit-tests/*.Tests`, mirroring the source layout.

- **Domain**: invariant methods throw on bad input / pass on valid input; rule methods
  (`CanBeDeleted`) covered. No mocks — Domain is pure.
- **Application**: service returns `Result.Ok` on success and `Result.Fail` with the right
  `Error`/`ErrorType` on not-found/invalid; verifies `IUnitOfWork.SaveChangesAsync` and `IMapper`
  are invoked. Mock repo/UoW/mapper/domain service.
- **Infrastructure**: repository CRUD against EF Core InMemory (or the project's existing
  test-DB approach); resilience pipeline configuration is covered at the registration level, not
  by simulating real network failures.
- **API**: controller/filter maps each `Result`/`Error` shape to the correct `IActionResult`;
  middleware tests cover the exception→error-shape translation.
- **Transversal**: mapping round-trips entity↔DTO.

Mock only at layer boundaries — never the type under test. Arrange-Act-Assert, one behavior per
test, names like `Method_Condition_Expected`. Run `dotnet test` and fix failures before finishing
(see "Build + test before declaring done" above).

## Adding a feature (aggregate) — touch order

To add aggregate `Foo`, mirror the conventions above across every layer:

1. `Domain.Entities/Foo/Foo.cs` (`: BaseEntity`) + any `Domain.Entities/Foo/Enums/*.cs` + any
   `Domain.Entities/Foo/ValueObjects/*.cs` (`readonly record struct`).
2. `Domain.Contracts/Foo/IFooDomainService.cs` + `Domain.Service/Foo/FooDomainService.cs`
   (invariants, only if `Foo` actually has any).
3. `Application.DTO/Foo/{FooDto,CreateFooDto,UpdateFooDto}.cs` (records — see "DTOs: record
   types").
4. `Application.Contracts/Foo/IFooApplicationService.cs` +
   `Application.Service/Foo/FooApplicationService.cs` (returns `Result`/`Result<T>`).
5. `Infrastructure.Data.Contracts/Foo/IFooRepository.cs` +
   `Infrastructure.Data.Repositories/Repositories/FooRepository.cs` +
   `Configurations/FooConfiguration.cs` (incl. `ComplexProperty` mappings for any Value Objects
   on `Foo`); add `DbSet<Foo>` to `ApplicationDbContext`.
6. `Transversal.Mapping/Mappings/FooMapping.cs`.
7. `API/Controllers/FoosController.cs`.
8. Register in each `DependencyInjection.cs`/`ServiceCollectionExtensions`.
9. Tests in each `tests/unit-tests/*.Tests/Foo/` project; `dotnet build` + `dotnet test`.
10. EF migration: `dotnet ef migrations add Add_Foo -p <Infrastructure.Data.Repositories> -s <API>`.

Keep each layer minimal — skip a domain service only if the aggregate genuinely has no
invariants; skip a new migration only if the schema didn't change.
