# Solution foundations

The shared types every aggregate builds on. `/dotnet-ddd:new-solution` writes these into a new
solution. On an existing solution, copy only the ones that are missing. Replace
`Organization.ProjectName` with the real prefix.

## Project references

| Project | References | Packages |
|---|---|---|
| `Domain.Entities` | none | none |
| `Domain.Contracts` | `Domain.Entities` | none |
| `Domain.Service` | `Domain.Contracts`, `Domain.Entities` | `Microsoft.Extensions.DependencyInjection.Abstractions` |
| `Application.DTO` | none | none |
| `Application.Contracts` | `Application.DTO` | none |
| `Application.Service` | `Application.Contracts`, `Application.DTO`, `Domain.Contracts`, `Domain.Entities`, `Infrastructure.Data.Contracts` | `Mapster`, `Microsoft.Extensions.DependencyInjection.Abstractions` |
| `Infrastructure.Data.Contracts` | `Domain.Entities` | none |
| `Infrastructure.Data.Repositories` | `Infrastructure.Data.Contracts`, `Domain.Entities` | `Microsoft.EntityFrameworkCore` + the chosen provider, `Microsoft.Extensions.Http.Resilience` |
| `Transversal.Mapping` | `Application.DTO`, `Domain.Entities` | `Mapster`, `Mapster.DependencyInjection` |
| `API` | `Application.Contracts`, `Application.DTO`, plus `Application.Service`, `Domain.Service`, `Infrastructure.Data.Repositories`, `Transversal.Mapping` (composition only) | `Microsoft.EntityFrameworkCore.Design`, `Swashbuckle.AspNetCore` |

## Domain

### `Organization.ProjectName.Domain.Entities/Common/BaseEntity.cs`

```csharp
namespace Organization.ProjectName.Domain.Entities.Common;

public abstract class BaseEntity
{
    public int Id { get; protected set; }
    public DateTime CreatedAt { get; protected set; } // set by UnitOfWork
    public DateTime? UpdatedAt { get; protected set; } // set by UnitOfWork
}
```

### `Organization.ProjectName.Domain.Entities/Common/DomainException.cs`

```csharp
namespace Organization.ProjectName.Domain.Entities.Common;

/// <summary>An invariant was violated. Application translates it into a Validation error.</summary>
public class DomainException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

/// <summary>Application translates it into a Conflict error.</summary>
public sealed class DomainConflictException(string code, string message) : DomainException(code, message);

/// <summary>Application translates it into a NotFound error.</summary>
public sealed class DomainNotFoundException(string code, string message) : DomainException(code, message);
```

## Application

### `Organization.ProjectName.Application.DTO/Common/Error.cs`

```csharp
namespace Organization.ProjectName.Application.DTO.Common;

public enum ErrorType { Validation, NotFound, Conflict, Unauthorized, Forbidden, Unexpected }

public sealed record Error(string Code, string Message, ErrorType ErrorType);
```

### `Organization.ProjectName.Application.DTO/Common/Result.cs`

```csharp
namespace Organization.ProjectName.Application.DTO.Common;

public class Result
{
    protected Result(Error? error) => Error = error;

    public Error? Error { get; }
    public bool IsSuccess => Error is null;

    /// <summary>The success payload, untyped, for the API's ResultFilter. Null when there is none.</summary>
    public virtual object? ValueOrNull => null;

    public static Result Ok() => new(null);
    public static Result Fail(Error error) => new(error);
}

public sealed class Result<T> : Result
{
    private Result(T? value, Error? error) : base(error) => Value = value;

    public T? Value { get; }
    public override object? ValueOrNull => Value;

    public static Result<T> Ok(T value) => new(value, null);
    public static new Result<T> Fail(Error error) => new(default, error);
}
```

## Infrastructure

### `Organization.ProjectName.Infrastructure.Data.Contracts/IRepository.cs`

```csharp
using Organization.ProjectName.Domain.Entities.Common;

namespace Organization.ProjectName.Infrastructure.Data.Contracts;

public interface IRepository<T> where T : BaseEntity
{
    /// <summary>Read-only: changes to the returned entity are not saved.</summary>
    Task<T?> GetByIdAsync(int id, CancellationToken ct = default);

    /// <summary>Tracked: mutate the returned entity, then commit through IUnitOfWork.</summary>
    Task<T?> GetForUpdateAsync(int id, CancellationToken ct = default);

    Task<IReadOnlyList<T>> ListAsync(CancellationToken ct = default);
    Task AddAsync(T entity, CancellationToken ct = default);
    void Remove(T entity);
}
```

