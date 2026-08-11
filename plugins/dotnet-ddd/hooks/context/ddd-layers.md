# DDD layering reminder (auto-injected)

This codebase is a layered DDD / Clean Architecture .NET Web API. Respect the dependency rule:

```
API ──> Application ──> Domain <── Infrastructure
                          ^
              Transversal (mapping) ──┘
```

- **Domain** (`*.Domain.Entities`, `*.Domain.Contracts`, `*.Domain.Service`): entities derive
  from `BaseEntity`; enums live alongside the aggregate; domain services hold invariants and
  **throw** on violation. Depends on nothing.
- **Application** (`*.Application.Contracts`, `*.Application.DTO`, `*.Application.Service`):
  orchestrates use-cases; services return `Result`/`Result<T>` with a self-contained `Error`;
  commit via `IUnitOfWork`; map via Mapster `IMapper`.
- **Infrastructure** (`*.Infrastructure.Data.Contracts`, `*.Infrastructure.Data.Repositories`):
  EF Core, generic `Repository<T>`, `UnitOfWork`, `ApplicationDbContext`, `Configurations`,
  resilient `HttpClient`s.
- **API** (`*.API`): thin attribute-routed controllers; a shared filter converts `Result` →
  `IActionResult`; `Middlewares/` and `Filters/` hold cross-cutting HTTP pipeline behavior.
- **Transversal** (`*.Transversal.Mapping`): Mapster entity↔DTO mappings; framework-agnostic
  cross-cutting extension point.

Cross-layer references go through interfaces only; register concretes in each layer's
`DependencyInjection.cs` / `ServiceCollectionExtensions`. Mirror the closest existing aggregate.
Domain must never reference EF Core, ASP.NET Core, DTOs, or any other layer.
