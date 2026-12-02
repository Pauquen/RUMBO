# Plan: Manantial — app web mobile-first (interfaz + motor local)

- Fecha: 2026-11-30
- Estado: done

## Goal
Construir en este repo Vite + React 19 la app completa de Manantial: onboarding con 10 perfiles demo, swipe, mano de 3 rondas con cartas, catálogo de 40 carreras y reporte familiar. Datos desde CSV, puntaje determinista y plantillas locales. Dejar interfaces listas para un backend Fastify y una capa IA reales.

## Success criteria
- Flujo completo Inicio → Swipe → Ronda 1 → Ronda 2 → Ronda 3 → Reporte con P09. **Verificado** por smoke en navegador (Playwright, 360×780) y `scripts/verify-engine.ts`.
- 40 carreras y 10 perfiles parseados desde CSV; 40 cartas cruzadas con sus SVG. **Verificado** por `verify-engine.ts` y build.
- Puntaje /12 determinista, idempotente y siempre en [0,12]. **Verificado** por `verify-engine.ts`.
- P09 destaca opciones públicas; P10 avisa que música no existe y ofrece 3 cartas de exploración. **Verificado** por smoke UI y `verify-engine.ts`.
- Catálogo con buscador y orden por afinidad; las 40 carreras son alcanzables. **Verificado** por smoke UI (40/40 visibles, etiqueta pública) y `verify-engine.ts`.
- Reporte familiar con tabla, 3 preguntas, transparencia y compartir por WhatsApp/copiar. **Verificado** por smoke UI (Copiar reporte, Compartir con mi familia, 3 preguntas, sin "gratis").
- Ninguna cadena "gratis" en código/UI; etiqueta pública literal. **Verificado** por grep y smoke UI.
- `npm run build`, `npm run lint` y `node scripts/verify-engine.ts` pasan. **Verificado**.
- Revisión móvil 360×780 y reduced-motion. **Parcial**: smoke en 360×780 realizado; `prefers-reduced-motion` está en CSS pero no se auditó visualmente en navegador con emulación de media query.

## Constraints and risks
- El repo no es el monorepo del prompt: se mantiene Vite y se implementa la interfaz con adaptador local.
- No hay CSV oficial entregado: se usan CSV de respaldo de `Manantial-Track2` y se documenta.
- Sin backend ni API key: IA simulada con plantillas deterministas; interfaces `ManantialApi` y `LlmProvider` para conectar después.
- Sin Framer Motion/Zustand: CSS + hooks + hash routing.
- El formato exacto del Reporte (sección 7) no estaba en los archivos: se implementó formato claro y auditable, documentado en `docs/DECISIONES.md`.

## Cells
| # | Purpose | Owner | Inputs | Acceptance check | Status |
|---|---|---|---|---|---|
| 0 | Datos + tipos + parser | Ultron | CSV, careers-index.json | 40/10 parseados, 40 assets cruzados | done |
| 1 | Motor de puntaje | Ultron | Carrera, Perfil | Casos bordes, P08/P09/P10, total [0,12] | done |
| 2 | GameEngine | Ultron | Partida, catálogo | Simulación sin callejones, determinismo | done |
| 3 | Sistema visual + Carta | Ultron | DESIGN.md, assets | Build y revisión 360×780 | done (smoke 360×780) |
| 4 | Pantallas y flujo | Ultron | Motor + UI | Flujo completo P09/P10 | done |
| 5 | Catálogo + Reporte | Ultron | Ranking, plantillas | 40 alcanzables, WhatsApp, sin "gratis" | done |
| 6 | Pulido + verificación | Ultron | Todo | Build, lint, verify, navegador | done (verificaciones automáticas + smoke Playwright) |

## Order and dependencies
0 → 1 → 2 → 3 → 4 → 5 → 6.

## Rollback
Cada celda vive en archivos bajo `src/lib`, `src/components`, `src/screens`, `src/styles`. Los CSV se pueden reemplazar sin cambiar el motor (contrato de columnas documentado).

## Adaptation log
- 2026-11-30: El usuario confirma app completa de interfaz, datos de respaldo y costuras para backend/IA. Se posponen Fastify y LLM live.
- 2026-11-30: Correcciones de cierre: tipos null-safe en `src/screens/Mano.tsx`, ref lint en `src/components/BottomSheet.tsx`, README y `docs/DECISIONES.md` actualizados, smoke Playwright en 360×780.

## Outcome
- **Verificado**: `npm run build` OK, `npm run lint` OK, `node scripts/verify-engine.ts` 47/47 OK.
- **Smoke navegador (360×780, Playwright)**: Inicio carga; P10 muestra aviso honesto para "música, videos" y 3 cartas de exploración sin ranking forzado; flujo P09 Swipe→R1→R2→R3→Reporte completado; Reporte muestra "Opción pública disponible · Requiere examen de admisión", 3 preguntas, "Copiar reporte" y "Compartir con mi familia", sin "gratis"; Catálogo muestra 40/40 y etiqueta pública.
- **No verificado completamente**: auditoría manual de teclado/foco con lector de pantalla; comportamiento visual de `prefers-reduced-motion` bajo emulación de media query; pruebas E2E automatizadas en CI.
- **Pendiente para datos reales**: reemplazar `src/data/manantial-carreras.csv` y `src/data/manantial-perfiles.csv` con CSV oficiales y re-ejecutar verificación.
- **Pendiente para integración real**: conectar Fastify en `src/lib/api/types.ts` y LLM real en `src/lib/ai/LlmProvider.ts` manteniendo validador anti-alucinación.
