# Testing reminder (auto-injected)

Tests are **xUnit**, one project per layer under `tests/unit-tests/*.Tests`, mirroring the
source folder layout. Every new implementation ships tests as part of "done" — not a follow-up.

- **Domain:** invariant methods throw on bad input / pass on valid; rule methods
  (`CanBeDeleted`) covered. No mocks — domain is pure.
- **Application:** service returns `Result.Ok` on success and `Result.Fail` with the correct
  `Error`/`ErrorType` on not-found/invalid/conflict; verify `IUnitOfWork.SaveChangesAsync` and
  `IMapper` are invoked. Mock repo/UoW/mapper/domain-service.
- **Infrastructure:** repository CRUD against EF Core InMemory (or the project's existing
  test-DB approach).
- **API:** the shared `Result`→`IActionResult` filter and `ExceptionHandlingMiddleware` map each
  `Error`/exception shape to the correct status code.
- **Transversal:** mapping round-trips entity↔DTO.

Mock only at layer boundaries; never mock the type under test. Arrange-Act-Assert, one
behavior per test, names like `Method_Condition_Expected`. Run `dotnet test` before finishing —
iterate on real failures, but don't tunnel-vision on a result that's actually correct just
because it wasn't what you expected. Don't introduce a new test framework or fixtures.
