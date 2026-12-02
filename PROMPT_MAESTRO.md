# PROMPT MAESTRO — Construir la app web "Manantial" (React + TypeScript)

> Copia todo este archivo como primer mensaje a tu agente de código (OpenCode / Claude Code / Cursor).
> Adjunta también: `especificacion-manantial.md` (la especificación de diseño y motor de reglas), `DESIGN.md`, la carpeta `assets/`, y los CSV `manantial-perfiles.csv` y `manantial-carreras.csv`.

---

## ROL
Eres un **ingeniero full-stack senior** (React + TypeScript + Node). Vas a construir **Manantial**: una app web *mobile-first* de orientación vocacional con mecánica de cartas (estilo *Balatro* + *swipe*). Trabajas **por fases**, con commits pequeños, tests y sin inventar requisitos.

## FUENTES DE VERDAD (en orden de prioridad)
1. `especificacion-manantial.md` → reglas del juego, fórmula de puntaje, guardrails de IA, reporte final.
2. `manantial-carreras.csv` y `manantial-perfiles.csv` → **único origen de datos**. No hardcodear carreras.
3. `DESIGN.md` + `assets/` → estilo, tokens, componentes visuales, motion.
Si algo se contradice o falta: **no improvises en silencio**; elige la opción más simple, documéntala en `docs/DECISIONES.md` y continúa.

## REGLAS INNEGOCIABLES
1. **Motor determinista**: ranking, filtros y puntajes se calculan **solo en código** sobre los CSV. La IA nunca calcula ni inventa datos.
2. **Cero limitación arbitraria**: nunca bloquear al estudiante de elegir una carta; solo mostrar etiquetas objetivas.
3. **"Opción pública disponible · Requiere examen de admisión"** es la etiqueta literal cuando `pension_min == 0`; **nunca** escribir "gratis".
4. **IA solo en 3 puntos de borde** (mapeo de texto libre → etiquetas, explicación "por qué", carta para la familia) con **JSON cerrado de entrada**, **validador anti-alucinación** y **fallback determinista por plantilla**.
5. La API key del LLM vive **solo en el backend** (`.env`), nunca en el cliente.
6. El Reporte Familiar es sobrio y usa solo datos del CSV; incluye el aviso de transparencia de datos.

---

## STACK
**Monorepo (pnpm workspaces):**
```
manantial/
├─ apps/
│  ├─ web/        # React 18 + Vite + TypeScript + Framer Motion + Zustand + TanStack Query + CSS Modules/Tailwind (tokens de DESIGN.md)
│  └─ api/        # Node 20 + Fastify + TypeScript + zod + csv-parse + pino
├─ packages/
│  └─ shared/     # Tipos y esquemas zod compartidos (Carrera, Perfil, Puntaje, Partida, ReporteFamiliar)
├─ data/          # manantial-carreras.csv, manantial-perfiles.csv
├─ assets/        # SVGs entregados (cards, ui, areas)
├─ docs/          # DECISIONES.md, API.md
└─ README.md
```
Testing: **Vitest** (unit/API) + **Playwright** (1 flujo e2e móvil). Lint: ESLint + Prettier. Node strict TS (`"strict": true`).
Persistencia: **en memoria + `localStorage`** en el cliente (la partida se puede reanudar). Sin base de datos obligatoria; dejar una interfaz `GameRepository` para cambiarla luego.
IA: interfaz `LlmProvider` (implementación Anthropic por defecto, intercambiable; modo `MOCK` sin red para tests/demo).

---

