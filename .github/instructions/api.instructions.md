---
applyTo: "**/*.API/**"
---

# API layer

- Attribute-routed **controllers**, not minimal APIs. Controllers are thin: call the application service and return its `Result`/`Result<T>` — don't hand-translate `Result` → `IActionResult` per action.
- A single shared filter (`*.API/Filters/`, `IAsyncActionFilter`/`IAsyncResultFilter`) maps `Error.ErrorType` → HTTP status (`NotFound`→404, `Validation`→400, `Conflict`→409, `Unauthorized`→401, `Unexpected`→500). Register it globally in `AddControllers`.
- `*.API/Middlewares/` holds `IMiddleware` implementations (DI-activated), registered as a scoped service **and** `app.UseMiddleware<T>()` in `Program.cs`. `ExceptionHandlingMiddleware` is the last-resort net that turns unhandled exceptions into the same self-contained error shape as the `Result` filter — never leak a stack trace.
- No business logic, no EF Core, no Domain entities in controllers. Work with DTOs/`Result` only.
- Service registration goes in `Extensions/ServiceCollectionExtensions.cs`; `Program.cs` composes the `Add*` methods from each layer plus middleware/filter wiring, in a stable order.
- Mirror the closest existing controller/filter/middleware.
