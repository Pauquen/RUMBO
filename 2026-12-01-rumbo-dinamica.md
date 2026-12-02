# Plan: Rumbo — dinámica de rondas, UI responsive e IA (PROMPT_RUMBO_DINAMICA.md)

- Fecha: 2026-12-01
- Estado: Fase 5 completada — Fase 6 pendiente de confirmación (backend ya en `backend/`)
- Predecesor: `.ultron/plans/2026-11-30-rumbo-redesign.md` (Cell 1 aprobada; implementación V2 ya presente)
- Regla: una fase por vez. Al cerrar cada fase se muestra evidencia y se espera el "continúa" del usuario.

## Goal
Sustituir el flujo actual de 3 ejes por la dinámica RUMBO de 3 rondas (vocación → viabilidad → contexto), con fichas × multiplicador, descarte de una carta entre rondas, comodines, Carta IA y UI adaptable a móvil/tablet/PC, manteniendo el motor determinista y la costura para Google ADK.

## Success criteria (globales)
- Partida completa de 3 rondas con la misma lógica en móvil y PC; metas crecientes; fallar una meta no bloquea.
- Carta menos compatible se **sugiere**; si se conserva, se marca como lastre (~25 % en modo `reducir`).
- Comodines exactos: 2 descarte/cambio + 2 elección libre; robo desde mazo respeta topes.
- IA no puntúa: consejo/chat/sistema de señales con confirmación; señales confirmadas nunca restan.
- `LLM_MODE=mock` permite jugar sin red; `docs/DECISIONES.md` registra supuestos y calibración.
- Determinismo por semilla; simulador dentro de las tasas objetivo; sin cadena "gratis".
- `pnpm test`, `pnpm simulate`, `pnpm e2e` pasan (en este repo se usarán los scripts npm equivalentes mientras no se migre a pnpm).

## Constraints and risks
- Repo real: Vite 8 + React 19 + TS, **sin** monorepo pnpm, **sin** backend, **sin** Zustand/Vitest instalados, hash routing y persistencia localStorage v2. El prompt describe un monorepo ideal; se adapta la arquitectura al repo sin reescribirlo de golpe.
- Node v24: soporta type stripping nativo. Para la Fase 1 se usan `node:test` + `node:assert/strict` (sin instalar dependencias). Vitest se evaluará en la fase de tests/e2e.
- El motor V2 actual debe seguir compilando; la nueva dinámica vive en un módulo aislado (`src/lib/rumbo/`) hasta que el front se migre en fases posteriores.
- Riesgo: duplicar temporalmente dos modelos de partida. Mitigación: el módulo nuevo es autocontenido y la UI sigue usando el motor anterior hasta la Fase 5.
- Riesgo: la IA real (Google ADK) requiere credenciales y red. Mitigación: costura `IA` con modo `mock` por defecto y comentarios `TODO ADK` en los puntos de conexión.

## Cells (fases del prompt)
| # | Purpose | Owner | Inputs | Acceptance check | Status |
|---|---|---|---|---|---|
| 1 | Config + modelo + `GameEngine` (fases, topes, comodines, lastre) con tests | Ultron | Prompt, CSV, `score.ts`, `seed.ts` | `node --test` 18/18; build/lint limpios; determinismo por semilla | done |
| 2 | Motor fichas × multiplicador y combos + tabla esperada | Ultron | Fase 1, `Desglose` | `npm test` 24/24; tabla 7 casos derivada de la fórmula; build/lint limpios | done |
| 3 | Simulador y calibración de metas | Ultron | Fase 2 | `npm test` 27/27; N=2000 completado; desviaciones documentadas y aprobadas | done |
| 4 | API de Rumbo + `docs/API.md` | Ultron | Fase 2/3 | `npm test` 33/33; rutas zod, motor como única fuente de verdad, HTTP real | done |
| 5 | Front: tablero, mano, mazo, comodines, modal soltar, animación | Ultron | Fases 1-4 | Flujo P09 en 360×780 | done |
| 6 | Carta IA: consejo, chat, señales y validador | Ultron | Fase 5 | Sin puntuación por IA; mock sin red | pending |
| 7 | Responsive completo (tablet/PC 3 zonas), teclado, a11y | Ultron | Fase 6 | 360/768/1024/1440 verificados | pending |
| 8 | Reporte, pulido, e2e y README | Ultron | Fase 7 | Build/lint/tests/e2e + capturas | pending |

## Detalle de la Fase 1

