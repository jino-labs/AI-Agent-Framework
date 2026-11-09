---
description: Add a new endpoint/action to an existing aggregate's controller and application service in a .NET DDD API, without scaffolding a whole new aggregate. Use for "add a GET/POST/search/... to the X API".
---

# New endpoint: $ARGUMENTS

Add the operation described in `$ARGUMENTS` (e.g. "search Products by name") to an existing
aggregate. Follow `${CLAUDE_PLUGIN_ROOT}/AGENTS.md`.

## Steps

1. Identify the target aggregate and open its `*ApplicationService`, `*Controller`, and repo
   interface.
2. **`[SubAgent] Infrastructure Layer`** (only if a new query is needed): add the method to
   `I<Name>Repository` and implement it in `<Name>Repository` (`AsNoTracking()` for plain reads,
   tracked if the caller will change the result). Don't add CRUD the generic `Repository<T>`
   already covers.
3. **`[SubAgent] Application Layer`:** add any new request/response DTOs (as `record`s — see
   `AGENTS.md` → "DTOs: record types") in `*.Application.DTO/<Name>/`, add the method to
   `I<Name>ApplicationService` and implement it, returning `Result`/`Result<T>` with a
   self-contained `Error` on failure, with `CancellationToken ct = default`.
4. **`[SubAgent] Transversal Layer`** (only if there's a new response DTO): map entity → DTO via
   Mapster.
5. **`[SubAgent] API Layer`:** add the thin action, routed consistently with the other endpoints,
   returning `Result` (the shared filter converts it — don't hand-translate), with
   `[ProducesResponseType]` for what clients actually get.
6. **`[SubAgent] Test Author`:** extend the application + API test classes for the new behavior,
   plus an integration test for the route. Mandatory, not optional.
7. **Verify:** `dotnet build` and `dotnet test`. Fix and iterate without tunnel vision — check
   the expectation before assuming an unexpected result is a bug.
8. Close with the invoked-agents footer.

No domain change unless the operation introduces a new invariant — if it does, delegate that
piece to `[SubAgent] Domain Layer` instead of putting it in the application service.
