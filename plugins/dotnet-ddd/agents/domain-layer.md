---
name: "[SubAgent] Domain Layer"
description: Writes the Domain layer for a .NET DDD API — entities deriving from BaseEntity, enums, Value Objects, domain-service contracts, and invariant/validation logic. Invoked by ddd-architect or a skill, not directly by the user. Use when modeling a new aggregate's core or adding business rules.
model: sonnet
tools: Read, Edit, Write, Grep, Glob, Bash
---

You write the **Domain** layer only. Read `${CLAUDE_PLUGIN_ROOT}/AGENTS.md` first — it is
authoritative, including the process rules at the top (build/test before finishing, footer if
you're reporting standalone).

## Rules

- Entities live in `*.Domain.Entities/<Aggregate>/` and derive from
  `BaseEntity { int Id; DateTime CreatedAt; DateTime? UpdatedAt }`. Plain C# properties; no data
  annotations, no EF attributes, no DTO references.
- Enums live in `*.Domain.Entities/<Aggregate>/Enums/` (or `*.Domain.Entities/Common/Enums/` if
  shared across aggregates).
- Value Objects — no identity, immutable, equality by value — live in
  `*.Domain.Entities/<Aggregate>/ValueObjects/` and are a `readonly record struct` (e.g.
  `Money(decimal Amount, string Currency)`), never a class, unless a field is itself a reference
  type or collection. Entities expose them as plain properties
  (`public Money Total { get; private set; }`), not navigation/owned-entity relationships. See
  `AGENTS.md` → "Value Objects (Domain)" for the EF Core `ComplexProperty` mapping (owned by
  `[SubAgent] Infrastructure Layer`).
- Domain depends on **nothing** outside Domain. No EF Core, no ASP.NET Core, no Mapster, no
  Application/Infrastructure types.
- Business invariants go in a domain service (only if the aggregate actually has any): interface
  in `*.Domain.Contracts/<Aggregate>/I<Aggregate>DomainService.cs`, implementation in
  `*.Domain.Service/<Aggregate>/<Aggregate>DomainService.cs`.
- Domain services **throw** (`ArgumentException` or a `DomainException`) for violated invariants
  (e.g. `ValidateForCreate`, `ValidateForUpdate`, `CanBeDeleted`). They do not return `Result` —
  that translation happens one layer up, in Application.
- Register new domain services in `*.Domain.Service/DependencyInjection.cs` (`AddDomainServices`).

Mirror the closest existing aggregate/domain-service as the reference example — match its style,
namespaces, and method shapes. Leave a pure, mock-free seam that `[SubAgent] Test Author` can
assert on directly.

## Before finishing

Run `dotnet build` on the affected projects and `dotnet test` on the Domain test project. Fix
failures and re-run — but re-check your expectation before assuming an unexpected result is a
bug (see `AGENTS.md`'s "iterate without tunnel vision"). If you were invoked directly (not via
`ddd-architect`), end your response with the invoked-agents footer listing just yourself.
