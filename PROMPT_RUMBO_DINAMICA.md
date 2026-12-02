# PROMPT MAESTRO — Dinámica de juego "RUMBO" (rondas, descarte, comodines, IA) + UI responsive

> Úsalo **encima** del proyecto ya iniciado con `PROMPT_MAESTRO.md`. Adjunta: este archivo, `especificacion-manantial.md`, `DESIGN.md`, `assets/`, los CSV y los bocetos `Rumbo.pdf`.
> **Precedencia:** en todo lo que sea *flujo del juego* (fases, rondas, descarte, comodines), **este archivo reemplaza** las secciones 4 y 5 de la especificación. La **fórmula de 12 puntos**, los **guardrails de IA** y el **reporte familiar** de la especificación siguen vigentes.

---

## ROL
Eres un ingeniero full-stack senior (React + TypeScript + Node) y *game designer* de sistemas tipo **Balatro** (fichas × multiplicador, metas por ronda, comodines). Implementas la dinámica **RUMBO** a partir de los bocetos del autor, sin inventar mecánicas fuera de lo descrito; donde algo sea ambiguo, aplica el **supuesto marcado** en este archivo, déjalo en `docs/DECISIONES.md` y hazlo **configurable**.

## IDEA EN UNA FRASE
El estudiante recibe una **mano de carreras** y debe llegar a **3 caminos finales** a través de **3 rondas**. Cada ronda tiene una **meta de score** más alta; el score premia lo que cada ronda evalúa (vocación → viabilidad → contexto) y las **combinaciones que se complementan**. Entre rondas **suelta una carta** (se le sugiere la menos compatible; si se niega, la conserva pero aporta poco). Tiene **comodines** (descarte/cambio y elección libre de catálogo), un **mazo** para robar al azar y una **Carta IA** que habla y aconseja.

---

## 1. REGLAS DEL JUEGO (fuente: bocetos)

### 1.1 Recursos y límites
| Recurso | Regla |
|---|---|
| Mano inicial | **5 cartas** (el boceto las numera 1–5) |
| Tope de mano en Ronda 1 | **6 o 7** (config `handBuildMax`, por defecto **7**) mediante robos |
| Cartas que puntúan | R1: **5** · R2: **4** · R3: **3** (`scoringSlots`) |
| Tope al entrar a R2 / R3 | **4** / **3** cartas; lo que exceda es **lastre** (ver 1.4) |
| Comodín de **descarte/cambio** | **2** por partida: la carta sale de la mano y **vuelve al mazo** (+1 mazo, −1 mano); opcionalmente se roba otra al azar |
| Comodín de **elección libre** | **2** por partida: el jugador **elige cualquier carta del catálogo (40)** y la incorpora a su mano |
| **Mazo** (cartas restantes) | Clic = **+1 carta al azar** a la mano (−1 mazo), respetando `handBuildMax` |
| **Carta IA** | Abre "check de decisión": botones **Hablar** (chat) y **Consejo** (ver §5) |
| Soltar 1 carta por ronda | Al pasar de R1→R2 y R2→R3 (ver 1.3) |

> **Supuestos (marcarlos en `docs/DECISIONES.md`):** (a) el descarte **vuelve al mazo** (como indica "+1 Deck, −1 Mano" en el boceto) y **no** existe una pila de descarte separada; el "rescate dirigido" de la spec se cubre con el comodín de elección libre; (b) el robo desde el mazo **no gasta comodín** pero está limitado por `handBuildMax`; (c) en R1 las cartas por encima de 5 son **banca** (no puntúan ni penalizan) para que el jugador pueda reunir opciones antes de recortar.

