---
description: Create a new .NET DDD / Clean Architecture Web API solution from scratch, with every layer project, the project references, the shared foundations (Result, Error, BaseEntity, Repository, UnitOfWork, ResultFilter, ExceptionHandlingMiddleware) and test projects, ready for /dotnet-ddd:new-feature. Use when there is no solution yet, or an existing one lacks these foundations.
---

# New DDD solution: $ARGUMENTS

Create the solution named in `$ARGUMENTS` (e.g. `Acme.Shop`, the `Organization.ProjectName`
prefix), following `${CLAUDE_PLUGIN_ROOT}/AGENTS.md`. The exact code to write is in
`${CLAUDE_PLUGIN_ROOT}/templates/foundations.md`.

## Steps

1. **Check first.** Glob for `*.slnx`/`*.sln`. If a solution exists, don't create another one:
   add only the foundations it's missing, and stop if it follows a different architecture.
2. **Ask for what you can't infer:** the prefix if `$ARGUMENTS` doesn't give it, and the database
   provider (SQL Server, PostgreSQL, SQLite...). Use the latest LTS .NET (minimum .NET 10: the
   Value Object convention needs EF Core 10).
3. **Create the projects** under `src/` and add them to the solution (`dotnet new sln` produces a
   `.slnx` on SDK 10):
   ```
   dotnet new sln -n <Prefix>
   dotnet new classlib -o src/<Prefix>.<Layer>     # every project except the API
   dotnet new webapi --use-controllers -o src/<Prefix>.API
   dotnet sln add src/**/*.csproj
   ```
   Delete the generated `Class1.cs`, `WeatherForecast.cs` and `Controllers/WeatherForecastController.cs`.
4. **Wire references and packages** exactly as the table in `foundations.md` says, with
   `dotnet add <project> reference <other>` and `dotnet add <project> package <name>`. Add the
   chosen provider's package to `Infrastructure.Data.Repositories` and to the API, and adjust
   `UseSqlite` in `Program.cs` if the provider is a different one.
5. **Write the foundations** from `foundations.md`, replacing `Organization.ProjectName` with the
   prefix. Put the connection string in user secrets or environment variables, never in a committed
   `appsettings.json`.
6. **Create the test projects:** `dotnet new xunit` for each layer under
   `tests/unit-tests/<Prefix>.<Layer>.Tests`, plus `tests/integration-tests/<Prefix>.API.Tests`
   with `Microsoft.AspNetCore.Mvc.Testing`. Add them to the solution and reference the project
   each one covers.
7. **Verify:** `dotnet build` then `dotnet test` on the whole solution. Fix and iterate without
   tunnel vision. Empty test projects passing is expected at this point.
8. Report what was created and suggest `/dotnet-ddd:new-feature <Name>` as the next step. Close
   with the invoked-agents footer only if you delegated to a `[SubAgent]`.

Don't add an example aggregate, authentication or anything else the user didn't ask for.
