# HTTP resilience reminder (auto-injected)

Outbound HTTP calls from Infrastructure to external services go through a resilient
`HttpClient`, using **`Microsoft.Extensions.Http.Resilience`** (built on Polly v8):

```csharp
services.AddHttpClient<IFooClient, FooClient>()
    .AddStandardResilienceHandler(); // retry + circuit breaker + timeout, sane defaults
```

- Use `AddResilienceHandler("pipeline", builder => ...)` instead of the standard handler when a
  project needs a custom retry count/backoff, circuit-breaker threshold, or per-attempt/total
  timeout.
- Register resilient clients in Infrastructure's `DependencyInjection.cs` — never inline in
  Application or Domain, and never as an unconfigured raw `HttpClient` for calls that can fail
  transiently.
- Don't leave retry/timeout unbounded — pick and document explicit values per client, even if
  they start at the library defaults.