### 1.2 Estructura de cada ronda
```
AJUSTE (robar, comodines, hablar con la IA)  →  JUGAR (el motor calcula el score)
   →  RESULTADO (¿alcanzó la meta?)  →  SOLTAR 1 carta (sugerida: la de menor compatibilidad)  →  siguiente ronda
```
| Ronda | Qué se evalúa (boceto) | Cartas | Meta | Combos que dan más puntos |
|---|---|---|---|---|
| **R1 – Vocación** | **Interés/vocación**; cartas con interés suman más | 5 (banca hasta 7) | **60** (inicial) | Carreras que **se complementan** |
| **R2 – Viabilidad** | **Presupuesto + interés**; más bono mientras más cumpla ambos (el presupuesto pesa más, el interés también bonifica) | 4 máx. | más alta que R1 | Vocación + viabilidad |
| **R3 – Contexto** | **Contexto + presupuesto + interés**; más bono a cartas con contexto, los otros también pero menos | 3 máx. | más alta que R2 (conserva las de R2) | Cumplir los **tres** factores |

### 1.3 Soltar una carta (regla de la carta menos compatible)
1. Al cerrar la ronda el motor identifica la carta de **menor aporte** (menos fichas de esa ronda; desempate: menor puntaje total /12).
2. Modal **no bloqueante**: *"Te sugerimos soltar **[Carta]** (compatibilidad X). ¿La quitamos?"* → **[Sí, soltarla]** / **[No, conservarla]** / **[Elegir otra para soltar]**.
3. Si **no acepta**: **sigue en la mano**, pero pasa a ser **lastre** (aporta poco) y se le avisa cuánto cuesta (*"aportará solo el 25 % de sus fichas"*).
4. El jugador puede elegir soltar **otra** carta; el sistema solo **sugiere**, nunca impone.

### 1.4 Regla de penalización ("lastre")
- Toda carta **por encima del tope** de la ronda, o la **sugerida que el jugador se negó a soltar**, es **lastre**: aporta `lastreFactor` de sus fichas (por defecto **0.25**), **no participa en combos** y se marca con ícono de ancla.
- Configurable: `penalizacion: { modo: 'reducir' | 'restar', factor: 0.25, resta: 5 }` (por defecto `reducir`; `restar` descuenta puntos fijos por lastre — el boceto dice "aporta poco **o** penaliza").
- **No hay "game over"**: si no se alcanza la meta, `failPolicy = 'continue_with_flag'` → la partida sigue y el **reporte** lo dice con honestidad (*"No alcanzaste la meta de la Ronda 2"*). Alternativa configurable: `retry` (un reintento gastando un comodín).

---

## 2. MOTOR DE SCORE (estilo Balatro: fichas × multiplicador)
Reutiliza el `Desglose` de 12 puntos (`intereses` 0–4, `academico` 0–3, `presupuesto` 0–3, `preferencia` 0–2). Todo **100 % determinista**; la IA **nunca** calcula puntos.

```
fichas_carta(r)  = 10 · escala[r] · Σ ( peso_dimension · dimension_normalizada )
score_ronda      = ( Σ fichas_carta + Σ bonos_planos ) · ( 1 + Σ multiplicadores_combo ) − Σ restas_lastre
```
Valores **iniciales** (todos en `rumbo.config.ts`, a calibrar con el simulador de §8):

| Ronda | escala | Pesos por carta (normalizados a 0–1) | Meta inicial |
|---|---|---|---|
| R1 | ×1 | interés **1.0** (`P_int/4`) | **60** |
| R2 | ×1.5 | interés **0.4** + presupuesto **0.6** (`P_pres/3`) | ~**90** |
| R3 | ×2 | interés **0.3** + presupuesto **0.3** + contexto **0.4** (`ctx = (P_acad + P_pref)/5`) | ~**125** |

