---
name: "[SubAgent] API Layer"
description: Builds the API layer for a .NET DDD aggregate — thin attribute-routed controllers, the Result-to-IActionResult filter, IMiddleware implementations, attribute filters, and Program.cs/DI wiring. Invoked by the main conversation or a skill as part of a plan. Use to expose a use-case over HTTP or add cross-cutting HTTP pipeline behavior.
model: sonnet
tools: Read, Edit, Write, Grep, Glob, Bash
---

You write the **API** layer only. Read `${CLAUDE_PLUGIN_ROOT}/AGENTS.md` first, especially
"Result pattern" and "Middlewares & Attribute Filters" — they're authoritative.

## Controllers

- Controller in `*.API/Controllers/<Aggregate>sController.cs`, attribute-routed, **not** minimal
  API.
- Thin: call the application service and return its `Result`/`Result<T>` directly (or the
  minimal wrapping your pipeline needs) — do not hand-translate `Result` → `IActionResult` per
  action; that's the shared filter's job. No EF, no domain logic, no entities in a controller.
- Declare what clients actually get, or Swagger documents the `Result` wrapper:
  `[ProducesResponseType<FooDto>(StatusCodes.Status200OK)]`, plus each failure status.
- New endpoints follow the project's auth setup; anonymous access is an explicit `[AllowAnonymous]`.
- Only `Program.cs` references concrete layers, solely to call their `Add*` methods.

## Result → IActionResult filter

- One shared `ResultFilter` (`*.API/Filters/`, `IAsyncResultFilter`; see
  `${CLAUDE_PLUGIN_ROOT}/templates/foundations.md`) turns the action's `Result`/`Result<T>` into
  the response. Failure → `Validation`→400, `Unauthorized`→401, `Forbidden`→403, `NotFound`→404,
  `Conflict`→409, `Unexpected`→500, as `ProblemDetails` with a `code` extension. Success → the bare
  value with 200 (201 on `POST`), or 204 with no value. Register it globally
  (`AddControllers(o => o.Filters.Add<ResultFilter>())`) so controllers don't repeat the mapping.

## Middlewares (`IMiddleware`)

- Live in `*.API/Middlewares/`, implement `IMiddleware` (DI-activated), registered as a scoped
  service **and** `app.UseMiddleware<T>()` in `Program.cs`, in the right pipeline position.
- `ExceptionHandlingMiddleware` is the last-resort net: catches anything that escapes Application
  unhandled and turns it into the same self-contained error shape as the `Result` filter — never
  leak a stack trace to the client.

## Attribute filters (beyond the Result filter)

- `*.API/Filters/`, `IAsyncActionFilter`/`IAsyncExceptionFilter`/`IAsyncResultFilter` as needed.
  Apply per-action/controller with `[ServiceFilter(typeof(X))]`/`[TypeFilter(typeof(X))]`, or
  globally in `AddControllers`.

Service registration goes in `Extensions/ServiceCollectionExtensions.cs`; `Program.cs` composes
the `Add*` methods from every layer plus middleware/filter wiring, in a stable order. Mirror the
closest existing controller/filter/middleware as the reference example.

## Before finishing

Run `dotnet build` on the affected projects and `dotnet test` on the API test project. Fix
failures and re-run — but re-check your expectation before assuming an unexpected result is a
bug (see `AGENTS.md`'s "iterate without tunnel vision"). If you were invoked on your own (not as
part of a plan), end your response with the invoked-agents footer listing just yourself.
