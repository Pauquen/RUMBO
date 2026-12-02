# Plan: Rumbo — rediseño de dinámica, UI responsive y comodín IA

- Fecha: 2026-11-30
- Estado: approved (Cell 1 cerrada; implementación pendiente de inicio)
- Reemplaza/complementa: `.ultron/plans/2026-11-30-manantial-ui.md`

## Goal
Rediseñar la app actual (Manantial) como **Rumbo**: una experiencia de exploración vocacional más lúdica y menos condicionante, donde el usuario construye 3 caminos mediante 3 ejes, comodines limitados y un companion IA que da pistas indirectas según el perfil. Adaptar la interfaz a resoluciones grandes sin perder el enfoque mobile-first.

## Success criteria
- La app se llama **Rumbo** en UI, metadatos y documentación visible; no quedan strings "Manantial" en la experiencia principal (excepto referencias históricas/documentadas si se decide).
- Flujo nuevo: **Descubre (swipe) → Arma tu ruta (3 ejes) → Cierra 3 caminos → Reporte**.
- El usuario **no ve puntaje /12 ni ranking optimizable** durante la fase de juego; ve señales cualitativas. El puntaje /12 completo aparece solo en el Reporte, con transparencia.
- La mano debe cerrar con **3 caminos** que cumplan la condición de balance acordada: al menos **1 opción viable** y, como recomendación no bloqueante, **diversidad de área/tipo** (regla exacta en Cell 1).
- **Catálogo** no está siempre abierto: se accede mediante el comodín **Rescate/Explorar**, con **2 usos** por partida y 1 reemplazo o rescate por uso.
- **Comodín IA** existe como elemento de juego: **carta joker visible que “habla”**, usos configurables (propuesta inicial: 1 por eje, máx. 3), frases/pistas sueltas contextuales al perfil y la mano; ayuda indirecta, sin recomendar carrera específica, sin inventar datos; pasa `validateAiText` o usa fallback.
- “Adivina costo/años” deja de ser pantalla central; se convierte en **micro-pregunta opcional por carta candidata** dentro de Viabilidad.
- Responsive: usable y bien resuelto en **360×780**, **768px**, **1024px** y **1280px+**. Desktop usa layout de mesa/paneles, no móvil estirado.
- `npm run build`, `npm run lint` y `node scripts/verify-engine.ts` pasan con reglas nuevas.
- Sin "gratis". Etiqueta pública literal: `Opción pública disponible · Requiere examen de admisión`.
- Persistencia anterior no se rompe silenciosamente: se migra o se invalida con mensaje claro la partida antigua de localStorage.

## Constraints and risks
- Mantener stack actual: Vite + React 19 + TS + CSS + hash routing. Sin Framer Motion/Zustand/router nuevo.
- Datos provisionales CSV actuales; no cambiar contrato salvo necesidad documentada.
- Sin backend/API key real: IA companion funciona con `TemplateLlmProvider` determinista; costura `LlmProvider` intacta.
- La IA real se implementará luego con **Google ADK en TypeScript**; este plan solo deja la costura compatible y no la integra todavía.
- Riesgo de sesgo: el companion IA debe evitar reforzar estereotipos; copy revisado y fallback seguro.
- Riesgo de frustración: ocultar puntaje puede sentirse opaco. Mitigar con señales cualitativas honestas y reporte transparente.
- Riesgo de bloqueo: comodín catálogo limitado puede dejar mano sin salida. El motor debe garantizar siempre una salida válida (regla de seguridad).
- Renombrar storage key puede perder partidas en curso; se requiere migración/versionado de estado.

## Cells

| # | Purpose | Owner | Inputs | Acceptance check | Status |
|---|---|---|---|---|---|
| 1 | **Diseño de reglas** | Ultron + usuario | Este plan, feedback | Reglas cerradas: 3 ejes, señales visibles, cierre, comodines, adivina como micro-pregunta, anti-bloqueo, tono IA | done |
| 2 | **Modelo/estado** | Ultron | Reglas Cell 1 | Tipos/estado de partida actualizados; migración de versión de storage; tests de serialización/migración | pending |
| 3 | **Motor de juego** | Ultron | Cell 2 | `game.ts/score.ts` soportan nuevo bucle; determinismo; no hay callejones; catálogo vía Rescate; IA con usos configurables; cierre valida balance | pending |
| 4 | **Companion IA** | Ultron | Cell 3, perfil/mano | `TemplateLlmProvider` genera pistas indirectas por perfil/contexto; `validateAiText` las filtra; fallback seguro; nunca recomienda carrera específica ni inventa datos | pending |
| 5 | **Icono/SVG comodín IA** | Ultron | tono visual Rumbo | Nuevo SVG tipo joker/carta en `public/` o asset equivalente, integrado en UI; accesible (`aria-label`/título); coherente con estilo de cartas | pending |
| 6 | **UI mobile** | Ultron | Cells 3-5, DESIGN/tokens | Flujo Descubre→Arma tu ruta→Cierra→Reporte en 360×780; señales cualitativas; comodines visibles; companion legible | pending |
| 7 | **UI responsive grande** | Ultron | Cell 6 | Layouts 768/1024/1280+; mesa/paneles; catálogo como panel/modal grande; reporte en 2 columnas; sin regresión móvil | pending |
| 8 | **Rename Rumbo + copy** | Ultron | Cell 6 | Nombre Rumbo en UI/meta/README/docs; storage key migrada o versionada; textos revisados | pending |
| 9 | **Verificación y docs** | Ultron | Todo | build/lint/verify pasan; smoke 360/768/1280; `docs/DECISIONES.md` y plan actualizados; brechas conocidas listadas | pending |