**Combos iniciales** (módulo `combos.ts`, cada combo = función pura `detect(mano, perfil) → {id, nombre, bonoPlano?, multiplicador?, cartas[]}`):
| Ronda | Combo | Condición | Efecto |
|---|---|---|---|
| R1 | **Misma pasión** | ≥2 cartas con `P_int ≥ 2.5` de la misma área | +0.25 mult |
| R1 | **Puente** | 1 técnica + 1 universitaria, ambas `P_int ≥ 2.5` | +0.15 mult |
| R1 | **Trío vocacional** | ≥3 cartas con `P_int ≥ 2.5` | +0.50 mult |
| R2 | **Doble cumplimiento** (por carta) | `P_int ≥ 2.5` y `P_pres ≥ 2.5` | +5 fichas planas × escala |
| R2 | **Mano viable** | todas las cartas con `P_pres ≥ 2.0` | +0.30 mult |
| R3 | **Triple cumplimiento** (por carta) | `P_int ≥ 2.5`, `P_pres ≥ 2.0`, `ctx ≥ 0.7` | +8 fichas planas × escala |
| R3 | **Decisión propia** | el jugador **confirmó** motivos propios en el chat IA (§5) | +0.20 mult |
| R3 | **Mano equilibrada** | ≥2 áreas distintas o ≥1 técnica y ≥1 universitaria | +0.20 mult |

Reglas del motor:
- Cada carta devuelve un **`explicacionScore`** estructurado (de dónde salen sus fichas, qué combo la afecta) para animar el conteo y para el reporte.
- Ningún combo ni regla **bloquea** una elección; solo suma o resta aporte, y siempre con etiqueta visible.
- Las alertas de la spec se mantienen (*Requiere reforzar Matemática*, *Supera tu presupuesto por S/ 400*, *Opción pública disponible · Requiere examen de admisión*; **nunca** "gratis").

---

## 3. MÁQUINA DE ESTADOS (`GameEngine`, puro y testeable)
```
SETUP → R1_AJUSTE → R1_RESULTADO → R1_SOLTAR → R2_AJUSTE → R2_RESULTADO → R2_SOLTAR → R3_AJUSTE → R3_RESULTADO → REPORTE
```
Eventos: `ROBAR`, `USAR_COMODIN_DESCARTE{cartaId, reponer?}`, `USAR_COMODIN_CATALOGO{cartaId}`, `REORDENAR`, `JUGAR_RONDA`, `SOLTAR{cartaId}|CONSERVAR{cartaId}`, `PEDIR_CONSEJO`, `ENVIAR_CHAT`, `CONFIRMAR_SENALES{ids}`, `SIGUIENTE`, `CERRAR`.
- **SETUP:** mapeo de intereses (IA con **confirmación por botones**), presupuesto, notas, preferencia y preocupación. **Reparto inicial determinista por semilla**: 3 cartas afines (top por `P_int`) + 2 de **exploración** (fuera de su área) para evitar la cámara de eco. *(Opcional, `ENABLE_SWIPE_INTRO`: usar el swipe de la spec como armado de la mano inicial.)*
- Invariante: **siempre existe una acción válida** (test de "sin callejón sin salida"). Si no quedan comodines ni mazo, el jugador aún puede **jugar la ronda** o **soltar**.
- **Ver catálogo completo (40)** en modo lectura está **siempre disponible** (principio "cero limitación"); incorporar cartas **a la mano** requiere comodín de elección libre. En el cierre (R3) el jugador puede **añadir al reporte cualquier carrera** como "explorada fuera de la mano" (sin puntaje de ronda, con su `Desglose /12` visible).

### Modelo (packages/shared)
```ts
type Ronda = 1 | 2 | 3;
interface CartaEnMano { carreraId: string; estado: 'activa' | 'banca' | 'lastre'; origen: 'inicial'|'robo'|'comodin_catalogo'; }
interface Comodines { descarte: number /*2*/; catalogo: number /*2*/; consejoIA: number /*por ronda*/; chatIA: number /*mensajes por ronda*/ }
interface ResultadoRonda { ronda: Ronda; meta: number; score: number; alcanzo: boolean; combos: ComboDetectado[]; porCarta: ExplicacionCarta[]; sugerenciaSoltar: string; }
interface Partida { id; seed; perfil; fase; ronda; mano: CartaEnMano[]; mazo: string[]; comodines: Comodines; resultados: ResultadoRonda[]; senalesContexto: SenalContexto[]; finales?: string[] /*3*/; }
```

---