## MODELO DE DATOS (`packages/shared`)
```ts
export type Nota = 'AD' | 'A' | 'B' | 'C';
export interface Carrera {
  id: string; nombre: string; tipo: 'Carrera universitaria' | 'Carrera técnica'; area: string;
  duracion_anios: number; pension_min: number; pension_max: number;   // *_soles_ref
  requisitos: string[]; cursos_relacionados: string[]; intereses_afines: string[]; salidas_laborales: string[];
}
export interface Perfil {
  id: string; nombre: string; edad: number;
  notas: Record<'matematica'|'comunicacion'|'ciencia_tecnologia'|'ciencias_sociales'|'arte_cultura'|'educacion_fisica', Nota>;
  intereses: string[]; preferencia: string; presupuesto: number; preocupacion: string;
}
export interface Desglose { intereses:number; academico:number; presupuesto:number; preferencia:number; total:number; // total /12
  alertas: Alerta[]; etiquetas: string[]; }
export type Alerta = { codigo:'REFORZAR_CURSO'|'FUERA_PRESUPUESTO'|'BRECHA_MODERADA'|'PUBLICA_EXAMEN'|'PREFERENCIA_CONTRADICE'; texto:string; severidad:'info'|'ambar'|'rojo' };
```
- Parseo CSV **tolerante**: separadores `;` o `,` dentro de celdas multivalor, `trim`, normalización de tildes para comparar (`normalize('NFD')`), validación con zod y **error claro** si falta una columna.
- Mapeo de cursos del CSV (`Matemática`, `Ciencia y Tecnología`, `Comunicación`, `Ciencias Sociales`, `Arte y Cultura`, `Educación Física`) → claves de `notas`. Cualquier curso sin mapeo se ignora y se registra warning.

---

## MOTOR DE PUNTAJE (`apps/api/src/engine/score.ts`) — puro, sin I/O
Implementa **exactamente** la fórmula de 12 puntos de la especificación:
- **Intereses (máx 4):** ≥2 etiquetas coincidentes o (área + interés directo) = 4.0 · 1 etiqueta = 2.5 · misma macro-área sin etiqueta = 1.0 · nada = 0.
- **Académico (máx 3):** `AD=3.0, A=2.25, B=1.5, C=0.5`; promedio solo de los cursos de `cursos_relacionados`. Nota `C` en un curso relacionado → alerta `REFORZAR_CURSO` ("Requiere reforzar X"). Sin cursos mapeables → 1.5 (neutro) y registrar decisión.
- **Presupuesto (máx 3)**, evaluar **en este orden** (documentarlo):
  1. `B >= Cmax` → 3.0
  2. `Cmin == 0` (y `B < Cmax`) → 2.0 + alerta `PUBLICA_EXAMEN` con texto literal
  3. `Cmin <= B < Cmax` → 2.5
  4. `0 < Cmin − B <= 250` → 1.0 + alerta `BRECHA_MODERADA`
  5. `Cmin − B > 250` → 0.0 + alerta `FUERA_PRESUPUESTO` con el monto exacto de la brecha ("Supera tu presupuesto actual por S/ N")
- **Preferencia (máx 2):** coincidencia directa 2.0 · parcial/abierta 1.0 · contradicción 0.0 (ej. "corta/trabajar pronto" vs 6–7 años). Define un diccionario de preferencias→reglas en `preferencias.ts`.
- Devuelve `Desglose` con redondeo a 1 decimal solo al **presentar** (calcular con precisión completa).
- Debe ser **idempotente y determinista**: mismo input → mismo output.

### Tests obligatorios (Vitest)
- Casos de la spec: ejemplo académico `(3.0+2.25)/2 = 2.63`; bordes del presupuesto (`B = Cmin`, `B = Cmax`, brecha 250 y 251).
- **P08**: *Medicina* ≈ 4.0/12 vs *Derecho* ≈ 9.0/12 en el mismo perfil → ambos comparables lado a lado (si el CSV real da otros valores, ajusta el perfil de prueba, no la fórmula).
- **P09 (S/ 300)**: debe destacar las carreras con `pension_min == 0` (la spec dice 33; **verifica contra el CSV real** y reporta el número real en `docs/DECISIONES.md`).
- **P10 (Música)**: detecta que no existe en catálogo → aviso honesto + 3 cartas de exploración, **sin ranking forzado**.
- Propiedad: el puntaje total siempre ∈ [0, 12].

---