### Archivos nuevos
- `src/lib/rumbo/rumbo.config.ts`: constantes y supuestos configurables (topes, scoringSlots, comodines, penalización, `failPolicy`, metas provisionales, escalas).
- `src/lib/rumbo/types.ts`: `Ronda`, `FaseRumbo`, `CartaEnMano`, `Comodines`, `PartidaRumbo`, `EventoRumbo`, `ResultadoRonda`, `ExplicacionCarta`, enum cerrado de señales.
- `src/lib/rumbo/GameEngine.ts`: motor puro e inmutable con `crearPartida` y `dispatch`; inyección del calculador de resultado (Fase 2 lo implementa); reglas de reparto determinista, robo, comodines, topes/banca/lastre, soltar/conservar, avance de fases e invariante de acción válida. Comentarios `TODO ADK` en los eventos de IA.
- `tests/rumbo/GameEngine.test.ts`: tests `node:test` (topes, banca/lastre, comodines, soltar/conservar, fases, determinismo, sin callejón sin salida).
- `tsconfig.tests.json`: tipado de tests con `node:test` sin mezclar tipos Node en la app.

### Archivos modificados
- `package.json`: script `test` (`node --test tests/rumbo/*.test.ts`).
- `docs/DECISIONES.md`: sección nueva con supuestos (a)(b)(c), valores por defecto de las preguntas abiertas y decisión de aislar el módulo.
- Este plan: outcome de la fase.

### Fuera de alcance en esta fase
UI, combos reales, simulador, API HTTP, IA real, reporte nuevo. No se tocan `src/screens/*`, `src/components/*`, CSV ni estilos.

## Detalle de la Fase 2

### Archivos nuevos
- `src/lib/rumbo/combos.ts`: detectores puros de combos por ronda sobre cartas activas (banca/lastre excluidos), con bonos planos por carta y multiplicadores por mano. `decision_propia` solo si la señal está confirmada.
- `src/lib/rumbo/puntaje.ts`: `crearCalculadorRumbo({ desglose? })` implementa `fichas × multiplicador` con redondeo a 1 decimal y `explicacionScore` por carta (`fichas`, `detalle`, `combos`). `calcularResultadoRumbo` es la instancia por defecto con el `Desglose` real del CSV.
- `tests/rumbo/puntaje.test.ts`: 6 tests (tabla R1/R2/R3, banca, lastre en ambos modos, integración con `GameEngine` y determinismo por semilla).

### Archivos modificados
- `docs/DECISIONES.md`: sección 13 con fórmula, redondeo, tabla esperada derivada y verificación.
- Este plan: estado y outcome de la fase.

### Tabla esperada (resumen)
R1 `35` (fichas 10/10/5) · R2 `46.5` (15/12/9/3) · R3 `63.4` sin señal y `73.9` con `decision_propia` (20/13.2/3.6) · banca `35` · lastre `61.5` (reducir) y `71.1` (restar). Detalle y atributos del fixture en `docs/DECISIONES.md` §13.

### Fuera de alcance en esta fase
Simulador/calibración de metas (Fase 3), API (Fase 4), UI (Fase 5), IA real (Fase 6).

## Detalle de la Fase 3

### Archivos nuevos
- `scripts/simulate.ts`: simulador con 3 bots (Aleatorio, Voraz, Óptimo), N partidas por perfil P01–P10, métricas de aprobación/score medio/cuantiles/combos. CLI: `npm run simulate -- --n 2000 --metas 65,55,58 --semilla 20261201 [--bots voraz,optimo] [--perfiles P01,P02]`.
- `tests/rumbo/simulador.test.ts`: determinismo por semilla, métricas acotadas, respuesta a metas extremas y formato del reporte.

### Archivos modificados
- `rumbo.config.ts`: metas 65/55/58 (calibradas).
- `package.json`: script `simulate`.
- `docs/DECISIONES.md`: sección 14 con tabla final y desviaciones.
- Este plan: estado y outcome de la fase.

### Definición de bots
- **Aleatorio**: elige acciones legales de juego al azar (robo, descarte, catálogo, reorden); no usa consejo/chat/señales; al soltar decide al azar entre soltar y conservar.
- **Voraz**: mejora la mano por el score inmediato de la ronda; evalúa reorden y pares descarte+catálogo (3 mejores cartas del catálogo por desglose); sigue la sugerencia del motor al soltar.
- **Óptimo**: misma mejora local con las 8 mejores del catálogo y más pasos; al soltar elige la carta que maximiza el score de la ronda siguiente.
- Ningún bot usa la Carta IA: las señales confirmadas son una decisión del jugador y no una palanca de calibración.

