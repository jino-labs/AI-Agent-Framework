---
applyTo: "**/tests/**"
---

# Tests

- **xUnit**, one project per layer under `tests/unit-tests/*.Tests`, mirroring the source layout. Follow the closest existing test class's style.
- Coverage: Domain invariants (no mocks); Application returns `Result.Ok`/`Result.Fail` with the correct `Error`/`ErrorType` and invokes `SaveChangesAsync`/`IMapper` (mock repo/UoW/mapper/domain service); Infrastructure CRUD on EF Core InMemory; the API `Result`→`IActionResult` filter and `ExceptionHandlingMiddleware` map each error shape to the correct status code; Transversal mapping round-trips.
- Mock only at layer boundaries; never mock the type under test.
- Arrange-Act-Assert, one behavior per test, names `Method_Condition_Expected`.
- Every new implementation ships its tests as part of "done," not a follow-up. Run `dotnet test` and fix failures — iterate on real failures, but re-check the expectation before assuming an unexpected result is a bug. No new test framework or fixtures beyond what the test projects already use.
