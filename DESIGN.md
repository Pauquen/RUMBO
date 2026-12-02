# DESIGN.md — Manantial (sistema visual, motion y assets)

> Concepto visual: **"agua clara sobre papel cálido"**. Manantial = origen de agua → frescura, claridad, descubrimiento. Las cartas son **papel crema** con tinta azul petróleo; el agua (aqua) es el acento. Se siente a juego de cartas (Balatro) pero **sobrio y confiable** para padres: nada de neón agresivo ni casino.

## 1. Principios
1. **Mobile-first** (360×780 base). Todo se juega con el pulgar; zonas táctiles ≥ 48 px.
2. **Claridad sobre decoración**: el puntaje, el costo y las alertas siempre legibles (contraste AA mínimo).
3. **Juguetón al explorar, serio al cerrar**: Fases 0–3 usan carta/animación; el Reporte Familiar usa tipografía limpia, sin efectos.
4. **Nunca culpar**: alertas ámbar/rojas informan ("Supera tu presupuesto por S/ 400"), no prohíben ni castigan.
5. **Accesible**: no depender solo del color (icono + texto en cada alerta), `prefers-reduced-motion` respetado.

## 2. Paleta (tokens CSS)
```css
:root{
  /* Marca */
  --mn-ink:#0B2B3A;        /* texto, bordes de carta */
  --mn-deep:#0E3F55;       /* fondos oscuros, dorso de carta */
  --mn-aqua:#1FA8C9;       /* acento primario (agua) */
  --mn-aqua-soft:#CDEFF7;
  --mn-paper:#FFF8EC;      /* superficie de carta */
  --mn-bg:#F3EBDD;         /* fondo de app */
  --mn-amber:#E8A33D;      /* fichas, multiplicador, ámbar de alerta */
  /* Semánticos */
  --ok:#2E9E5B;  --ok-soft:#D8F1E2;     /* Sinergia académica / holgado */
  --warn:#E8A33D; --warn-soft:#FCEBCB;  /* brecha moderada / reforzar */
  --bad:#D64B45; --bad-soft:#F9D9D6;    /* fuera de presupuesto */
  --muted:#5C7380;
  /* Áreas (color por familia de carrera) */
  --area-tecnologia:#1FA8C9; --area-ingenieria:#E8A33D; --area-salud:#E2625B;
  --area-negocios:#4E9F6B;  --area-sociales:#8C6BD1;   --area-diseno:#E26FA3; --area-servicios:#D9803F;
}
[data-theme="dark"]{ --mn-bg:#071C27; --mn-paper:#12384B; --mn-ink:#EAF6FA; --muted:#9DB6C2; }
```
Contraste: texto `--mn-ink` sobre `--mn-paper` ≈ 13:1. Texto blanco sobre `--area-*` solo en chips ≥ 12 px bold; si no pasa AA, usar `--mn-ink`.

## 3. Tipografía
| Uso | Fuente | Peso | Tamaño móvil |
|---|---|---|---|
| Títulos / nombre de carta / puntaje | **Fraunces** (serif cálida) | 700–800 | 21–32 px |
| UI, datos, chips, botones | **Inter** | 500–700 | 12–16 px |
| Números (S/, puntaje /12) | Inter con `font-variant-numeric: tabular-nums` | 700 | 14–28 px |

Carga: Google Fonts con `display=swap`, fallback `Georgia` / `system-ui`.

## 4. Forma, espacio, elevación
- Radio: carta `22px`, chip `999px`, botón `14px`, panel `18px`.
- Espaciado base 4 px (4/8/12/16/24/32).
- Borde de carta `4px solid var(--mn-ink)`; sombra `0 6px 0 rgba(11,43,58,.9)` (efecto "carta física" ligera) + `0 14px 24px rgba(11,43,58,.18)`.
- Carta seleccionada: sube `-12px`, borde `--mn-aqua`.

## 5. Anatomía de la carta (300×420, escala con `aspect-ratio: 5/7`)
```
┌───────────────────────┐
│ C01            [ficha]│  id (arriba izq.)  ·  insignia de estado (arriba der.)
│  ┌─────────────────┐  │
│  │  ola + glifo    │  │  ilustración: glifo del área sobre ola (color del área)
│  └─────────────────┘  │
│   [ TECNOLOGÍA ]      │  chip de área
│  Ingeniería de        │
│     Sistemas          │  nombre (Fraunces 21 px, máx. 2–3 líneas)
│  ─ franjas reveladas ─│  Fase 0: salidas_laborales / intereses_afines
│  ▸ Cursos (Ronda 1)   │  Ronda 1: cursos_relacionados + brillo verde/ámbar
│  ▸ S/ min–max · años  │  Ronda 2: pensión y duración (rojo si excede)
│  ▸ Requisitos         │  Ronda 3
│  Carrera universitaria│  tipo (pie)
└───────────────────────┘
```
Las **franjas** se revelan apilándose bajo el nombre con animación de "voltear franja" (rotateX 90°→0°, 280 ms). Dorso: `ui/card-back.svg`.