## MÁQUINA DE ESTADOS DE LA PARTIDA (`GameEngine`, puro y testeable)
Fases: `ONBOARDING → SWIPE → RONDA1 → RONDA2 → RONDA3 → REPORTE`.
- **SWIPE**: secuencia ágil de cartas con info **no numérica** (nombre, área, intereses_afines, salidas_laborales). Derecha = a mano (máx 5; al llegar a 5 termina la fase), izquierda = descarte. El orden del mazo es **semilla-determinista** (`seed` en la partida) para poder reproducir/depurar.
- **RONDA1**: revela `cursos_relacionados`; aplica `P_academico` (verde = sinergia, ámbar = reforzar). Permite descartar hasta **2** cartas y reponerlas.
- **RONDA2**: micro-reto **"Adivina antes de ver"** (slider de pensión mínima y años de una carta destacada) → se guarda la estimación, se revela el dato real y la diferencia. Luego aplica `P_presupuesto` + `P_preferencia`; tinte rojo con monto exacto.
- **RONDA3**: revela `requisitos`; el jugador elige **exactamente 3 caminos finales**.
- **Fichas de cambio: 3 por partida.** Dos modos:
  - *Robo al azar*: 1 carta aleatoria del mazo restante (priorizar `pension_min <= presupuesto`).
  - *Rescate dirigido*: abrir pila de descarte y **escoger manualmente** una carta (mínimo 1 garantizado en la partida).
- **Red de seguridad**: si hay **≥ 2 cartas en rojo/ámbar** en R2/R3, o el jugador lo pide, habilitar **"Explorar todo el catálogo (40)"**: lista completa ordenada por puntaje, con buscador, para añadir **cualquier** carta a la mano final.
- Ninguna transición bloquea al jugador: siempre existe una acción válida (probar con test de "no hay estado sin salida").

---

