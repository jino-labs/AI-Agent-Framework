# HTTP resilience reminder (auto-injected)

Outbound HTTP calls from Infrastructure to external services go through a resilient
`HttpClient`, using **`Microsoft.Extensions.Http.Resilience`** (built on Polly v8):

```csharp
services.AddHttpClient<IFooClient, FooClient>()
    .AddStandardResilienceHandler(o => o.Retry.DisableForUnsafeHttpMethods());
```

- **The standard handler retries every HTTP method by default, including `POST`**, which can
  duplicate a record or a payment. Keep `DisableForUnsafeHttpMethods()` unless the endpoint is
  known to be idempotent (for example, it takes an idempotency key).
- Use `AddResilienceHandler("pipeline", builder => ...)` instead of the standard handler when a
  project needs a custom retry count/backoff, circuit-breaker threshold, or per-attempt/total
  timeout. Don't stack several resilience handlers on one client.
- Register resilient clients in Infrastructure's `DependencyInjection.cs`, never inline in
  Application or Domain, and never as an unconfigured raw `HttpClient` for calls that can fail
  transiently.
- Don't leave retry/timeout unbounded: pick and document explicit values per client, even if they
  start at the library defaults (3 retries, 10 s per attempt, 30 s total).
