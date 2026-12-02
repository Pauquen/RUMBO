# Cambios y sugerencias — Ronda de pulido (diciembre 2026)

Este documento registra lo que se agregó o mejoró en esta ronda: animaciones del swipe,
tamaño de la carta del mazo, calibración para que las decisiones razonables terminen en verde
y ajustes de interfaz en la mesa.

---

## 1. Animaciones del swipe (`src/components/SwipeDeck.tsx`)

Antes la carta solo se trasladaba y volvía; no había salida ni feedback de decisión.

- **Arrastre con inercia**: se mide distancia y velocidad del puntero. Se decide conservar o
  descartar por distancia (>32 % del ancho) o por gesto rápido, aunque no llegue al umbral.
- **Carta que responde**: se inclina y baja levemente al arrastrar, con sombra que crece.
- **Siguiente carta**: emerge desde atrás y crece a medida que avanza el arrastre.
- **Sellos**: «Conservar» (✓) y «Descartar» (✕) se estampan con rebote y rotación.
- **Tinte y sombra laterales**: verde a la derecha, rojo a la izquierda, proporcional al gesto.
- **Salida volando**: la carta sale de pantalla (240 ms) y recién entonces se ejecuta la acción,
  evitando el cambio brusco de carta. Aplica también a los botones y al teclado.
- **Resorte al soltar sin decidir**: vuelve al centro con una curva elástica (sin rebote infinito).
- **Reposo**: flotación muy sutil para indicar que la carta es interactiva.
- **Accesibilidad**: todo respeta `prefers-reduced-motion` (sin salida animada ni flotación).

## 2. Mesa: el mazo mide igual que la Carta IA

- La pila del mazo pasa de 38 px a **76 px de ancho** (misma proporción 300×420 del SVG,
  ~106 px de alto) con tres reversos desplazados. Ya no se ve como un ícono al lado de una
  carta grande.
- La mesa reorganiza su grilla: **comodines + Carta IA + mazo en una sola fila** (antes IA y mazo
  se apilaban y dejaban un hueco vacío debajo de los comodines).
- Textos de comodines acortados («1 carta del catálogo · 2/2», «Cambia 1 al azar · 2/2») para
  que no se corten en 360 px.
- En pantallas de 1000 px o más el tablero pasa de 640 px a **760 px** y la mesa gana aire.
- Verificado sin desborde horizontal en 360, 430 y 1280 px.

## 3. Por qué «salía naranja o amarilla» la compatibilidad

El problema no era visual: el motor no reconocía decisiones que sí eran correctas para el perfil.

- **Afinidad por área valía 1 punto** (de 4). Un perfil como P08 («debatir, leer, sociedad») que
  elegía Educación, Trabajo Social o Comunicación obtenía 1 punto por carta aunque la elección
  fuera coherente. Ahora **vale 3**, y una etiqueta exacta más área sigue valiendo 4.
- **Puentes de intereses** (`INTERESES_RELACIONADOS` en `src/lib/engine/score.ts`): palabras de
  estudiante se relacionan con etiquetas del catálogo. Ejemplos: `música → medios / contar
  historias / creatividad`, `videos → medios / redes sociales`, `sociedad → justicia / comunidad`.
  Antes P10 («música, videos, varias cosas») sacaba 0 en todas las rondas y era imposible que
  cerrara en verde.
- **Metas recalibradas** en `src/lib/rumbo/rumbo.config.ts`: de `65/55/58` a **`60/50/55`**, con
  la fórmula de fichas intacta.

### Resultado medido

`scripts/diagnostico-estudiante.ts` juega como estudiante: ve el mazo completo, conserva las
primeras cinco cartas que le atraen (interés o área), roba hasta el tope y suelta la sugerida.

| Medición | Antes | Después |
|---|---|---|
| Rondas en verde (partida de estudiante) | 50.6 % | **92.4 %** |
| P10 en verde | 0 % | **97 %** |
| P08 en verde | 28 % | **100 %** |
| Bot voraz (aprobación R1/R2/R3) | 80/80/90 % | **100/100/100 %** |
| Bot óptimo | 80/80/90 % | **100/90/100 %** |
| Bot aleatorio (R1) | 4 % | **9 %** |

