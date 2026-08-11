---
description: Scaffold a new aggregate/feature end-to-end across all DDD layers (Domain, Application, Infrastructure, Transversal, API) plus xUnit tests, following AGENTS.md and the Result pattern. Use when the user wants to add a new entity/use-case to a .NET DDD Web API.
---

# New DDD feature: $ARGUMENTS

Scaffold the aggregate named in `$ARGUMENTS` (e.g. `Order`) across every layer, following
`${CLAUDE_PLUGIN_ROOT}/AGENTS.md`. Mirror the closest existing aggregate for namespaces, folder
names, and code style.

## Steps

1. **Locate the solution.** Glob for `*.slnx`/`*.sln` and the `*.Domain.Entities` project to
   learn the real `Organization.ProjectName` prefix. Find an existing aggregate to copy the
   pattern from.
2. **Plan** with `ddd-architect`: produce the ordered, `[SubAgent]`-tagged touch-list from
   `AGENTS.md` → "Adding a feature."
3. **Build, in dependency order**, delegating each step to its `[SubAgent]`:
   - `[SubAgent] Domain Layer`: entity (`: BaseEntity`) + enums + any Value Objects
     (`readonly record struct`), `I<Name>DomainService` + `<Name>DomainService` if it has
     invariants, register in `AddDomainServices`.
   - `[SubAgent] Application Layer`: `<Name>Dto`/`Create<Name>Dto`/`Update<Name>Dto` as
     `record`s, `I<Name>ApplicationService` + impl (returns `Result`/`Result<T>` with
     self-contained `Error`, uses `IUnitOfWork`, `IMapper`), register in
     `AddApplicationServices`.
   - `[SubAgent] Infrastructure Layer`: `I<Name>Repository` + `<Name>Repository`
     (: `Repository<T>`), `<Name>Configuration`, `DbSet<>` in `ApplicationDbContext`, register in
     `AddInfrastructure`.
   - `[SubAgent] Transversal Layer`: `<Name>Mapping` (Mapster).
   - `[SubAgent] API Layer`: `<Name>sController` (thin — returns `Result`, no per-action
     translation since the shared `Result`→`IActionResult` filter handles it).
   - `[SubAgent] Test Author`: xUnit tests in each `tests/unit-tests/*.Tests/<Name>/`, covering
     every layer touched above. Not optional — part of "done."
4. **Migration:** delegate to `[SubAgent] Infrastructure Layer`:
   `dotnet ef migrations add Add_<Name> -p <Infrastructure> -s <API>`.
5. **Verify:** `dotnet build` then `dotnet test` on the whole solution. Fix failures and iterate
   — without tunnel vision (re-check your expectation before assuming an unexpected result is a
   bug; see `AGENTS.md`).
6. **Close** with the invoked-agents footer, listing every `[SubAgent]` actually used in order.

Ask which fields the entity has if `$ARGUMENTS` doesn't say. Keep each layer minimal — skip a
domain service only if the aggregate genuinely has no invariants.