## Order and dependencies
Fase 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. El calculador de resultado se inyecta en Fase 1 y se implementa en Fase 2; las fases 2 y 3 son secuenciales. Dentro de la Fase 1: config → tipos → motor → tests.

## Rollback / safety
- Módulo nuevo: borrar `src/lib/rumbo/` y revertir el script/tests si una celda falla; el motor V2 queda intacto.
- No se sobreescriben CSV, assets ni estado persistido (`rumbo.partida.v2` sigue siendo usado por la UI actual).
- Cada fase se cierra solo con evidencia de comandos ejecutados.

## Adaptation log
- 2026-12-01: El usuario pide aplicar `PROMPT_RUMBO_DINAMICA.md` con interfaz responsive y costura ADK, y autoriza empezar. Se mantiene el repo Vite real en vez del monorepo descrito en el prompt; se usa `node:test` por no contar con Vitest.
- 2026-12-01: Revisión independiente (devloq) encontró 7 fallos de lógica reproducibles. Se corrigieron dentro de la Fase 1 sin cambiar el alcance: decisión obligatoria antes de avanzar, guards compartidos, PRNG separado, lastre independiente del orden, `finales` robustos, cierre idempotente y señales acotadas a fase. Tests ampliados de 11 a 18.
- 2026-12-01: Los valores esperados escritos antes de implementar la Fase 2 eran incompatibles con la fórmula del §2 del prompt (mismo `C02` no podía dar 12 fichas y ser «doble cumplimiento» con pesos 0.4/0.6; `C01`/`C02` tenían atributos idénticos). Se corrigió el fixture de tests y se derivó la tabla desde la fórmula, documentándola en `DECISIONES.md` §13. No se relajaron condiciones de combos ni se cambió la fórmula para encajar los números.
- 2026-12-01: El usuario pidió mover el backend a `backend/` antes de la Fase 5. Se reubicaron los 6 archivos de API/HTTP/loader, se actualizaron imports, `npm run api`, `tsconfig.node.json` y la documentación. Verificado: 33/33 tests, build, lint y smoke HTTP 200/201. El dominio sigue en `src/lib/rumbo/`.
- 2026-12-01: La calibración reveló que los objetivos del §8 (Voraz ≥85 %, Aleatorio ≤35 %, Óptimo ≈100 % **por ronda**) son inalcanzables a la vez con la fórmula del §2 y los perfiles P01–P10: P10 tiene afinidad 0 en R1 (score 0), P08 solo 23.8, y Aleatorio alcanza p90 = 93.1 en R3. Se probó además quitar comodines al bot Aleatorio y empeoró la separación. El usuario eligió **aceptar la desviación documentada**: se fijan metas 65/55/58, se conserva la fórmula de Fase 2 y se explica la causa en `DECISIONES.md` §14.
- 2026-12-01: Fase 5 ejecutada sobre la Fase 4. Se añade la ruta aislada `#/rumbo`, el proxy `/api`, el tablero, la animación de score, el modal de soltar, la Carta IA mock y el reporte simple; la app V2 no se modifica. Verificación con Chromium real a 360×780 y `playwright-core` temporal (no queda en `package.json`).

## Outcome (Fase 1)
- **Archivos nuevos**: `src/lib/rumbo/{rumbo.config.ts,types.ts,GameEngine.ts}`, `tests/rumbo/GameEngine.test.ts`, `tsconfig.tests.json`.
- **Modificados**: `package.json` (`npm test`), `tsconfig.json` (referencia a tests), `docs/DECISIONES.md` (sección 12), este plan.
- **Verificado**: `npm test` 18/18, `npm run build` OK, `npm run lint` OK, `node scripts/verify-engine.ts` 96/96 (sin regresión del motor V2).
- **Notas**: calculador de score inyectado (pendiente Fase 2); metas provisionales 60/90/125 (pendiente Fase 3); UI intacta (Fase 5); `TODO ADK` en los eventos de IA.
- **No verificado**: integración con backend/LLM real, UI y e2e (fases posteriores). `strict: true` en tsconfig queda diferido.

## Outcome (Fase 2)
- **Archivos nuevos**: `src/lib/rumbo/{combos.ts,puntaje.ts}`, `tests/rumbo/puntaje.test.ts`.
- **Modificados**: `docs/DECISIONES.md` (sección 13), este plan. Motor V2, UI y CSV intactos.
- **Verificado**: `npm test` 24/24, `npm run build` OK, `npm run lint` OK, `node scripts/verify-engine.ts` 96/96.
- **Notas**: la tabla esperada se derivó de la fórmula del §2 (7 casos); redondeo a 1 decimal por ficha y score; `decision_propia` solo cuenta si está confirmada. Metas 60/90/125 siguen provisionales hasta la Fase 3.
- **No verificado** al cierre de la Fase 2: calibración de metas (hecha en Fase 3), API, UI y e2e. El reporte sigue siendo el de la V2 hasta la Fase 8.