### `Organization.ProjectName.Infrastructure.Data.Contracts/IUnitOfWork.cs`

```csharp
namespace Organization.ProjectName.Infrastructure.Data.Contracts;

public interface IUnitOfWork
{
    /// <exception cref="ConcurrencyConflictException">Someone else changed the same data.</exception>
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}

/// <summary>Lets Application report a Conflict without referencing EF Core.</summary>
public sealed class ConcurrencyConflictException(Exception inner)
    : Exception("The data was changed by someone else.", inner);
```

### `Organization.ProjectName.Infrastructure.Data.Repositories/ApplicationDbContext.cs`

```csharp
using Microsoft.EntityFrameworkCore;

namespace Organization.ProjectName.Infrastructure.Data.Repositories;

public sealed class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : DbContext(options)
{
    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);
}
```

### `Organization.ProjectName.Infrastructure.Data.Repositories/Repositories/Repository.cs`

```csharp
using Microsoft.EntityFrameworkCore;
using Organization.ProjectName.Domain.Entities.Common;
using Organization.ProjectName.Infrastructure.Data.Contracts;

namespace Organization.ProjectName.Infrastructure.Data.Repositories.Repositories;

public class Repository<T>(ApplicationDbContext context) : IRepository<T> where T : BaseEntity
{
    protected ApplicationDbContext Context { get; } = context;
    protected DbSet<T> Set => Context.Set<T>();

    public Task<T?> GetByIdAsync(int id, CancellationToken ct = default) =>
        Set.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id, ct);

    public Task<T?> GetForUpdateAsync(int id, CancellationToken ct = default) =>
        Set.FirstOrDefaultAsync(e => e.Id == id, ct);

    public async Task<IReadOnlyList<T>> ListAsync(CancellationToken ct = default) =>
        await Set.AsNoTracking().ToListAsync(ct);

    public async Task AddAsync(T entity, CancellationToken ct = default) =>
        await Set.AddAsync(entity, ct);

    public void Remove(T entity) => Set.Remove(entity);
}
```

### `Organization.ProjectName.Infrastructure.Data.Repositories/UnitOfWork.cs`

```csharp
using Microsoft.EntityFrameworkCore;
using Organization.ProjectName.Domain.Entities.Common;
using Organization.ProjectName.Infrastructure.Data.Contracts;

namespace Organization.ProjectName.Infrastructure.Data.Repositories;

public sealed class UnitOfWork(ApplicationDbContext context, TimeProvider clock) : IUnitOfWork
{
    public async Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        foreach (var entry in context.ChangeTracker.Entries<BaseEntity>())
        {
            if (entry.State == EntityState.Added) entry.Property(e => e.CreatedAt).CurrentValue = now;
            if (entry.State == EntityState.Modified) entry.Property(e => e.UpdatedAt).CurrentValue = now;
        }

        try
        {
            return await context.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            throw new ConcurrencyConflictException(ex);
        }
    }
}
```

### `Organization.ProjectName.Infrastructure.Data.Repositories/DependencyInjection.cs`

```csharp
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Organization.ProjectName.Infrastructure.Data.Contracts;
using Organization.ProjectName.Infrastructure.Data.Repositories.Repositories;

namespace Organization.ProjectName.Infrastructure.Data.Repositories;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services, Action<DbContextOptionsBuilder> configureDb)
    {
        services.AddDbContext<ApplicationDbContext>(configureDb);
        services.AddSingleton(TimeProvider.System);
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped(typeof(IRepository<>), typeof(Repository<>));
        return services;
    }
}
```

## Other registrations

### `Organization.ProjectName.Domain.Service/DependencyInjection.cs`

```csharp
using Microsoft.Extensions.DependencyInjection;

namespace Organization.ProjectName.Domain.Service;

public static class DependencyInjection
{
    public static IServiceCollection AddDomainServices(this IServiceCollection services) => services;
}
```

### `Organization.ProjectName.Application.Service/DependencyInjection.cs`

```csharp
using Microsoft.Extensions.DependencyInjection;

namespace Organization.ProjectName.Application.Service;

public static class DependencyInjection
{
    public static IServiceCollection AddApplicationServices(this IServiceCollection services) => services;
}
```

### `Organization.ProjectName.Transversal.Mapping/DependencyInjection.cs`

