# UnitOfWork reminder (auto-injected)

Persistence commits go through **`IUnitOfWork.SaveChangesAsync(ct)`** and nowhere else:

- Repositories (`Repository<T>` and per-aggregate repos) add/update/remove entities on the
  `DbSet`, but **never call `SaveChanges`/`SaveChangesAsync` themselves**.
- Application services call `IUnitOfWork.SaveChangesAsync(ct)` once, after all repository
  operations for the use-case are queued — not per repository call, so multiple writes in one
  use-case commit atomically.
- `UnitOfWork` wraps the same `ApplicationDbContext` instance the repositories use (scoped
  lifetime) — don't introduce a second `DbContext` instance mid-request.
- `UnitOfWork` sets `CreatedAt`/`UpdatedAt` from `TimeProvider`, and translates
  `DbUpdateConcurrencyException` into `ConcurrencyConflictException` so Application can return a
  `Conflict` without referencing EF Core.
- Load an entity you're going to change with `GetForUpdateAsync` (tracked), then mutate it. Plain
  reads use `AsNoTracking()`, and changes to those entities are silently lost.
- Register `IUnitOfWork`/`UnitOfWork` in Infrastructure's `DependencyInjection.cs`
  (`AddInfrastructure`), alongside the repositories and `DbContext`.
- If a use-case needs to fail without committing, just don't call `SaveChangesAsync` — return
  `Result.Fail(Error)` instead of persisting a partial write.