## Outcome (Fase 3)
- **Archivos nuevos**: `scripts/simulate.ts`, `tests/rumbo/simulador.test.ts`.
- **Modificados**: `src/lib/rumbo/rumbo.config.ts` (metas 65/55/58), `package.json` (`npm run simulate`), `docs/DECISIONES.md` (§14), este plan.
- **Verificado**: `npm test` 27/27, `npm run build` OK, `npm run lint` OK, `node scripts/verify-engine.ts` 96/96, `npm run simulate -- --n 2000` completado con semilla 20261201.
- **Tabla final**: Aleatorio 4.1/27.5/48.6 %, Voraz 80/80/90 %, Óptimo 80/80/90 % (R1/R2/R3). Detalle, cuantiles y combos en `DECISIONES.md` §14.
- **Desviación aceptada**: los objetivos Voraz ≥85 %, Aleatorio ≤35 % y Óptimo ≈100 % por ronda son inalcanzables a la vez con la fórmula verificada y P01–P10 (P10 afinidad 0 en R1, P08 23.8; Aleatorio p90 93.1 en R3). El usuario eligió documentar la desviación antes que cambiar la fórmula o excluir perfiles.
- **No verificado al cierre de la Fase 3**: API (hecha en Fase 4), UI (Fase 5), IA real (Fase 6) y e2e (Fase 8).

## Detalle de la Fase 4

### Archivos nuevos
- `backend/api/contratos.ts`: schemas zod cerrados (`strictObject`) para las 9 rutas del prompt + crear/obtener partida, catálogo, perfiles y cerrar; schemas de salida de IA.
- `backend/api/servicio.ts`: `crearServicioRumbo` transport-agnóstico, repositorio en memoria, errores `{codigo, mensaje}` y `GameEngine` como única fuente de verdad (devuelve partida + acciones válidas).
- `backend/api/ia.ts`: `ProveedorIA` con plantilla determinista `mock` y `TODO ADK`; la salida se valida con zod y no puntúa.
- `backend/api/servidor-http.ts`: adaptador `node:http` delgado (JSON, 64 KiB máx., `cache-control: no-store`).
- `backend/api/servidor.ts`: arranque con `PORT` (por defecto 3001); `npm run api`.
- `backend/datos.ts`: loader compartido de los CSV reales.
- `tests/rumbo/api.test.ts`: 6 tests (validación zod/errores, flujo P09, comodines, IA sin puntuación, determinismo y HTTP real con `fetch`).
- `docs/API.md`: contrato completo, ejemplos `curl`, tabla de errores y límites de la fase.

### Archivos modificados
- `scripts/simulate.ts`: usa el loader compartido; mismo comportamiento y CLI.
- `package.json`: script `api` y dependencia `zod@^4.6.7`.
- `package-lock.json`: actualizado por `npm install zod`.
- `docs/DECISIONES.md`: sección 15.
- Este plan: estado y outcome de la fase.

### Fuera de alcance en esta fase
IA real y validador anti-alucinación (Fase 6), UI (Fase 5), responsive/teclado (Fase 7), e2e y persistencia (Fase 8). El front V2 sigue con su estado local.

## Outcome (Fase 4)
- **Verificado**: `npm test` 33/33, `npm run build` OK, `npm run lint` OK, `node scripts/verify-engine.ts` 96/96, smoke `npm run api` + `curl` (perfiles, validación y creación de partida).
- **Rutas**: 9 del prompt + 5 de soporte (`POST /api/partidas`, `GET /api/partidas/:id`, `GET /api/catalogo`, `GET /api/perfiles`, `POST /api/partidas/:id/cerrar`). Todas con zod y errores `{codigo, mensaje}`.
- **Desviación documentada**: no existía backend; se añade uno Node mínimo con handler transport-agnóstico en vez de asumir una API Fastify previa. Se instala zod porque el prompt lo exige.
- **No verificado**: UI (Fase 5), IA real (Fase 6), tablet/PC (Fase 7) y e2e (Fase 8).

## Detalle de la Fase 5 (en progreso)

