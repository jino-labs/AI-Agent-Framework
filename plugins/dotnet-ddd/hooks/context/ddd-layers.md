# DDD layering reminder (auto-injected)

If this solution follows the plugin's layered DDD model, respect the dependency rule:

```
API ──> Application ──> Domain <── Infrastructure
            │                            ▲
            └── Infrastructure contracts ┘
Transversal (mapping) ──> Domain + Application DTOs
```

`API` also references concrete layers from `Program.cs`, only to compose DI.

- **Domain** (`*.Domain.Entities`, `*.Domain.Contracts`, `*.Domain.Service`): entities derive
  from `BaseEntity` and protect their own invariants through factories/behaviour methods; domain
  services hold rules that span more than one entity. Both **throw** on violation. Entities and
  Contracts depend on nothing.
- **Application** (`*.Application.Contracts`, `*.Application.DTO`, `*.Application.Service`):
  orchestrates use-cases; services return `Result`/`Result<T>` with a self-contained `Error`;
  commit via `IUnitOfWork`; map via Mapster `IMapper`.
- **Infrastructure** (`*.Infrastructure.Data.Contracts`, `*.Infrastructure.Data.Repositories`):
  EF Core, generic `Repository<T>`, `UnitOfWork`, `ApplicationDbContext`, `Configurations`,
  resilient `HttpClient`s.
- **API** (`*.API`): thin attribute-routed controllers; a shared filter converts `Result` →
  `IActionResult`; `Middlewares/` and `Filters/` hold cross-cutting HTTP pipeline behavior.
- **Transversal** (`*.Transversal.Mapping`): Mapster entity → DTO mappings; framework-agnostic
  cross-cutting extension point.

Cross-layer calls go through interfaces only; register concretes in each layer's
`DependencyInjection.cs` / `ServiceCollectionExtensions`. Mirror the closest existing aggregate.
Domain must never reference EF Core, ASP.NET Core, DTOs, or any other layer.
