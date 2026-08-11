---
mode: 'agent'
description: 'Scaffold a new aggregate/feature end-to-end across all DDD layers (Domain, Application, Infrastructure, Transversal, API) plus xUnit tests, following AGENTS.md and the Result pattern.'
tools: ['codebase', 'search', 'editFiles', 'runCommands']
---

# New DDD feature

Scaffold the aggregate named in this chat request (e.g. "Order") across every layer, following
[`AGENTS.md`](../../plugins/dotnet-ddd/AGENTS.md) and the per-layer files in
`.github/instructions/`. Mirror the closest existing aggregate for namespaces, folder names, and
code style. Counterpart of the Claude Code plugin's `new-feature` skill — this prompt performs
every step itself (Copilot prompt files can't hand off to a separate agent mid-run), instead of
delegating.

## Steps

1. **Locate the solution.** Search for `*.slnx`/`*.sln` and the `*.Domain.Entities` project to
   learn the real `Organization.ProjectName` prefix. Find an existing aggregate to copy the
   pattern from.
2. **Plan**: produce the ordered touch-list from `AGENTS.md` → "Adding a feature."
3. **Build, in dependency order**, applying each layer's rules from its `.github/instructions/*.instructions.md` file:
   - **Domain** (`domain.instructions.md`): entity (`: BaseEntity`) + enums + any Value Objects
     (`readonly record struct`), `I<Name>DomainService` + `<Name>DomainService` if it has
     invariants, register in `AddDomainServices`.
   - **Application** (`application.instructions.md`): `<Name>Dto`/`Create<Name>Dto`/`Update<Name>Dto`
     as `record`s, `I<Name>ApplicationService` + impl (returns `Result`/`Result<T>` with
     self-contained `Error`, uses `IUnitOfWork`, `IMapper`), register in
     `AddApplicationServices`.
   - **Infrastructure** (`infrastructure.instructions.md`): `I<Name>Repository` + `<Name>Repository`
     (: `Repository<T>`), `<Name>Configuration`, `DbSet<>` in `ApplicationDbContext`, register in
     `AddInfrastructure`.
   - **Transversal** (`transversal.instructions.md`): `<Name>Mapping` (Mapster).
   - **API** (`api.instructions.md`): `<Name>sController` (thin — returns `Result`, no per-action
     translation since the shared `Result`→`IActionResult` filter handles it).
   - **Tests** (`tests.instructions.md`): xUnit tests in each `tests/unit-tests/*.Tests/<Name>/`,
     covering every layer touched above. Not optional — part of "done."
4. **Migration:** `dotnet ef migrations add Add_<Name> -p <Infrastructure> -s <API>`.
5. **Verify:** `dotnet build` then `dotnet test` on the whole solution. Fix failures and iterate
   — without tunnel vision (re-check your expectation before assuming an unexpected result is a
   bug; see `AGENTS.md`).
6. **Close** with a one-line footer: `Layers touched: Domain, Application, Infrastructure,
   Transversal, API, Tests` (list only what you actually touched).

Ask which fields the entity has if the request doesn't say. Keep each layer minimal — skip a
domain service only if the aggregate genuinely has no invariants.