## BACKEND — API REST (Fastify + zod) `apps/api`
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/catalogo` | 40 carreras (sin puntaje) |
| GET | `/api/perfiles` / `/api/perfiles/:id` | Perfiles demo (P01…P10) |
| POST | `/api/partidas` | Crea partida `{perfil | perfilCustom}` → `{partidaId, seed}` |
| GET | `/api/partidas/:id` | Estado completo |
| POST | `/api/partidas/:id/swipe` | `{carreraId, accion:'conservar'|'descartar'}` |
| POST | `/api/partidas/:id/avanzar` | Pasa de ronda (revela la columna correspondiente) |
| POST | `/api/partidas/:id/descartar` · `/robar` · `/rescatar` | Acciones de mano y fichas |
| POST | `/api/partidas/:id/prediccion` | Guarda estimación y devuelve dato real + diferencia |
| GET | `/api/partidas/:id/ranking` | Catálogo completo con `Desglose` |
| POST | `/api/partidas/:id/elegir` | Fija los 3 caminos finales |
| POST | `/api/ia/mapear-intereses` | Texto libre → etiquetas del CSV (**requiere confirmación del usuario**) |
| POST | `/api/ia/explicar` | "Por qué" 2–3 líneas por carta (con validador) |
| GET | `/api/partidas/:id/reporte` | Reporte familiar (JSON + texto WhatsApp) |
- Validación de **todas** las entradas con zod; errores con formato `{codigo, mensaje}`.
- Rate limit en `/api/ia/*`, CORS restringido, `helmet`, logs con pino (sin datos personales).
- Estado de partida en memoria con TTL; `GameRepository` abstracto.

## CAPA DE IA (`apps/api/src/ai`)
- `LlmProvider.generate({system, json})` → texto. Variable `LLM_MODE=live|mock`.
- **Prompt del sistema** (guardar en `prompts/*.md`): "Solo puedes usar los datos del JSON recibido. Prohibido citar sueldos, ciudades, universidades o cifras no presentes. 2–3 líneas, tono cercano y sin juicios. Responde solo texto/JSON según se indica."
- **Validador anti-alucinación (`validateAiText`)**: extrae números, requisitos y salidas laborales del texto de la IA y exige que existan **literalmente** en la fila del CSV (o en el perfil). Si falla → 1 reintento → **plantilla determinista** (`templates/explicacion.ts`). Test con un texto que mencione "S/ 5,000 de sueldo" que debe **rechazarse**.
- **Mapeo de intereses**: la salida se restringe a un enum de etiquetas existentes (`intereses_afines` únicos del CSV); si no hay match → "No encontré eso en el catálogo" (caso P10).
- **Carta para mi familia**: responde a `preocupacion` usando solo las 3 cartas elegidas; incluir el bloque de transparencia de datos.

## FRONTEND — `apps/web`
Pantallas/rutas: `/` (inicio + elegir perfil demo o crear el propio) → `/swipe` → `/mano` (Rondas 1–3 en la misma vista con barra de ronda) → `/catalogo` → `/reporte`.
Componentes clave (seguir `DESIGN.md`):
`<Carta/>` (estados: dorso, frente, franjas reveladas, alertas), `<Mano/>` (abanico táctil), `<PilaDescarte/>`, `<Mazo/>`, `<FichasCambio/>`, `<BarraRonda/>`, `<SwipeDeck/>` (gestos con Framer Motion + botones de respaldo), `<AdivinaAntesDeVer/>` (slider), `<BottomSheetDetalle/>`, `<CatalogoCompleto/>` (búsqueda + orden por puntaje), `<ReporteFamilia/>` (+ botón WhatsApp `https://wa.me/?text=`).
- Estado con **Zustand** + TanStack Query contra la API; **optimistic UI** solo en swipe.
- Accesibilidad: foco visible, roles ARIA, alternativa por botones a todo gesto, `prefers-reduced-motion`.
- Rendimiento: lazy de rutas, SVG de cartas por `<img>` con `loading="lazy"`; objetivo Lighthouse móvil ≥ 90.
- Los datos dinámicos (pensión, cursos, requisitos, alertas, puntaje) se renderizan en HTML **sobre** el arte base de `assets/cards/Cxx.svg`; cruzar por `careers-index.json` (nombre → archivo).

## REPORTE FAMILIAR
Generar **exactamente** el formato del bloque de la sección 7 de la especificación (texto plano para WhatsApp) **y** su versión visual en pantalla. Cada línea de datos sale del CSV; la nota sobre la `preocupacion` pasa por el validador. Botones: *Copiar*, *Compartir por WhatsApp*, *Volver a explorar*.

---

## PLAN DE TRABAJO (haz una fase, muestra evidencia y espera mi "continúa")
1. **Scaffold**: monorepo, tsconfig strict, lint, CI local (`pnpm test`), carga/validación de CSV + tests de parseo.
2. **Motor de puntaje + tests** (P08/P09/P10 incluidos). *Entregable: `pnpm test` verde con tabla de puntajes de un perfil.*
3. **GameEngine** (fases, fichas, red de seguridad) + tests de "sin callejón sin salida".
4. **API REST** con zod y `docs/API.md`.
5. **Frontend base**: tokens de `DESIGN.md`, `<Carta/>`, SwipeDeck, Mano, flujo completo contra la API **sin IA** (usando plantillas).
6. **Capa IA** (mock primero, luego live) + validador + confirmación de etiquetas.
7. **Reporte familiar** + compartir por WhatsApp.
8. **Pulido**: motion, accesibilidad, Playwright e2e móvil (perfil P09 de principio a fin), README con capturas.

## CRITERIOS DE ACEPTACIÓN
- [ ] Una partida completa en móvil (360×780) en < 5 min con el perfil demo P09.
- [ ] Mismo perfil + misma `seed` ⇒ mismo mazo y mismos puntajes (determinismo).
- [ ] Ninguna cadena "gratis" en el código ni la UI (test de grep).
- [ ] El validador rechaza datos externos en textos de IA y cae a plantilla.
- [ ] `LLM_MODE=mock` permite correr toda la app **sin internet ni API key**.
- [ ] El Reporte coincide con el formato de la spec y no contiene datos fuera del CSV.
- [ ] Todo el catálogo (40) es alcanzable desde "Explorar todo el catálogo".
- [ ] `pnpm test` y `pnpm e2e` pasan; sin `any` implícitos.

## CÓMO RESPONDER
En cada fase: (1) lista de archivos creados/modificados, (2) cómo ejecutar y probar, (3) decisiones tomadas y supuestos (también en `docs/DECISIONES.md`), (4) qué falta. **No avances a la siguiente fase sin mi confirmación.** Comienza ahora con la **Fase 1**.
