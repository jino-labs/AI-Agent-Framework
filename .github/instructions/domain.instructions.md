---
applyTo: "**/*.Domain.Entities/**,**/*.Domain.Contracts/**,**/*.Domain.Service/**"
---

# Domain layer

- Entities derive from `BaseEntity { int Id; DateTime CreatedAt; DateTime? UpdatedAt }`. Plain C# — no EF attributes, no data annotations, no DTO references.
- Enums live in `*.Domain.Entities/<Aggregate>/Enums/` (or `Common/Enums/` if shared across aggregates).
- Value Objects (no identity, immutable, equality by value) live in `*.Domain.Entities/<Aggregate>/ValueObjects/` and are a `readonly record struct` (e.g. `Money(decimal Amount, string Currency)`), never a class unless a field is itself a reference type/collection. Entities expose them as plain properties, not navigation/owned-entity relationships. Maps to EF Core via `ComplexProperty` (EF Core 8+ Complex Types), configured in Infrastructure — never `OwnsOne`.
- Domain depends on **nothing** outside Domain: no EF Core, no ASP.NET Core, no Mapster, no Application/Infrastructure types.
- Invariants live in domain services (only when the aggregate actually has any): interface in `*.Domain.Contracts/<Aggregate>/`, impl in `*.Domain.Service/<Aggregate>/`.
- Domain services **throw** (`ArgumentException`/a `DomainException`) on violated invariants (`ValidateForCreate`, `ValidateForUpdate`, `CanBeDeleted`); they do not return `Result` — Application translates the exception at the boundary.
- Register new domain services in `*.Domain.Service/DependencyInjection.cs` (`AddDomainServices`).
- Mirror the closest existing aggregate/domain service.
