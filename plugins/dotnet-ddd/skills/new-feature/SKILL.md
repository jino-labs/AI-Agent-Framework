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
   pattern from. No solution, or no `Result`/`BaseEntity`/`UnitOfWork` foundations? Run
   `/dotnet-ddd:new-solution` first; without an aggregate to mirror, follow `AGENTS.md`.
2. **Plan** with `ddd-architect`: produce the ordered, `[SubAgent]`-tagged touch-list from
   `AGENTS.md` → "Adding a feature."
3. **Build, in dependency order**, invoking each `[SubAgent]` from this conversation. Each one must
   compile before the next starts, which is why Infrastructure goes before Application:
   - `[SubAgent] Domain Layer`: entity (`: BaseEntity`) with factory/methods + enums + any Value
     Objects (`readonly record struct`), `I<Name>DomainService` + `<Name>DomainService` if it has
     rules spanning several entities, register in `AddDomainServices`.
   - `[SubAgent] Infrastructure Layer`: `I<Name>Repository` + `<Name>Repository`
     (: `Repository<T>`), `<Name>Configuration`, `DbSet<>` in `ApplicationDbContext`, register in
     `AddInfrastructure`.
   - `[SubAgent] Application Layer`: `<Name>Dto`/`Create<Name>Dto`/`Update<Name>Dto` as
     `record`s, `I<Name>ApplicationService` + impl (returns `Result`/`Result<T>` with
     self-contained `Error`, uses `IUnitOfWork`, `IMapper`), register in
     `AddApplicationServices`.
   - `[SubAgent] Transversal Layer`: `<Name>Mapping` (Mapster, entity → DTO).
   - `[SubAgent] API Layer`: `<Name>sController` (thin — returns `Result`, no per-action
     translation since the shared `Result`→`IActionResult` filter handles it).
   - `[SubAgent] Test Author`: xUnit tests in each `tests/unit-tests/*.Tests/<Name>/` and the
     integration project, covering every layer touched above. Not optional — part of "done."
4. **Migration:** delegate to `[SubAgent] Infrastructure Layer`:
   `dotnet ef migrations add Add_<Name> -p <Infrastructure> -s <API>`. This only creates it;
   applying it to a database is the user's call (`/dotnet-ddd:add-migration`).
5. **Verify:** `dotnet build` then `dotnet test` on the whole solution. Fix failures and iterate
   — without tunnel vision (re-check your expectation before assuming an unexpected result is a
   bug; see `AGENTS.md`).
6. **Close** with the invoked-agents footer, listing every `[SubAgent]` actually used in order.

Ask which fields the entity has if `$ARGUMENTS` doesn't say. Keep each layer minimal — skip a
domain service if the aggregate has no rules beyond its own entity.
