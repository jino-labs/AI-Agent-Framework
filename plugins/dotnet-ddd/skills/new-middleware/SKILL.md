---
description: Generate an IMiddleware implementation or an ASP.NET Core attribute filter for a .NET DDD API's API layer, wire it into the pipeline, and cover it with xUnit tests. Use for "add a middleware for X" or "add a filter that does Y".
---

# New middleware / filter: $ARGUMENTS

Add the pipeline behavior described in `$ARGUMENTS` to the API layer, delegating to
`[SubAgent] API Layer`. Follow `${CLAUDE_PLUGIN_ROOT}/AGENTS.md` → "Middlewares & Attribute
Filters."

## Steps

1. **Decide middleware vs. filter:**
   - **Middleware** (`IMiddleware`, `*.API/Middlewares/`) — behavior that applies to the whole
     request pipeline regardless of routing/MVC (e.g. exception handling, request logging,
     correlation IDs). DI-activated, not the `RequestDelegate` convention.
   - **Filter** (`IAsyncActionFilter`/`IAsyncExceptionFilter`/`IAsyncResultFilter`,
     `*.API/Filters/`) — behavior scoped to MVC action execution, or applied per-controller/action
     (e.g. the `Result`→`IActionResult` mapping, action-level validation, response shaping).
   If `$ARGUMENTS` doesn't make it obvious which one fits, ask before scaffolding both.
2. **`[SubAgent] API Layer`:** implement the class in the right folder, register it:
   - Middleware: as a scoped service + `app.UseMiddleware<T>()` in `Program.cs`, in the correct
     pipeline position (e.g. exception handling early, before routing/auth as appropriate).
   - Filter: global (`AddControllers(o => o.Filters.Add<X>())`) or scoped
     (`[ServiceFilter(typeof(X))]`/`[TypeFilter(typeof(X))]`) depending on `$ARGUMENTS`.
3. **`[SubAgent] Test Author`:** cover the new middleware/filter with xUnit — for a middleware,
   test the request/response transformation (e.g. exception → self-contained error shape); for a
   filter, test it against representative action results. Mandatory, not optional.
4. **Verify:** `dotnet build` and `dotnet test`. Fix and iterate without tunnel vision — check
   whether a surprising result is actually correct before assuming it's broken.
5. Close with the invoked-agents footer.

Don't duplicate the shared `Result`→`IActionResult` filter or `ExceptionHandlingMiddleware` if
they already exist in the project — extend them instead of adding a second, competing one.
