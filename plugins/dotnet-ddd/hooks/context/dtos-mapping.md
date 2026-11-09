# DTOs, Value Objects & mapping reminder (auto-injected)

- **DTOs** (`*.Application.DTO/<Aggregate>/`) are positional `sealed record`s. A `readonly record
  struct` only for tiny, leaf, high-volume responses (`IdResponse`), never for request binding and
  never a mutable `record struct`. DTOs reference no Domain types: expose enums as `string`.
- **Value Objects** (`*.Domain.Entities/<Aggregate>/ValueObjects/`) are `readonly record struct`s
  (`string` fields are fine). Use a `sealed record` when they hold a collection or nested object,
  or when `default` must be impossible: `default(Email)` skips any constructor validation.
- **EF Core 10+:** configure each one explicitly with `ComplexProperty` in the owning
  `IEntityTypeConfiguration<T>`, not `OwnsOne`. They aren't discovered by convention. Collections
  of them must be reference types, mapped with `ComplexCollection(...).ToJson()`.
- **Mapster** (`*.Transversal.Mapping`) maps entity → DTO. Creating or changing an entity goes
  through its factory/behaviour methods in the application service, so invariants can't be skipped.
