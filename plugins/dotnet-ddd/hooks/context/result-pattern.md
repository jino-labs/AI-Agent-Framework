# Result pattern reminder (auto-injected)

Every API output flows through `Result`/`Result<T>` with a **self-contained** error, not a bare
string or an unhandled exception crossing a layer boundary:

- `*.Application.DTO/Common/Result.cs` (`Result`, `Result<T>`) and
  `*.Application.DTO/Common/Error.cs` — `Error { Code, Message, ErrorType }`, `ErrorType` one of
  `Validation | NotFound | Conflict | Unauthorized | Unexpected`.
- **Application never throws for expected failures.** `Result.Fail(Error)` / `Result<T>.Ok(data)`.
- **Domain still throws** for invariant violations — Application catches that exception at the
  boundary and translates it into `Result.Fail(Error)` with the matching `ErrorType`. Don't let a
  domain exception cross into API unhandled as the normal path.
- **API doesn't hand-translate `Result` per controller.** A single shared filter
  (`IAsyncActionFilter`/`IAsyncResultFilter`) maps `ErrorType` → HTTP status
  (`NotFound`→404, `Validation`→400, `Conflict`→409, `Unauthorized`→401, `Unexpected`→500).
  Genuinely unhandled exceptions are caught by `ExceptionHandlingMiddleware` and produce the same
  self-contained error shape — never a raw stack trace to the client.
