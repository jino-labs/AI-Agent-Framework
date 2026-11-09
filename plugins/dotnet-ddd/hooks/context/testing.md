# Testing reminder (auto-injected)

Tests are **xUnit**: one project per layer under `tests/unit-tests/*.Tests`, mirroring the source
folder layout, plus `tests/integration-tests/*.API.Tests` for the HTTP pipeline. Every new
implementation ships tests as part of "done", not as a follow-up.

- **Domain:** entity factories/behaviour and domain services throw on bad input and pass on valid
  input; rule methods (`EnsureCanBeDeleted`) covered. No mocks: domain is pure.
- **Application:** service returns `Result.Ok` on success and `Result.Fail` with the correct
  `Error`/`ErrorType` on not-found/invalid/conflict; verify `IUnitOfWork.SaveChangesAsync` is
  called on success and not on failure. Mock repo/UoW/mapper/domain-service.
- **Infrastructure:** repositories against the project's real database engine when available
  (for example Testcontainers), otherwise SQLite in-memory. **Not** the EF Core InMemory provider:
  Microsoft discourages it for testing, and it doesn't behave like a relational database.
- **API (unit):** the shared `ResultFilter` and `ExceptionHandlingMiddleware` map each
  `Error`/exception to the correct status code.
- **API (integration):** `WebApplicationFactory` over the real pipeline, so DI wiring, filters and
  routing are exercised together. A happy path and one failure per endpoint is enough.
- **Transversal:** entity → DTO mappings produce the expected values, and the mapping config
  compiles (`TypeAdapterConfig.Compile()`).

Mock with the library the project already uses (NSubstitute if it has none). Mock only at layer
boundaries; never mock the type under test. Arrange-Act-Assert, one behavior per test, names like
`Method_Condition_Expected`. Run `dotnet test` before finishing: iterate on real failures, but
don't tunnel-vision on a result that's actually correct just because it wasn't what you expected.
