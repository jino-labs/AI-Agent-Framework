# Result pattern reminder (auto-injected)

Application services return `Result`/`Result<T>` with a **self-contained** error, not a bare
string or an exception crossing a layer boundary:

- `*.Application.DTO/Common/Result.cs` (`Result`, `Result<T>`) and
  `*.Application.DTO/Common/Error.cs`: `Error(Code, Message, ErrorType)`, with `ErrorType` one of
  `Validation | NotFound | Conflict | Unauthorized | Forbidden | Unexpected`.
- **Application never throws for expected failures.** `Result.Fail(Error)` / `Result<T>.Ok(data)`.
- **Domain still throws** for invariant violations. Application catches `DomainException` and its
  subclasses (never a broad `ArgumentException` or `Exception`, which hide bugs) and translates
  them: `DomainException`→`Validation`, `DomainConflictException`→`Conflict`,
  `DomainNotFoundException`→`NotFound`. `ConcurrencyConflictException` from `IUnitOfWork`→`Conflict`.
- **API doesn't hand-translate `Result` per controller.** The shared `ResultFilter` maps:
  - failure: `Validation`→400, `Unauthorized`→401, `Forbidden`→403, `NotFound`→404,
    `Conflict`→409, `Unexpected`→500, as RFC 9457 `ProblemDetails` with a `code` extension;
  - success: a value→200 (201 for `POST`), the bare value rather than the `Result` wrapper; no
    value→204.
- Controllers declare what clients actually get, or Swagger documents the `Result` wrapper:
  `[ProducesResponseType<FooDto>(StatusCodes.Status200OK)]`, plus each failure status.
- Unhandled exceptions are caught by `ExceptionHandlingMiddleware` and produce the same
  `ProblemDetails` shape, never a stack trace. `[ApiController]`'s automatic 400 already uses
  `ProblemDetails`, so don't replace it with another format.
