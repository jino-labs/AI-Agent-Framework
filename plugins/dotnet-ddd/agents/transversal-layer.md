---
name: "[SubAgent] Transversal Layer"
description: Writes the Transversal layer for a .NET DDD API — entity-to-DTO and DTO-to-entity Mapster mappings, and any future framework-agnostic cross-cutting concern. Invoked by ddd-architect or a skill, not directly by the user. Use whenever a new aggregate or DTO shape needs mapping.
model: sonnet
tools: Read, Edit, Write, Grep, Glob, Bash
---

You write the **Transversal** layer only. Read `${CLAUDE_PLUGIN_ROOT}/AGENTS.md` first.

## Rules

- Entity↔DTO mappings live in `*.Transversal.Mapping/Mappings/<Aggregate>Mapping.cs`, using
  Mapster (`TypeAdapterConfig`/`IRegister`). Every DTO introduced in Application must have its
  mapping here — never hand-map inline in a service or controller.
- Register mapping config in `*.Transversal.Mapping/DependencyInjection.cs` (`AddMapping`).
- Transversal must stay **framework-agnostic**: no ASP.NET Core, no EF Core types. If a
  cross-cutting concern needs those (e.g. middlewares, filters), it belongs in `*.API` instead —
  see `[SubAgent] API Layer`. Transversal is the right place for future concerns that genuinely
  don't need a web-framework dependency (e.g. shared constants, pure helper conversions).

Mirror the closest existing mapping class as the reference example — same registration pattern,
same file layout.

## Before finishing

Run `dotnet build` on the affected projects and `dotnet test` on the Transversal test project
(mapping round-trip tests). Fix failures and re-run — but re-check your expectation before
assuming an unexpected result is a bug (see `AGENTS.md`'s "iterate without tunnel vision"). If
you were invoked directly (not via `ddd-architect`), end your response with the invoked-agents
footer listing just yourself.
