---
name: anatomia-coche
description: Aporta información detallada y analítica sobre la anatomía y los componentes de un coche — motor, turbo, inyectores, aceite, ruedas y neumáticos, faros e iluminación, carrocería, transmisión, embrague, frenos, suspensión, dirección, categorías de carrocería (SUV, compacto, berlina, familiar, coupé...) y segmentos de mercado (A, B, C, D...). Usa esta skill siempre que se mencionen o pregunten diferencias entre componentes de un coche, partes del motor, tipos de neumáticos o llantas, categorías o segmentos de vehículos, tipos de faros, sistemas de transmisión o frenos, suspensión, o cualquier aspecto de la anatomía/mecánica de un coche — incluso si el usuario no dice explícitamente "anatomía del coche" o usa lenguaje casual (p.ej. "qué diferencia hay entre...", "por qué unos coches llevan...", "qué es mejor, X o Y").
---

# Anatomía del coche

Esta skill explica las diferencias entre los componentes de un coche con un nivel de detalle de **aficionado/intermedio**: terminología técnica real, pero siempre conectada con lo que esa diferencia significa en la práctica (comportamiento, mantenimiento, coste, fiabilidad, uso). No es una skill de ingeniería mecánica con fórmulas ni de nivel taller especializado.

## Cómo usar esta skill

- **Pregunta puntual** (p.ej. "¿qué diferencia hay entre un turbo y un atmosférico?", "¿qué significa 205/55 R16?"): ve directo al archivo de referencia relevante. No hace falta cargar los demás.
- **Pregunta amplia** (p.ej. "explícame la anatomía de un coche", "quiero entender un coche de fuera a dentro", "¿qué componentes tiene un coche y en qué se diferencian?"): recorre el flujo completo, de fuera a dentro, tal como está ordenado abajo.
- **Pregunta comparativa entre coches concretos** (p.ej. "¿qué diferencias mecánicas hay entre un SUV y una berlina?"): identifica qué categorías del flujo son relevantes a la comparación (normalmente carrocería, suspensión y motor) y combínalas.

En todos los casos, sé explícito con los **trade-offs**: qué gana y qué pierde cada opción (coste, peso, consumo, mantenimiento, durabilidad, sensaciones de conducción), no solo qué es cada cosa.

## El flujo: de fuera a dentro

El coche se explica siguiendo este orden — cada paso apunta a su archivo de referencia:

1. **Clasificación y contexto** — categorías de carrocería (SUV, compacto, berlina, familiar/break, coupé, cabrio, monovolumen, pickup) y segmentos de mercado (A–F). Es el punto de partida porque encuadra qué es "normal" o "esperable" en cada componente según el tipo de coche.
   → `references/clasificacion-tipos.md`

2. **Carrocería y exterior** — chasis, monocasco vs. bastidor, paneles, parachoques, parabrisas y lunas, techo, retrovisores, puertas.
   → `references/carroceria-exterior.md`

3. **Ruedas y neumáticos** — llantas (tamaño, ancho, offset/ET, materiales), neumáticos (nomenclatura, índices de carga/velocidad, tipos según estación y uso).
   → `references/ruedas-neumaticos.md`

4. **Iluminación** — faros (halógeno, xenón/HID, LED, láser, matrix/adaptativos), pilotos traseros, luces diurnas.
   → `references/iluminacion.md`

5. **Motor y alimentación** — tipos de motor y combustible, configuraciones (en línea, V, bóxer), cilindrada, turbo vs. atmosférico, inyección (directa/indirecta, common rail), aceite, sistema de escape.
   → `references/motor-alimentacion.md`

6. **Transmisión y frenos** — caja de cambios (manual, automática convencional, doble embrague, CVT), embrague, tipos de tracción, sistema de frenos.
   → `references/transmision-frenos.md`

7. **Suspensión y dirección** — tipos de suspensión (McPherson, multilink, eje torsional), amortiguadores y muelles, dirección asistida.
   → `references/suspension-direccion.md`

## Al responder

- Usa terminología correcta en español (llanta ≠ neumático, embrague ≠ caja de cambios, etc.) — son errores comunes que conviene evitar.
- Cuando compares opciones, da ejemplos concretos de coches o configuraciones típicas si ayuda a fijar la idea, sin inventar datos técnicos precisos (cifras exactas de potencia, par, etc.) que no estén en el archivo de referencia — si hace falta un dato muy específico de un modelo concreto, dilo como aproximación o sugiere verificarlo.
- Si la pregunta mezcla varias categorías del flujo, no fuerces las siete secciones — usa solo las que respondan a la pregunta real.
