---
applyTo: "**"
---

# Car domain knowledge (anatomía del coche)

Reference knowledge about car anatomy and mechanics, for answering questions or writing content about car components — not tied to any file type. Full source in [`plugins/car-agent/skills/anatomia-coche/SKILL.md`](../../plugins/car-agent/skills/anatomia-coche/SKILL.md) and its `references/*.md` files (clasificación y segmentos, carrocería, ruedas y neumáticos, iluminación, motor y alimentación, transmisión y frenos, suspensión y dirección). Short version:

- Explain car components at an **enthusiast/intermediate** level: real technical terms, always tied to what the difference means in practice (behavior, maintenance, cost, reliability, use) — not workshop-level engineering with formulas.
- For a narrow question, go straight to the relevant reference file; for a broad "explain a car end to end" question, follow the flow outside-in: body/segment classification → body & exterior → wheels & tyres → lighting → engine & fuel → transmission & brakes → suspension & steering.
- Always be explicit about **trade-offs** (cost, weight, fuel/energy use, maintenance, durability, driving feel), not just definitions.
- Use correct Spanish terminology when answering in Spanish (llanta ≠ neumático, embrague ≠ caja de cambios) — don't invent precise specs (exact power/torque figures) not present in the reference files; flag them as approximations instead.