La simulación oficial sigue disponible con `npm run simulate`.

## 4. Compatibilidad legible (sin tonos de alarma)

- Junto al `/12` aparece una **banda con etiqueta y color**: `Encaja con tu perfil` (verde, ≥8),
  `Encaja en parte` (aqua, ≥6) o `Para explorar` (neutro, <6).
- Las barras de cada factor se pintan en verde/aqua/gris según su porcentaje.
- Se evita el ámbar en esta pantalla: una carta floja es información, no una decisión mal tomada.

## 5. Correcciones de usabilidad

- **Descartar bloqueado**: cuando quedan solo 3 cartas en total, el botón y el gesto de descartar
  se deshabilitan con un tooltip explicativo. Antes seguían activos y el motor respondía con un
  aviso, dando la sensación de que el clic no funcionaba.
- **Texto del swipe actualizado**: ya no dice «Paso 1 de 2» (los pasos se eliminaron antes);
  ahora explica que la quinta carta o el fin del mazo abren la mesa.

## 6. Herramientas de verificación agregadas

- `scripts/diagnostico-estudiante.ts`: mide la tasa de rondas en verde de una partida realista
  y la distribución del desglose por perfil. Sirve para recalibrar metas sin adivinar.
- `scripts/prueba-estudiante.mjs`: recorrido E2E con Playwright/Chromium (requiere `npm run api`
  y `npm run dev`): inicia con P08, elige cartas afines, juega las 3 rondas resolviendo la hoja de
  soltar, y guarda capturas en `/tmp/`.

## 7. Archivos tocados

- `src/components/SwipeDeck.tsx` — animaciones, inercia, salida, bloqueo de descarte.
- `src/screens/Swipe.tsx` — acción animada desde botones, descarte deshabilitado, texto.
- `src/styles/app.css` — estilos del mazo (sellos, tinte, sombra, reposo, reduced motion).
- `src/styles/rumbo.css` — mazo al tamaño de la Carta IA, grilla de la mesa, banda y barras de
  compatibilidad, ancho del tablero en escritorio.
- `src/components/rumbo/ComodinesPanel.tsx` — textos de comodines más cortos.
- `src/components/rumbo/FichaCarta.tsx` — banda cualitativa del `/12` y barras por tono.
- `src/lib/engine/score.ts` — afinidad por área (3 puntos), puentes de intereses, `bandaAfinidad`.
- `src/lib/rumbo/rumbo.config.ts` — metas 60/50/55 y comentario de calibración.
- `docs/DECISIONES.md` — §2 (intereses), §14 (calibración) y §17 (swipe, mesa, compatibilidad).
- `scripts/diagnostico-estudiante.ts`, `scripts/prueba-estudiante.mjs` — nuevas herramientas.

## 8. Cómo verificar

```bash
npm run build
npm run lint
npm test
npm run simulate -- --n 100
node scripts/diagnostico-estudiante.ts
# con la API y Vite levantados:
node scripts/prueba-estudiante.mjs
```

Resultado esperado: build/lint/tests sin errores, ~92 % de rondas en verde para la partida de
estudiante, y 3/3 rondas verdes en el recorrido de P08.

## 9. Sugerencias para la siguiente ronda

- Dar feedback inmediato al conservar una carta («se parece a lo que te interesa»), sin revelar
  el número, para reforzar el aprendizaje.
- Reducir el peso del presupuesto en R2 para perfiles con presupuesto muy bajo que ya eligen
  oferta pública (P09 sigue en 80 %).
- Que la Carta IA explique la banda de compatibilidad en lenguaje natural al pedir consejo.
- Añadir un registro local de partidas para comparar decisiones entre intentos sin tocar la API.

## 10. Mano más grande, puntaje tipo Balatro y chat lateral

### 10.1 Cartas y mesa a todo el ancho