## Order and dependencies

- **1 done** (reglas cerradas).
- **2 → 3**: modelo y motor.
- **4 y 5** pueden avanzar en paralelo tras 3 (companion y SVG).
- **6** tras 3,4,5.
- **7** tras 6.
- **8** puede iniciar tras 6 en textos/metadata, pero validar al final con 7.
- **9** al final.

## Reglas cerradas (Cell 1)

### A. Ejes

| Eje | Pregunta | Señal visible en juego | Fuente de datos |
|---|---|---|---|
| **Vocación** | ¿Me llama? | Afinidad cualitativa: “Conecta”, “Cercana”, “Por explorar”; cursos afines/refuerzo en lenguaje simple | intereses + académico |
| **Viabilidad** | ¿Lo puedo sostener? | Banda: “Entra en tu presupuesto”, “Oferta pública/examen”, “Requiere ajustar presupuesto”, “Por encima” solo en detalle/report | presupuesto + duración |
| **Contexto** | ¿Funciona para mi vida? | Checklist: requisitos, modalidad, encaja con preferencia, trabajar/estudiar | requisitos + preferencia |

### B. Información oculta durante juego

- No mostrar `/12` total ni desglose numérico.
- No mostrar ranking por afinidad.
- No mostrar pensión exacta salvo micro-pregunta/revelación puntual; usar bandas.
- Sí mostrar alertas fuertes cuando sean necesarias para no engañar (ej. brecha grande, requisito crítico).

### C. Comodines

| Comodín | Usos | Efecto | Notas |
|---|---:|---|---|
| **Rescate / Explorar catálogo** | 2 | Abre el catálogo; permite 1 reemplazo o recuperar 1 carta descartada | Es la única forma de ver el catálogo completo durante el juego |
| **Comodín IA (joker)** | Configurable; propuesta 1 por eje (máx. 3) | Muestra 1 pista indirecta contextual | Carta joker visible que “habla”; no recomienda carrera; comenta sesgo, diversidad, presupuesto, curiosidad |

### D. Comodín IA — comportamiento

- **Personalidad**: casual, breve, cálido, no paternalista. 1–2 frases por pista.
- **Entrada**: perfil (intereses, presupuesto, preferencia, preocupación, notas), mano actual, ejes cubiertos/faltantes, historial de elecciones de la partida.
- **Salida**: pista indirecta. Ejemplos de tipo (plantillas):
  - “Tienes varias opciones parecidas; ¿te gustaría dejar un espacio para algo que no habías considerado?”
  - “Veo que te importa ayudar a otros, pero tu mano no tiene ninguna opción de salud. ¿Fue a propósito o quieres explorar?”
  - “Hay caminos con oferta pública en el catálogo; si el presupuesto te preocupa, puede valer una mirada.”
- **Prohibido**: “elige X”, “la mejor es X”, sueldos/ciudades/instituciones inventadas, números no respaldados, “gratis”.
- **Validación**: pasa por `validateAiText`; si falla, fallback a frase genérica segura.
- **UI**: carta joker con SVG propio; al usarla, aparece burbuja/sheet corta; queda marcado el uso consumido.

### E. Cierre

- El jugador elige 3 cartas finales.
- Validación mínima (no bloqueante por diversidad): **3 caminos** y al menos **1 opción viable** (Viabilidad no roja).
- Recomendación visible, no obligatoria: incluir **2 áreas o tipos de ruta distintos** para comparar. Si no lo cumple, la UI sugiere, pero no impide cerrar.
- Si no hay 1 opción viable, la UI explica qué falta con lenguaje claro, no punitivo, y ofrece usar Rescate o cambiar una carta.

### F. Adivina costo/años

- Sin pantalla dedicada.
- En Viabilidad, por carta candidata, **micro-pregunta opcional**: “¿Sientes que entra en tu presupuesto?” antes de mostrar la banda. No bloquea avance y no revela números exactos.
- La duración se muestra como dato simple, sin apuesta.

## Rollback / safety

- Mantener motor viejo en tests de referencia hasta que el nuevo pase verify; no borrar CSV/assets.
- Versionar estado de partida (`schemaVersion`). Si hay partida vieja incompatible, mostrar aviso y ofrecer “Empezar nueva partida” sin corromper datos.
- Hacer rename visual por capas; no hacer big-bang de nombres internos innecesarios.
- Cada celda mergeable por separado; si falla UI grande, mobile queda funcional.

## Adaptation log
- 2026-11-30: Usuario aprueba dirección de rediseño. Pide agregar comodín IA como elemento que “habla y dice cosas sueltas de acuerdo al perfil ayudando indirectamente”, crear icono/SVG para comodín IA, cambiar nombre a Rumbo y mejorar responsive grande.
- 2026-11-30: Cell 1 cerrada con respuestas del usuario: cierre aceptado aunque puede sentirse raro (se suaviza a no bloqueante por diversidad); adivina queda como micropregunta por posibles carreras; comodín IA con varios usos y visual de carta joker que habla; Rescate es el comodín que abre el catálogo; tono IA casual; IA real se hará luego con Google ADK en TypeScript.

## Outcome
(pendiente — Cell 1 aprobada; esperando inicio de implementación)
