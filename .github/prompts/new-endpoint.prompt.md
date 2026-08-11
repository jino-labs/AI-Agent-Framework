---
mode: 'agent'
description: 'Add a new endpoint/action to an existing aggregate''s controller and application service in a .NET DDD API, without scaffolding a whole new aggregate.'
tools: ['codebase', 'search', 'editFiles', 'runCommands']
---

# New endpoint

Add the operation described in this chat request (e.g. "search Products by name") to an
existing aggregate. Follow [`AGENTS.md`](../../plugins/dotnet-ddd/AGENTS.md) and the relevant
`.github/instructions/*.instructions.md` files.

## Steps

1. Identify the target aggregate and open its `*ApplicationService`, `*Controller`, and repo
   interface.
2. **Application** (`application.instructions.md`): add the method to `I<Name>ApplicationService`
   and implement it, returning `Result`/`Result<T>` with a self-contained `Error` on failure,
   with `CancellationToken ct = default`.
3. **Infrastructure** (`infrastructure.instructions.md`, only if a new query is needed): add the
   method to `I<Name>Repository` and implement it in `<Name>Repository` (`AsNoTracking()` for
   reads). Don't add CRUD the generic `Repository<T>` already covers.
4. **Transversal** (`transversal.instructions.md`, only if the DTO shape is new): add
   request/response DTOs (as `record`s — see `AGENTS.md` → "DTOs: record types") in
   `*.Application.DTO/<Name>/` and map them via Mapster.
5. **API** (`api.instructions.md`): add the thin action, routed consistently with the other
   endpoints, returning `Result` (the shared filter converts it — don't hand-translate).
6. **Tests** (`tests.instructions.md`): extend the application + API test classes for the new
   behavior. Mandatory, not optional.
7. **Verify:** `dotnet build` and `dotnet test`. Fix and iterate without tunnel vision — check
   the expectation before assuming an unexpected result is a bug.
8. Close with a one-line footer: `Layers touched: <list>`.

No domain change unless the operation introduces a new invariant — if it does, apply
`domain.instructions.md` instead of putting it in the application service.