### Goal
Pantalla jugable de RUMBO en móvil (360×780) que consume exclusivamente la API: tablero con meta/score, mano en abanico con estados, mazo, comodines, reorden, resultado animado, modal de soltar y reporte simple. La app V2 y las reglas del motor quedan intactas.

### Success criteria
- Ruta `/rumbo` accesible desde Inicio; setup con perfil (P09 por defecto para la verificación) y semilla opcional.
- El front solo envía comandos a `/api/...`; la partida y las acciones válidas vienen del servidor.
- Jugar ronda muestra fichas por carta de izquierda a derecha, combos con multiplicador, conteo hasta el total y comparación con la meta; `prefers-reduced-motion` respetado.
- Modal de soltar ofrece sugerir/soltar/conservar/elegir otra; la carta conservada se ve como lastre (ancla + 25 %).
- Reporte simple con score por ronda vs meta, combos y conservadas; sin cadena "gratis".
- Verificado: `npm test`, `npm run build`, `npm run lint`, regresión V2 y flujo P09 en navegador a 360×780.

### Constraints and risks
- Sin Zustand ni librería de drag: se usa un hook con `fetch` y botones ◀▶ como alternativa accesible al reorden (el drag queda para Fase 7).
- La API no tenía ruta de reorden aunque el motor sí tiene el evento: se añade una ruta zod nueva (necesaria para que el servidor siga siendo fuente de verdad).
- El backend debe estar arrancado (`npm run api`); la UI muestra un aviso claro si no responde.
- La IA real y las señales se dejan para Fase 6; aquí solo se consume el consejo mock y el chat de la API.

### Cells
| # | Purpose | Owner | Inputs | Acceptance check | Status |
|---|---|---|---|---|---|
| 5.1 | Ruta API `reordenar` + test | Ultron | `EventoRumbo.REORDENAR` | `npm test` 34/34; body zod cerrado | done |
| 5.2 | Cliente API + hook `useRumbo` + proxy Vite + ruta `/rumbo` y entrada en Inicio | Ultron | API Fase 4 | Sin lógica de reglas en el front; error visible si API caída | done |
| 5.3 | Tablero: barra score, mano con estados y reorden, mazo, comodines, catálogo | Ultron | 5.2 | Controles deshabilitados según `acciones` | done |
| 5.4 | Resultado animado, modal de soltar, Carta IA mock y reporte simple | Ultron | 5.3 | Flujo P09 completo; lastre visible | done |
| 5.5 | Estilos móvil primero y verificación en navegador 360×780 | Ultron | 5.4 | build/lint/tests + e2e manual P09 | done |

### Rollback
Los cambios son aditivos: nueva ruta, nuevo cliente/hook, nuevos componentes y estilos, más una entrada en Inicio y una ruta hash. Si una celda falla, se revierte ese archivo; V2 no se toca.

## Outcome (Fase 5)
- **Archivos nuevos**: `src/screens/Rumbo.tsx`, `src/components/rumbo/{BarraScore,ManoAbanico,ComodinesPanel,ResultadoRonda,ModalSoltar,CartaIA,CatalogoComodin,DescarteComodin,TableroRumbo,ReporteRumbo}.tsx`, `src/styles/rumbo.css`.
- **Modificados**: `vite.config.ts` (proxy `/api`), `src/App.tsx` (ruta y estilos), `src/screens/Inicio.tsx` (entrada a `#/rumbo`), `src/state/useHashRoute.ts` (ruta `/rumbo`), `src/state/useRumbo.ts` (`ejecutar` devuelve la respuesta, `reiniciar`, tipos de consejo/chat), `docs/DECISIONES.md` (§16), este plan.
- **Verificado**: `npm test` 34/34, `npm run build` OK, `npm run lint` OK (0 warnings), `node scripts/verify-engine.ts` 96/96 y recorrido P09 completo en Chromium 360×780: setup → 5 cartas → consejo/chat → catálogo (+1) → descarte (−1) → reorden → R1 resultado + modal soltar → R2 (tope 4) → R3 (tope 3) → reporte con 3 caminos; sin errores de consola. También se verificó "No, conservarla" con la carta en lastre (ancla + 25 %).
- **Notas**: la IA sigue en mock (la sección de señales solo aparece con propuestas de la Fase 6); el reorden es por botones ◀/▶; la meta en ajuste se muestra desde `RUMBO_CONFIG` sin calcular score. El aviso de API caída incluye el comando `npm run api`.
- **No verificado**: IA real/anti-alucinación (Fase 6), tablet/PC 3 zonas y teclado completo (Fase 7), Playwright e2e y README (Fase 8).
