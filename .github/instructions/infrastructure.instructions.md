---
applyTo: "**/*.Infrastructure.Data.Contracts/**,**/*.Infrastructure.Data.Repositories/**"
---

# Infrastructure layer

- Generic `Repository<T> where T : BaseEntity` for CRUD; per-aggregate `I<Name>Repository : IRepository<T>` for extra queries, implemented in `Repositories/`.
- Reads use `AsNoTracking()`. Repositories add/update/remove on the `DbSet` but **never** call `SaveChanges` — persistence commits via `IUnitOfWork.SaveChangesAsync(ct)`.
- EF mapping in `Configurations/<Name>Configuration.cs` (`IEntityTypeConfiguration<T>`); add a `DbSet<T>` to `ApplicationDbContext` and apply the configuration.
- Any `readonly record struct` Value Object on the entity maps via `builder.ComplexProperty(...)` (EF Core 8+ Complex Types, constructor-bound automatically) in the same `Configuration` class — never `OwnsOne`, which is for owned entity types with their own shadow key.
- Outbound HTTP calls to external services use typed/named `HttpClient`s registered with `Microsoft.Extensions.Http.Resilience` (`AddStandardResilienceHandler()` or a custom `AddResilienceHandler("pipeline", ...)`) — retry, circuit breaker, timeout. Never inline in Application/Domain.
- Register repos/UoW/DbContext/resilient clients in `DependencyInjection.cs` (`AddInfrastructure`).
- Migrations target this project with the API as startup: `dotnet ef migrations add <Name> -p <this> -s <*.API>`.
- Every async method takes `CancellationToken ct = default`. Mirror the closest existing repository/configuration.