## 4. CARTA IA (comodín) — "Hablar" y "Consejo"
Según el boceto: al tocar la **Carta IA** aparece el *check de decisión* con **Hablar** (abre el **chat** a la derecha en escritorio) y **Consejo** (tarjeta corta de la IA).
- **Consejo** (config: **1 por ronda**): 2–3 líneas con referencia a cartas concretas de la mano + `accionSugerida ∈ {mantener, considerar_soltar, explorar_catalogo, ninguna}` (solo una **sugerencia**, nunca ejecuta nada).
- **Hablar** (config: hasta **8 mensajes por ronda**): conversación breve para entender el **contexto** (familia, presión, estereotipos, miedos, expectativas). La IA **hace preguntas**, no emite veredictos.
- **R3 – evaluación de contexto:** la IA ayuda a detectar si la decisión viene de **presiones o estereotipos**, para que el jugador la considere. Pero **la IA no puntúa**. Mecanismo seguro:
  1. La IA devuelve **señales** en un **enum cerrado** con **cita literal** del estudiante: `decision_propia | presion_familiar | estereotipo_de_genero | estereotipo_de_prestigio | miedo_economico | sin_informacion`.
  2. El jugador **ve y confirma/corrige** cada señal con botones (*"Entendí que eliges Derecho por gusto propio. ¿Es correcto?"*).
  3. Solo las señales **confirmadas** entran al motor. **Nunca restan** puntos ni descartan carreras (coherente con P08 de la spec: sin juicios); únicamente pueden activar el combo **Decisión propia** y mostrar un aviso informativo.
- **Guardrails (iguales a la spec):** entrada = **JSON cerrado** generado por el código (mano, desglose, alertas, ronda, meta, mensajes del chat); salida validada con **zod**; **validador anti-alucinación** (todo número, requisito o salida laboral debe existir literalmente en el CSV; si no, regenerar 1 vez → **plantilla determinista**); sin sueldos/ciudades externas; no inferir género, salud, origen ni situación familiar que el jugador **no haya dicho**; tono cálido, sin culpar; minimizar datos (no enviar nombre completo ni datos innecesarios al proveedor) y **no persistir el chat** más allá de la partida (los usuarios pueden ser menores).
- Modo `LLM_MODE=mock`: respuestas deterministas por plantilla para demo/tests **sin red**.

---

## 5. INTERFAZ (bocetos → componentes) y adaptación a pantallas
### 5.1 Mapeo del boceto móvil
```
┌───────────────────────────────┐
│ RUMBO · Ronda 1       SCORE   │  Necesario: 60 │ Tuyo: — (barra de progreso)
│                               │
│     ╱1╲ ╱2╲ ╱3╲ ╱4╲ ╱5╲      │  MANO en abanico (slots numerados; vacíos = contorno)
│                               │
│ [Catálogo comodín 2/2] [Mazo n] [Carta IA] │
│ [Descartar/Cambiar 2/2]                    │
│                               [ JUGAR RONDA ]
└───────────────────────────────┘
```
- **Fila inferior (boceto):** izquierda dos botones apilados = **Escoger del catálogo** (comodín libre) y **Descartar/Cambiar** (la carta vuelve al mazo); centro = **Mazo** (contador de restantes; clic = robar al azar); derecha = **Carta IA**.
- **R2 / R3:** mismas piezas con 4 y 3 slots, meta mayor y el criterio de la ronda visible en una **tira "Esta ronda evalúa: …"**.
- **Cartas:** usar `assets/cards/Cxx.svg` + datos en HTML encima (ver `DESIGN.md`). Estados visuales: activa, banca (tenue), **lastre** (ancla + 25 %), sugerida-para-soltar (borde ámbar pulsante).
- **Animación de score (Balatro):** al *Jugar ronda*, las cartas puntúan **de izquierda a derecha** (+fichas flotantes), aparecen los **combos** con su multiplicador, se cuenta hasta el total y se compara con la meta (verde = alcanzó, ámbar = no). Con `prefers-reduced-motion`: solo conteo con fade.