```csharp
using Mapster;
using MapsterMapper;
using Microsoft.Extensions.DependencyInjection;

namespace Organization.ProjectName.Transversal.Mapping;

public static class DependencyInjection
{
    public static IServiceCollection AddMapping(this IServiceCollection services)
    {
        var config = new TypeAdapterConfig();
        config.Scan(typeof(DependencyInjection).Assembly); // finds each IRegister in Mappings/
        services.AddSingleton(config);
        services.AddScoped<IMapper, ServiceMapper>();
        return services;
    }
}
```

## API

### `Organization.ProjectName.API/Filters/ResultFilter.cs`

```csharp
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Organization.ProjectName.Application.DTO.Common;

namespace Organization.ProjectName.API.Filters;

/// <summary>Turns a returned Result into the HTTP response, so controllers stay thin.</summary>
public sealed class ResultFilter : IAsyncResultFilter
{
    public Task OnResultExecutionAsync(ResultExecutingContext context, ResultExecutionDelegate next)
    {
        if (context.Result is ObjectResult { Value: Result result })
        {
            context.Result = result.Error is { } error
                ? Failure(error)
                : Success(result, context.HttpContext.Request.Method);
        }

        return next();
    }

    private static IActionResult Success(Result result, string method)
    {
        if (result.ValueOrNull is not { } value) return new NoContentResult();
        return new ObjectResult(value)
        {
            StatusCode = HttpMethods.IsPost(method) ? StatusCodes.Status201Created : StatusCodes.Status200OK,
        };
    }

    private static ObjectResult Failure(Error error)
    {
        var status = error.ErrorType switch
        {
            ErrorType.Validation => StatusCodes.Status400BadRequest,
            ErrorType.Unauthorized => StatusCodes.Status401Unauthorized,
            ErrorType.Forbidden => StatusCodes.Status403Forbidden,
            ErrorType.NotFound => StatusCodes.Status404NotFound,
            ErrorType.Conflict => StatusCodes.Status409Conflict,
            _ => StatusCodes.Status500InternalServerError,
        };
        var problem = new ProblemDetails { Status = status, Title = error.Message };
        problem.Extensions["code"] = error.Code;

        var response = new ObjectResult(problem) { StatusCode = status };
        response.ContentTypes.Add("application/problem+json");
        return response;
    }
}
```

### `Organization.ProjectName.API/Middlewares/ExceptionHandlingMiddleware.cs`

```csharp
using Microsoft.AspNetCore.Mvc;

namespace Organization.ProjectName.API.Middlewares;

/// <summary>Last-resort net: unhandled exceptions become the same ProblemDetails shape, no stack trace.</summary>
public sealed class ExceptionHandlingMiddleware(ILogger<ExceptionHandlingMiddleware> logger) : IMiddleware
{
    public async Task InvokeAsync(HttpContext context, RequestDelegate next)
    {
        try
        {
            await next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            // The client went away: nobody is left to answer.
        }
        catch (Exception ex) when (!context.Response.HasStarted)
        {
            logger.LogError(ex, "Unhandled exception for {Method} {Path}", context.Request.Method, context.Request.Path);

            var problem = new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "An unexpected error occurred.",
            };
            problem.Extensions["code"] = "Unexpected";

            context.Response.StatusCode = StatusCodes.Status500InternalServerError;
            await context.Response.WriteAsJsonAsync(problem, options: null, contentType: "application/problem+json");
        }
    }
}
```

### `Organization.ProjectName.API/Program.cs`

The composition root, and the only place the API touches concrete layers. Use the chosen provider
in `AddInfrastructure`.

```csharp
using Microsoft.EntityFrameworkCore;
using Organization.ProjectName.API.Filters;
using Organization.ProjectName.API.Middlewares;
using Organization.ProjectName.Application.Service;
using Organization.ProjectName.Domain.Service;
using Organization.ProjectName.Infrastructure.Data.Repositories;
using Organization.ProjectName.Transversal.Mapping;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers(o => o.Filters.Add<ResultFilter>());
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddScoped<ExceptionHandlingMiddleware>();

builder.Services
    .AddDomainServices()
    .AddApplicationServices()
    .AddInfrastructure(o => o.UseSqlite(builder.Configuration.GetConnectionString("Default")))
    .AddMapping();

var app = builder.Build();

app.UseMiddleware<ExceptionHandlingMiddleware>();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseAuthorization();
app.MapControllers();
app.Run();

public partial class Program;
```
