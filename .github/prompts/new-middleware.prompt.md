---
mode: 'agent'
description: 'Generate an IMiddleware implementation or an ASP.NET Core attribute filter for a .NET DDD API''s API layer, wire it into the pipeline, and cover it with xUnit tests.'
tools: ['codebase', 'search', 'editFiles', 'runCommands']
---

# New middleware / filter

Add the pipeline behavior described in this chat request to the API layer, following
[`AGENTS.md`](../../plugins/dotnet-ddd/AGENTS.md) → "Middlewares & Attribute Filters" and
[`api.instructions.md`](../instructions/api.instructions.md).

## Steps

1. **Decide middleware vs. filter:**
   - **Middleware** (`IMiddleware`, `*.API/Middlewares/`) — behavior that applies to the whole
     request pipeline regardless of routing/MVC (e.g. exception handling, request logging,
     correlation IDs). DI-activated, not the `RequestDelegate` convention.
   - **Filter** (`IAsyncActionFilter`/`IAsyncExceptionFilter`/`IAsyncResultFilter`,
     `*.API/Filters/`) — behavior scoped to MVC action execution, or applied per-controller/action
     (e.g. the `Result`→`IActionResult` mapping, action-level validation, response shaping).
   If the request doesn't make it obvious which one fits, ask before scaffolding both.
2. Implement the class in the right folder, register it:
   - Middleware: as a scoped service + `app.UseMiddleware<T>()` in `Program.cs`, in the correct
     pipeline position (e.g. exception handling early, before routing/auth as appropriate).
   - Filter: global (`AddControllers(o => o.Filters.Add<X>())`) or scoped
     (`[ServiceFilter(typeof(X))]`/`[TypeFilter(typeof(X))]`) depending on the request.
3. **Tests** (`tests.instructions.md`): cover the new middleware/filter with xUnit — for a
   middleware, test the request/response transformation (e.g. exception → self-contained error
   shape); for a filter, test it against representative action results. Mandatory, not optional.
4. **Verify:** `dotnet build` and `dotnet test`. Fix and iterate without tunnel vision — check
   whether a surprising result is actually correct before assuming it's broken.
5. Close with a one-line footer: `Layers touched: API, Tests`.

Don't duplicate the shared `Result`→`IActionResult` filter or `ExceptionHandlingMiddleware` if
they already exist in the project — extend them instead of adding a second, competing one.