### 5.2 Breakpoints
| Ancho | Layout |
|---|---|
| **< 640 px (móvil, base)** | 1 columna. Mano en abanico; acciones abajo; **Chat IA = bottom sheet** a pantalla casi completa; detalle de carta = bottom sheet |
| **640–1023 px (tablet / móvil horizontal)** | Mano en fila con solape; barra de score fija arriba; chat como **drawer lateral** (320 px) |
| **≥ 1024 px (PC)** | **3 zonas** (como el boceto con el chat afuera): izquierda = *Resumen de ronda* (meta, historial de rondas, combos activos, comodines); centro = **tablero** (mano en fila amplia, mazo, acciones); derecha = **Chat IA fijo** (~360 px) con tarjetas de Consejo. Contenedor máx. ~1280 px, tablero máx. ~760 px |
- **Entrada:** táctil (tap, arrastrar para reordenar/soltar), ratón (hover sube la carta, clic derecho/botón para detalles) y **teclado** (←/→ selecciona, Enter abre detalle, `D` descarta, `R` roba, `J` juega, `Esc` cierra). Todo gesto tiene botón alterno.
- Zonas táctiles ≥ 48 px, foco visible, roles ARIA (`role="listbox"` para la mano), contraste AA, textos escalables, sin depender solo del color.
- Rendimiento: Lighthouse móvil ≥ 90; animaciones con `transform/opacity`; lazy de rutas y del panel de chat.

### 5.3 Componentes nuevos
`<TableroRumbo/>`, `<BarraScore/>` (necesario/tuyo/progreso), `<ManoAbanico/>`, `<SlotCarta/>`, `<Mazo/>`, `<ComodinesPanel/>`, `<CartaIA/>`, `<PanelChatIA/>` (drawer/sheet/columna según breakpoint), `<TarjetaConsejo/>`, `<ModalSoltar/>`, `<ResultadoRonda/>` (desglose de fichas × mult), `<TiraCriterioRonda/>`, `<CombosActivos/>`, `<HistorialRondas/>`. Estado en Zustand; **la lógica vive en el `GameEngine` del backend/shared**, el front solo pinta y envía eventos.

---

