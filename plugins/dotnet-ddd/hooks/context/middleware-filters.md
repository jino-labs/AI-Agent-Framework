# Middlewares & filters reminder (auto-injected)

Cross-cutting HTTP pipeline behavior lives in the **API** project, not Transversal — it depends
on ASP.NET Core types Transversal must never reference.

- **Middlewares** (`*.API/Middlewares/`) implement **`IMiddleware`** (DI-activated, not the
  `RequestDelegate` convention). Register as a scoped service **and** `app.UseMiddleware<T>()` in
  `Program.cs`, in the correct pipeline position. Canonical example: `ExceptionHandlingMiddleware`
  — the last-resort net that turns any unhandled exception into the same self-contained error
  shape the `Result` filter produces.
- **Filters** (`*.API/Filters/`) implement `IAsyncActionFilter`/`IAsyncExceptionFilter`/
  `IAsyncResultFilter`. Apply globally (`AddControllers(o => o.Filters.Add<X>())`) or scoped
  (`[ServiceFilter(typeof(X))]`/`[TypeFilter(typeof(X))]`). Canonical example: the shared
  `Result`→`IActionResult` mapping filter.
- Don't add a second competing exception handler or `Result` translator — extend the existing
  one. Middleware = pipeline-wide; filter = MVC action-scoped.
