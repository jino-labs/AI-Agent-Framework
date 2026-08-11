---
applyTo: "**/*.Application.Contracts/**,**/*.Application.DTO/**,**/*.Application.Service/**"
---

# Application layer

- Service interfaces in `*.Application.Contracts`, implementations in `*.Application.Service`, DTOs in `*.Application.DTO`.
- DTOs (`<Aggregate>Dto`, `Create<Aggregate>Dto`, `Update<Aggregate>Dto`) are a positional **`record`** by default (reference type, `init`-only via the primary constructor). Use a `readonly record struct` only for small (≤3–4 primitive fields), leaf, high-volume DTOs (pagination, id-only responses) — never a plain mutable `record struct`.
- Application services **return `Result` / `Result<T>`** (`*.Application.DTO/Common/Result.cs`) with a self-contained `Error` (`Code`, `Message`, `ErrorType`: `Validation | NotFound | Conflict | Unauthorized | Unexpected`) — never a bare string, never thrown for expected failures.
- Domain still throws for invariant violations; catch that exception here and translate it into `Result.Fail(Error)` with the matching `ErrorType`.
- Flow: load via repository → run domain-service validation → persist via repository → commit with `IUnitOfWork.SaveChangesAsync(ct)` → map with `MapsterMapper.IMapper`.
- Inject only interfaces (repository, domain service, `IUnitOfWork`, `IMapper`); constructor injection.
- Every async method takes `CancellationToken ct = default` and forwards it.
- DTOs per aggregate: `<Name>Dto`, `Create<Name>Dto`, `Update<Name>Dto`. Map in Transversal, not inline.
- Register in `*.Application.Service/DependencyInjection.cs` (`AddApplicationServices`).