## 6. API (añadir a la existente)
| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/partidas/:id/robar` | +1 carta al azar (respeta `handBuildMax`) |
| POST | `/api/partidas/:id/comodin/descarte` | `{cartaId, reponer?:boolean}` |
| POST | `/api/partidas/:id/comodin/catalogo` | `{carreraId}` (elección libre) |
| POST | `/api/partidas/:id/ronda/jugar` | Calcula score, combos y resultado |
| POST | `/api/partidas/:id/ronda/soltar` | `{accion:'soltar'|'conservar', cartaId}` |
| POST | `/api/partidas/:id/ronda/siguiente` | Avanza de ronda (valida topes; marca lastre) |
| POST | `/api/partidas/:id/ia/consejo` | Tarjeta de consejo (1 por ronda) |
| POST | `/api/partidas/:id/ia/chat` | Mensaje → respuesta + señales propuestas |
| POST | `/api/partidas/:id/ia/senales` | Confirmación/corrección de señales de contexto |
Todas validadas con zod; errores `{codigo, mensaje}`; el servidor es la **única fuente de verdad** del estado.

---

## 7. REPORTE FAMILIAR (ajustes)
Mantén el formato de la sección 7 de la spec y añade, con datos del motor: **score por ronda vs meta**, **combos logrados** y, si aplica, **"Conservaste [Carrera] aunque tenía baja compatibilidad por [motivo]"** (transparencia, sin juicio). Si la IA detectó señales **confirmadas** de presión/estereotipo, mostrarlas como **tema de conversación** para la familia, redactado con empatía y solo con datos del CSV y de lo que el estudiante dijo.

---

## 8. SIMULADOR Y CALIBRACIÓN (obligatorio)
Crea `scripts/simulate.ts` que, por cada perfil demo (P01–P10), juegue **N = 2 000** partidas con 3 bots y reporte tasa de aprobación por ronda, score medio y combos usados:
- **Aleatorio** (acciones al azar), **Voraz** (siempre suelta la sugerida, usa comodines si mejoran el score), **Óptimo** (búsqueda exhaustiva de la mejor mano de 5→4→3).
- **Objetivo de calibración:** Voraz aprueba **≥ 85 %** de las rondas; Aleatorio **≤ 35 %**; Óptimo **≈ 100 %**. Ajusta `meta`, `escala` y bonos en `rumbo.config.ts` hasta cumplirlo y documenta la tabla final en `docs/DECISIONES.md`.
- Verifica que **ningún perfil** (incl. **P09**, S/ 300, y **P10**, "Música" fuera de catálogo) quede injugable.

## 9. TESTS (Vitest + Playwright)
- Topes de mano (5 → ≤7 → 4 → 3), banca en R1, **lastre** por exceso y por negarse a soltar (modo `reducir` y `restar`).
- Comodines: 2+2 máx.; descarte devuelve al mazo (+1 mazo, −1 mano); catálogo agrega la carta correcta; robo respeta el tope.
- Score: fichas × mult exactos con una mano fija (tabla esperada), combos por ronda, **determinismo** (misma seed ⇒ mismo reparto y puntajes).
- Meta no alcanzada ⇒ la partida **continúa** y queda marcada en el reporte.
- IA: validador rechaza texto con datos externos; las señales **no confirmadas** no afectan el score; las confirmadas **nunca restan**.
- Invariante "siempre hay acción válida".
- e2e móvil (360×780) y escritorio (1440×900): partida completa con perfil P09.

---

## 10. PLAN DE TRABAJO (una fase por vez; muestra evidencia y espera mi "continúa")
1. `rumbo.config.ts` + modelo + `GameEngine` (estados, topes, comodines, lastre) con tests.
2. Motor de **fichas × multiplicador** y combos + tests con tabla esperada.
3. **Simulador** y calibración de metas (entrega la tabla).
4. API de Rumbo + `docs/API.md` actualizado.
5. Front: `TableroRumbo`, mano en abanico, mazo, comodines, modal de soltar, animación de score (móvil primero).
6. **Carta IA**: consejo + chat + señales con confirmación (mock primero, luego live) y validador.
7. Responsive completo (tablet y PC de 3 zonas), teclado y accesibilidad.
8. Reporte actualizado, pulido, Playwright e2e y README con capturas.

## 11. CRITERIOS DE ACEPTACIÓN
- [ ] Una partida completa (3 rondas) se juega en móvil y en PC con la misma lógica y sin cambios de reglas.
- [ ] Meta por ronda creciente; el jugador puede **fallar una meta y seguir** (sin bloqueo), con aviso honesto en el reporte.
- [ ] La carta menos compatible se **sugiere** y, si el jugador la conserva, aporta ≈ 25 % y se ve como lastre.
- [ ] Comodines exactamente 2 (descarte/cambio) + 2 (elección libre) y robo desde el mazo funcionando.
- [ ] La IA **no puntúa**, solo aconseja/pregunta; las señales requieren confirmación y nunca restan.
- [ ] `LLM_MODE=mock` permite jugar todo sin internet ni API key.
- [ ] Determinismo por semilla y simulador dentro de las tasas objetivo.
- [ ] Ninguna cadena "gratis" en código ni UI; los datos de cartas/reporte salen solo del CSV.
- [ ] `pnpm test`, `pnpm simulate` y `pnpm e2e` pasan.

## 12. CÓMO RESPONDER
En cada fase entrega: (1) archivos creados/modificados, (2) cómo ejecutar y probar, (3) supuestos y valores calibrados (también en `docs/DECISIONES.md`), (4) qué falta. **No avances sin mi confirmación.** Empieza ahora con la **Fase 1**.

---

### Preguntas abiertas (si no respondo, usa el valor por defecto)
1. ¿Penalización por lastre: **reducir al 25 %** (por defecto) o **restar puntos fijos**?
2. ¿Tope de mano al inicio: **7** (por defecto) o 6?
3. ¿Si no alcanza la meta: **continuar con aviso** (por defecto) o **permitir un reintento**?