- La mano sube de tamaño en todos los cortes: **92 px** en móvil, **104 px** a 400 px, **128 px**
  a 560 px y **150 px** a 1000 px (antes 82/94/108/124). El abanico gana altura y reduce el
  solape para que las cartas se lean sin perder la curva.
- El tablero de escritorio pasa de **760 px** a **1080 px** y usa padding lateral propio; la mesa,
  el resultado y la ficha aprovechan el ancho disponible en lugar de dejar márgenes vacíos.

### 10.2 Multiplicador visible por carta

- Al terminar la ronda, cada carta muestra dos sellos: **fichas** (con bono plano en ámbar si un
  combo lo aportó) y **×multiplicador**. El multiplicador sale de `puntaje.ts`: es el mismo que
  aplica a las cartas activas, así que lo que se ve coincide con la fórmula real.
- El resultado de la ronda incluye una **tira Balatro** `fichas × multiplicador = score`, con
  conteo animado, tarjetas por carta y chips de combos que entran escalonados. Los números se
  derivan del `ResultadoRonda` que devuelve el motor; el front no recalcula puntajes.

### 10.3 Carta IA: 5 consejos y chat siempre disponible

- `RUMBO_CONFIG.comodines.consejoIA` pasa a **5** y cada ronda lleva la cuenta en
  `consejosPorRonda`. La API recibe el índice 0–4 para responder consejos distintos: afinidad,
  presupuesto, combos, meta/faltante y decisión de soltar.
- El chat ya **no tiene límite por ronda** ni depende de la fase: se abre desde el botón **IA** de
  la cabecera en ajuste, resultado y soltar, y desde la Carta IA de la mesa.
- La Carta IA es ahora un **panel de chat lateral** (≥1000 px) con hoja inferior en móvil. Incluye:
  - bloque *Lo que veo en tu partida* (ronda, meta, cartas activas, mejor y peor afinidad, último
    resultado) y un resumen del perfil;
  - conversación con burbujas, indicador *Pensando…* y respuestas del proveedor de IA;
  - preguntas rápidas sobre carta, meta, combos y presupuesto;
  - lista acumulada de consejos de la ronda con su contador `n/5`;
  - confirmación de señales en R3, igual que antes.
- En escritorio el panel reserva **380 px** a la derecha (`body.rumbo-chat-abierto`) para que el
  juego y el chat se vean a la vez; en móvil sigue siendo una hoja que se puede cerrar.

### 10.4 Archivos tocados

- `src/components/rumbo/ManoAbanico.tsx` — sellos de fichas, bono y multiplicador.
- `src/components/rumbo/TableroRumbo.tsx` — aportes por carta, botón IA persistente, clase del panel.
- `src/components/rumbo/ResultadoRonda.tsx` — tira `fichas × multiplicador = score` y animaciones.
- `src/components/rumbo/CartaIA.tsx` — chat, análisis, preguntas rápidas y 5 consejos.
- `src/components/rumbo/BarraScore.tsx` — acción **IA** en la cabecera.
- `src/components/BottomSheet.tsx` — variante `lateral`.
- `src/styles/rumbo.css`, `src/styles/app.css` — tamaños, tablero ancho, panel lateral y keyframes.
- `backend/api/servicio.ts`, `backend/api/ia.ts` — nuevas firmas de consejo (con índice) y chat.
- `tests/rumbo/GameEngine.test.ts`, `tests/rumbo/api.test.ts` — 5 consejos, chat abierto.

### 10.5 Verificación

`npm run build` OK, `npm run lint` OK (0 warnings) y `npm test` **35/35**. La prueba de API cubre
los 5 consejos (el sexto devuelve 409) y varios mensajes de chat; el chat sigue disponible tras
jugar la ronda. Revisión visual con Chromium en 1440×950 y 390×844: sin desborde horizontal, sin
errores de consola, cartas grandes legibles y panel lateral junto a la mesa. Se corrigieron los
sellos de multiplicador tapados por la carta siguiente y el solape del botón IA con la marca en
móvil. No se modificaron metas ni la fórmula de puntaje.
