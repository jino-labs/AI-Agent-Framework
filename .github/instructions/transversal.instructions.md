---
applyTo: "**/*.Transversal.Mapping/**"
---

# Transversal layer

- Entity↔DTO mappings live in `*.Transversal.Mapping/Mappings/<Aggregate>Mapping.cs`, using Mapster (`TypeAdapterConfig`/`IRegister`). Every DTO introduced in Application must have its mapping here — never hand-map inline in a service or controller.
- Register mapping config in `*.Transversal.Mapping/DependencyInjection.cs` (`AddMapping`).
- Stay **framework-agnostic**: no ASP.NET Core, no EF Core types here. Cross-cutting concerns that need those (middlewares, filters) belong in `*.API` instead.
- Mirror the closest existing mapping class for registration pattern and file layout.