### Estados de carta
| Estado | Señal visual | Texto obligatorio |
|---|---|---|
| Sinergia académica | borde/brillo `--ok`, icono check | "Sinergia Académica" |
| Requiere reforzar | franja `--warn-soft`, icono alerta | "Requiere reforzar Matemática" (curso real) |
| Brecha moderada | franja ámbar | "Requiere beca parcial o esfuerzo adicional" |
| Fuera de presupuesto | franja `--bad-soft`, monto exacto | "Supera tu presupuesto actual por S/ 400 · 5.5/12" |
| Pública (`pension_min=0`) | chip aqua | "Opción pública disponible · Requiere examen de admisión" (**nunca** "gratis") |

## 6. Layout de pantalla móvil (Mano Vocacional)
```
┌──────────────────────────┐
│ R1/3 · Pres. S/ 600 · 🔓cursos_relacionados │  Barra de ronda (sticky)
├──────────────────────────┤
│                          │
│     MANO ACTIVA          │  hasta 5 cartas en abanico (rotación ±8°, solape 40 %)
│  (abanico táctil)        │  tap = detalle en bottom sheet
│                          │
├──────────┬───────────────┤
│ Descarte │ Mazo (n)      │  pilas con contador
│   (n)    │ 🪙🪙🪙 fichas   │
├──────────┴───────────────┤
│ [Descartar][Robar][Rescatar][Explorar catálogo] │ acciones (iconos + texto)
└──────────────────────────┘
```
- **Fase 0 (swipe)**: una sola carta grande al centro; la siguiente asoma detrás. Gesto derecha = conservar (halo verde + icono `swipe-derecha`), izquierda = descartar (halo gris + `swipe-izquierda`). Botones de respaldo para accesibilidad.
- **Botón "Explorar todo el catálogo (40)"**: se vuelve **destacado** (aqua sólido, pulso suave) cuando hay ≥ 2 cartas en rojo/ámbar. Abre vista de lista con buscador, ordenada por puntaje.
- **Reporte Familiar**: pantalla blanca/crema, sin cartas ni sombras fuertes; tarjetas planas, tipografía Inter + títulos Fraunces, botón "Compartir por WhatsApp" (`icon-whatsapp`).

## 7. Motion (Framer Motion / CSS)
| Momento | Animación | Duración |
|---|---|---|
| Entrada de mano | cartas "caen" del mazo con stagger 60 ms | 400 ms, spring |
| Swipe | arrastre con rotación proporcional; umbral 35 % del ancho | — |
| Revelar franja | flip vertical de la franja | 280 ms |
| Tinte rojo/ámbar/verde | transición de color + leve sacudida solo en rojo | 200 ms |
| Ficha de cambio gastada | moneda gira y se desvanece | 350 ms |
| "Adivina antes de ver" | el slider se ancla y cae el dato real; barra marca la diferencia | 600 ms |
| Puntaje | contador numérico 0 → X.X | 700 ms |
Con `prefers-reduced-motion`: sustituir por fade 150 ms, sin rotaciones ni sacudidas.

## 8. Microcopy (tono)
- Segunda persona, cálida, sin juicio: "Esta carrera dura 5 años. ¿Te encaja?" / "No hay carreras de música en este catálogo."
- Siempre mostrar la fuente: "Datos del catálogo Manantial".
- Botones en verbo: **Conservar · Descartar · Robar al azar · Rescatar del descarte · Ver todo el catálogo · Compartir con mi familia**.

## 9. Assets incluidos (carpeta `assets/`)
| Archivo | Descripción |
|---|---|
| `ui/logo.svg` | Gota + wordmark "Manantial" |
| `ui/card-back.svg` | Dorso de carta (mazo y pila) |
| `ui/ficha-cambio.svg` | Ficha de cambio (3 por partida) |
| `ui/icon-*.svg` | swipe-derecha, swipe-izquierda, descarte, mazo, rescate, catalogo, alerta, check, prediccion, familia, whatsapp |
| `areas/*.svg` | 7 glifos de área (tecnologia, ingenieria, salud, negocios, sociales, diseno, servicios) |
| `cards/C01…C40.svg` | 40 cartas de arte base (una por carrera) |
| `careers-index.json` | Mapa `id → nombre, tipo, área visual, color, archivo` |
| `generate_assets.py` | Regenera todo (`python3 assets/generate_assets.py`) |

> ⚠️ **Los IDs `C01–C40` son provisionales**: deben alinearse con la columna `id` real de `manantial-carreras.csv`. Si difieren, cambiar el mapa en `careers-index.json` (o la lista en el script) — el cruce se hace por `nombre`.
> Las cartas son arte base **sin datos del CSV**: nombre, área y tipo van grabados; **todo dato numérico/franjas se dibuja en React** sobre la carta (HTML/CSS) para que sea dinámico.

### Assets recomendados a futuro (no generados)
- Ilustración de gota/ola para pantalla de inicio y de carga.
- Sonidos: swipe (whoosh suave), robo (papel), ficha (moneda de agua), éxito al elegir 3 caminos. Mantener < 40 KB c/u, con botón de silencio.
- Íconos de requisito: `examen`, `portafolio`, `entrevista`, `aptitud-fisica`.
- Imagen Open Graph (1200×630) del Reporte para vista previa en WhatsApp.
- Mascota opcional: gota "Mani" (solo en onboarding; **no** en el reporte familiar).
