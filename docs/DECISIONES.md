# Decisiones — Rumbo

Rumbo es la evolución del prototipo Manantial. El nombre visible, metadatos, documentación y clave de persistencia usan **Rumbo**; los archivos CSV conservan su nombre de respaldo (`manantial-*.csv`) a propósito.

## 1. Datos provisionales (CSV backup)

- Se copiaron como respaldo provisional:
  - `src/data/manantial-carreras.csv` (40 carreras)
  - `src/data/manantial-perfiles.csv` (10 perfiles, P01–P10)
- Fuente original del respaldo: `/home/pauloq/Documents/Projects-Things/Things/startups/CIS-HACK/Manantial-Track2/`.
- Al recibir CSV oficiales, reemplazar solo los archivos en `src/data/` y ejecutar `node scripts/verify-engine.ts`, `npm run build`, `npm run lint`.
- El parser es tolerante a espacios/BOM y normaliza encabezados; el contrato esperado es snake_case alineado a los campos usados en `src/lib/data/loadData.ts`.
- `src/careers-index.json` se cruza por nombre/id para obtener SVG, área y color. Si falta un asset o el cruce no es completo, la carga falla con error visible.

## 2. Modelo y puntaje determinista

Implementado en `src/lib/engine/score.ts`. Total `/12`, siempre en `[0,12]`, determinista. El puntaje no se muestra durante el juego; se usa para señales cualitativas y se revela completo en el reporte.

### Intereses (0–4)
- 4: dos o más etiquetas del catálogo, o una etiqueta más área afín.
- 3: afinidad por área visual (p. ej. P08 «sociedad» con carreras sociales aunque la etiqueta no sea idéntica). Antes valía 1 y hundía perfiles cuyos intereses el catálogo escribe con otras palabras.
- 2.5: una etiqueta sin área afín.
- 1.5: macroárea relacionada.
- 0: sin coincidencia clara.
- **Puentes de intereses** (`INTERESES_RELACIONADOS` en `score.ts`): palabras del perfil se relacionan con etiquetas del catálogo (`música → medios/contar historias`, `videos → medios/redes sociales`, `sociedad → justicia/comunidad`, etc.). Sin esto, P10 quedaba en 0 en todas las rondas y ningún perfil podía cerrar una partida completa en verde aunque eligiera bien.

### Académico (0–3)
- Promedio sobre cursos relacionados mapeados.
- Nota `A=3`, `B=2`, `C=1`; curso no mapeado/ausente = 1.5 neutro.
- `C` en curso relacionado genera alerta académica.

### Presupuesto (0–3)
- Evaluado en orden del prompt.
- `B >= Cmax`: 3.
- `Cmin == 0`: 2 + alerta pública (costo no mensual/examen de admisión).
- `Cmin <= B < Cmax`: 2.5.
- `B < Cmin` y brecha `<= 250`: 1 (ámbar).
- `B < Cmin` y brecha `> 250`: 0 (rojo) con monto exacto de brecha.
- `pension_min === 0` siempre muestra la etiqueta pública literal, incluso si también califica por otro caso.

### Preferencia (0–2)
- Reglas por preferencias del perfil: `corta`, `tecnico`, `universidad`, `publica`, `creativo`, `cerca`, `trabajar_estudiar`, `abierta`.
- Se suma por reglas cumplidas con tope en 2.

## 3. Reglas de juego (V2)

Implementado en `src/lib/engine/game.ts`; tipos en `src/lib/types.ts` (`schemaVersion: 2`).

- **Fases**: `SWIPE` → `VOCACION` → `VIABILIDAD` → `CONTEXTO` → `REPORTE`.
- **Descubre**: conservar/descartar con mazo. Máximo 5 cartas en mano, mínimo 3 para armar la ruta.
- **Garantía de viabilidad**: al terminar el swipe, `asegurarViabilidad` verifica que la mano tenga al menos una salida viable; si no, reemplaza la última carta por una viable del catálogo y avisa. Si no existe ninguna viable en el catálogo, deja un `avisoSeguridad` y permite continuar.
- **Arma tu ruta**: una carta distinta por eje (`vocaciones`, `viabilidad`, `contexto`). `recalcularElegidas` solo devuelve 3 ids cuando los tres ejes están completos y son distintos.
- **Viabilidad**: `esViable = detalle.esPublica || presupuesto >= 2`. Bandas cualitativas: pública, entra, requiere ajustar, supera presupuesto.
- **Micro-pregunta**: “¿Sientes que entra en tu presupuesto?” (Sí / No / No sé) por carta en el eje Viabilidad. Es opcional y no bloquea.
- **Cierre**: `cerrarRuta` exige 3 caminos distintos y al menos 1 viable. La diversidad de área o tipo se informa como sugerencia no bloqueante (`evaluarRuta`).
- **Rescate / Explorar**: 2 usos por partida. Es la única vía para abrir el catálogo en juego; navegar es libre, cada cambio consume 1 uso. Permite sumar una carta o recuperar una descartada; si la mano está llena, se elige qué carta soltar. Al reemplazar, se limpia cualquier eje que apuntara a la carta saliente.
- **Comodín IA**: 3 usos, uno por eje. Pistas indirectas sin cifras ni recomendaciones concretas; `registrarPistaIa` descuenta el uso.
- **Semilla**: mazo determinista por partida; las acciones quedan en `historial`.

## 4. Comodín IA, plantillas y validador

- Generador actual: `src/lib/ai/companion.ts` (`generarPistaCompanion`), determinista y local.
- Validador específico (`validateCompanionText`):
  - Rechaza cualquier dígito (no inventar cifras).
  - Rechaza `sueldo`, `salario`, `remuneracion`, `ciudad`, `gratis`.
  - Rechaza nombres de instituciones y de carreras del catálogo (no recomendar una carrera concreta).
  - Rechaza frases de recomendación directa (`la mejor es`, `deberias elegir`, `elige esta`, `te recomiendo`).
- Si una pista no pasa el validador, se usa `FALLBACK_COMPANION` por eje.
- Costura futura: `CompanionProvider` (`mode: 'template' | 'live'`). El plan es conectar **Google ADK en TypeScript** detrás de esa interfaz; el cliente no recibe secretos.

## 5. Etiqueta pública / "gratis"

- Cadena prohibida en UI/código de producto: `gratis`.
- Etiqueta literal obligatoria cuando `pension_min === 0`: `Opción pública disponible · Requiere examen de admisión`.
- El verificador (`scripts/verify-engine.ts`) incluye aserciones contra "gratis" en el reporte y en las pistas del comodín.

## 6. Formato del reporte familiar

Implementado en `src/lib/engine/report.ts`, `src/components/ReporteFamilia.tsx` y `src/screens/Reporte.tsx`.

- Resumen del perfil.
- Tres caminos con su eje (`Vocación`, `Viabilidad`, `Contexto`), puntaje `/12` y desglose completo.
- Costo, duración, requisitos, qué encaja y qué revisar.
- 3 preguntas para orientar la conversación familiar.
- Transparencia: origen de datos y carácter orientativo.
- Acciones: compartir por WhatsApp (texto generado) y copiar texto.
- El texto de WhatsApp evita "gratis" y usa la etiqueta pública literal cuando corresponde.

## 7. Persistencia y migración

Implementado en `src/lib/api/repository.ts`.

- Clave actual: `rumbo.partida.v2`; se valida `schemaVersion === 2` y las estructuras nuevas (`elecciones`, `comodines`, `mensajesIa`).
- Clave legada: `manantial.partida.v1`. Si existe, se elimina y se muestra `AVISO_VERSION` (“Actualizamos Rumbo…”). La partida vieja se invalida en vez de migrarse porque el modelo de rondas ya no existe.
- `MemoryGameRepository` cubre tests/entornos sin `localStorage`.

## 8. Responsive y accesibilidad

- Móvil base: 360×780; breakpoints en 768, 1024 y 1280+.
- Escritorio: `ruta-layout` usa panel lateral (ejes, comodines, rescate) + grilla de cartas; catálogo y reporte se ensanchan y reorganizan en panel/tabla, no como móvil estirado.
- Foco visible, `aria-pressed` en selecciones, `role="button"` con teclado en tarjetas interactivas, y `prefers-reduced-motion` respetado por las animaciones existentes.

## 9. Costuras de arquitectura

- `src/lib/api/types.ts`: contrato `RumboApi` para backend futuro (Fastify + Google ADK).
- `src/lib/api/repository.ts`: `LocalStorageGameRepository` / `MemoryGameRepository`.
- `src/lib/ai/companion.ts`: generador + `CompanionProvider`.
- `src/state/useGame.ts`: orquesta estado UI; motor permanece en `src/lib/engine/*`.
- No se creó monorepo pnpm; se priorizó modularidad dentro del repo Vite actual.

## 10. Verificación

Comandos:

```bash
node scripts/verify-engine.ts
npm run build
npm run lint
```

El verificador cubre: carga de datos, puntaje `/12` en rango e idempotente, determinismo de semilla, flujo completo de 3 ejes, garantía de viabilidad, rescate/reemplazo, micro-preguntas, comodín IA y su validador, cierre con al menos 1 viable, reporte con ejes y etiqueta pública, y ausencia de "gratis".

Pendiente/recomendado:

- Smoke test en navegador a 360×780, 768, 1024 y 1280+: flujo completo, catálogo con Rescate, comodín IA, reporte WhatsApp/copiar, teclado/foco y `prefers-reduced-motion`.
- Al integrar backend/LLM real, mantener validador y contratos; no enviar secretos al cliente.

## 11. Brechas conocidas

- No hay backend ni LLM real conectados; solo contratos/costuras.
- No hay pruebas E2E automatizadas de navegador en CI; `scripts/verify-engine.ts` cubre motor/datos/flujo.
- El CSV es provisional; puede requerir ajustes de mapeo cuando llegue el oficial.
- La redacción del reporte puede ajustarse con contenido oficial.
- Accesibilidad fue considerada (foco, labels, reduced-motion), pero falta auditoría manual completa con lector de pantalla.

## 12. Dinámica RUMBO (Fase 1: config + modelo + GameEngine)

Implementado en `src/lib/rumbo/`. Las secciones 4 y 5 de `PROMPT_MAESTRO.md` quedan reemplazadas por `PROMPT_RUMBO_DINAMICA.md` en todo lo referido a fases, rondas, descarte y comodines. La fórmula `/12`, los guardrails de IA y el reporte familiar siguen vigentes hasta la Fase 8.

### 12.1 Supuestos marcados del prompt

- **(a)** El descarte/cambio **vuelve al mazo** (`+1 mazo, −1 mano`); no hay pila de descarte separada. Su reponer es opcional (`reponerAlDescartar: false` por defecto). El rescate dirigido se cubre con el comodín de elección libre.
- **(b)** Robar desde el mazo **no gasta comodín**, pero respeta `handBuildMax = 7`.
- **(c)** En R1 las cartas por encima de 5 son **banca**: no puntúan ni penalizan.
- **Preguntas abiertas (valores por defecto)**: lastre en modo `reducir` al **25 %** (`restar` queda disponible en config); tope inicial **7**; fallar una meta → **`continue_with_flag`** (el modo `retry` está reservado en config y **no implementado** en esta fase).

### 12.2 Modelo y motor

- `schemaVersion: 3` para la nueva partida (`PartidaRumbo`). La UI actual sigue usando `schemaVersion: 2`; la migración de persistencia se hará cuando el front se migre (Fase 5). No se toca `rumbo.partida.v2`.
- Fases: `SETUP → R1_AJUSTE → R1_RESULTADO → R1_SOLTAR → R2_AJUSTE → R2_RESULTADO → R2_SOLTAR → R3_AJUSTE → R3_RESULTADO → REPORTE`. `SIGUIENTE` lleva de RESULTADO a SOLTAR y de SOLTAR a la siguiente ronda; en R3 lleva directo a REPORTE.
- Reparto inicial determinista: 3 cartas con mayor `P_int` (desempate por id) + 2 cartas fuera del área del perfil, elegidas con RNG por semilla. El mazo restante también se ordena por semilla.
- Robo aleatorio determinista: `PartidaRumbo.rngEstado` avanza **solo** con operaciones aleatorias (reparto inicial y robos). Enviar chat, pedir consejo o confirmar señales no altera la carta robada. Misma semilla + mismos eventos de juego ⇒ misma mano y mismo mazo.
- Topes para **añadir** cartas: `topeManoPorRonda = {1:7, 2:4, 3:3}`. Las cartas que ya estaban por encima al entrar a R2/R3 no se expulsan: se marcan como lastre. `handBuildMax = 7` queda como parámetro histórico de la R1.
- El motor **marca** lastre/banca; la penalización numérica (`penalizacion.factor` o `resta`) la aplica el calculador de la Fase 2 (§13). Las cartas conservadas se excluyen del conteo de slots, así que reordenar no les devuelve un hueco activo. La sugerencia de soltar se calcula en el motor desde `porCarta` (menos fichas, desempate por `/12` e id), nunca la impone.
- `SIGUIENTE` desde `*_SOLTAR` exige que se haya registrado `SOLTAR` o `CONSERVAR` (`resueltaSoltar`); la partida cerrada rechaza cualquier evento. `CONFIRMAR_SENALES` solo se acepta en AJUSTE/RESULTADO. Los `finales` se eligen entre cartas activas (y se rellenan con las de mayor aporte) para llegar a 3 cuando la mano lo permite.
- La IA **no puntúa las rondas**: `PEDIR_CONSEJO`, `ENVIAR_CHAT` y `CONFIRMAR_SENALES` solo consumen usos y registran mensajes/señales. El proveedor se elige en `.env` (`RUMBO_IA_MODE=mock|live`): `mock` es determinista y sin red; `live` llama a un proveedor compatible con OpenAI y cae al mock ante error, timeout o salida inválida.
- **Evaluación de presiones**: al confirmar señales, el backend pide a la IA `evaluacionPresiones` (`puntajeAutonomia` 0–100, nivel, lectura y recomendaciones) y la guarda en la partida. Es contextual y no toca fichas, metas ni finales; el informe la muestra y el chat final la usa como contexto. Si se llega a `REPORTE` sin evaluación, se genera al pasar de fase.
- `escala` se mantiene según el §2 del prompt (1/1.5/2); las `metas` iniciales (60/90/125) fueron **calibradas en Fase 3** a 65/55/58, con la tabla final y las desviaciones documentadas en §14.

### 12.3 Decisión de arquitectura y verificación

- El repo real es Vite + React + TS sin monorepo pnpm, sin Vitest y sin backend, así que el módulo nuevo vive aislado en `src/lib/rumbo/` y el calculador de resultado se **inyecta** (`CalcularResultado`). La Fase 2 lo sustituye por fichas × multiplicador sin reescribir el motor.
- Los tests usan `node:test` + `node:assert/strict` (Node v24 con type stripping), en `tests/rumbo/GameEngine.test.ts`, con `tsconfig.tests.json` añadido a las referencias de `tsconfig.json`. Script: `npm test`.
- Verificación Fase 1 (tras revisión independiente): `npm test` **18/18**, `npm run build` OK, `npm run lint` OK, `node scripts/verify-engine.ts` 96/96 (motor V2 sin regresiones).
- Correcciones de la revisión: se prohibió avanzar sin decidir soltar/conservar; se aislaron los guards en predicados compartidos con `accionesValidas`; se fijó el PRNG con `rngEstado`; se hizo `marcarEstados` independiente del orden para conservadas; se reforzaron `finales`, doble `CERRAR`, señales fuera de fase, límite de mensaje e id único. Aún pendiente para fases posteriores: activar `strict` en tsconfig y la calibración de metas.

## 13. Fase 2 — fichas × multiplicador, combos y tabla esperada

- **Fórmula aplicada** (idéntica al §2 del prompt, sin inventar reglas): `fichas_carta(r) = 10 · escala[r] · Σ(peso_d · d_normalizada)` con `P_int/4`, `P_pres/3` y `ctx = (P_acad + P_pref)/5`, todo recortado a `[0,1]`; `score = (Σ fichas + Σ bonos_planos) · (1 + Σ multiplicadores) − Σ restas`, con suelo 0. `crearCalculadorRumbo({ desglose })` permite inyectar el `Desglose` en tests; en producción usa `calcularDesglose` del CSV. La IA sigue sin intervenir: `decision_propia` solo se activa si la señal está en `senalesConfirmadas`.
- **Redondeo**: se redondea a **1 decimal** cada ficha y el score final (`Math.round(x*10)/10`) para que la animación y el reporte muestren números estables. El redondeo por carta se hace antes de sumar; por eso la tabla puede diferir en ±0.1 de calcular el total con precisión completa. Queda centralizado en `puntaje.ts` (`redondear1`).
- **Combos**: las cartas `banca` y `lastre` no activan combos ni reciben bonos multiplicadores; los bonos planos por carta (`Doble/Triple cumplimiento`) se suman una vez por carta que cumple y se escalan por ronda. `Misma pasión` toma el área con más cartas afines; desempate por orden alfabético del área.
- **Tabla esperada derivada de la fórmula** (fixture inyectado en `tests/rumbo/puntaje.test.ts`; `acad` y `pref` son componentes de `ctx`). Los valores escritos a mano antes de implementar eran internamente inconsistentes con el §2 del prompt — por ejemplo, `C01` y `C02` tenían atributos idénticos pero se esperaban fichas distintas, y un mismo `C02` no podía ser a la vez «doble cumplimiento» y costar 12 fichas con pesos 0.4/0.6. Se corrigió el fixture y la tabla partiendo de la fórmula, no al revés:

  | Caso | Mano (estado) | Fichas por carta | Combos | Score |
  |---|---|---|---|---|
  | R1 | C01,C02,C03 | 10, 10, 5 | `misma-pasion` (+0.25), `puente` (+0.15) | **35** |
  | R2 | C01,C02,C03,C04 | 15, 12, 9, 3 | `doble-cumplimiento-C01` (+5 × 1.5) | **46.5** |
  | R3 sin señal | C01,C02,C04 | 20, 13.2, 3.6 | `triple-cumplimiento-C01` (+8 × 2), `mano-equilibrada` (+0.20) | **63.4** |
  | R3 con `decision_propia` confirmada | C01,C02,C04 | 20, 13.2, 3.6 | anteriores + `decision-propia` (+0.20) | **73.9** |
  | R1 con banca | C01,C02,C03,C05(banca) | 10, 10, 5, 0 | igual que R1 | **35** |
  | R2 con lastre (reducir 25 %) | C01,C02,C03,C05(lastre) | 15, 12, 9, 3.8 | `doble-cumplimiento-C01`, `mano-viable` (+0.30) | **61.5** |
  | R2 con lastre (restar 5) | C01,C02,C03,C05(lastre) | 15, 12, 9, 15 | anteriores; −5 al final | **71.1** |

  Atributos del fixture: `C01` int 4 / pres 3 / acad 3 / pref 2 (técnica, tecnología); `C02` int 4 / pres 2 / acad 1 / pref 1 (universitaria, tecnología); `C03` int 2 / pres 2 / acad 2 / pref 1 (universitaria, salud); `C04` int 0 / pres 1 / acad 1 / pref 0 (técnica, servicios); `C05` = `C01`. Las metas (60/90/125) siguen siendo provisionales: en esta tabla R2 y R3 no alcanzan la meta, y la partida continúa con aviso, según `failPolicy`.
- **Verificación Fase 2**: `npm test` **24/24** (18 de Fase 1 + 6 de score), `npm run build` OK, `npm run lint` OK, `node scripts/verify-engine.ts` 96/96. El test de integración juega 3 rondas completas con el `GameEngine` y comprueba determinismo por semilla.

## 14. Fase 3 — simulador y calibración de metas

- **Simulador** (`scripts/simulate.ts`, `npm run simulate`): para cada perfil P01–P10 y cada bot se juegan **N = 2000** partidas completas con semillas derivadas de una base fija (`20261201`). El desglose se precalcula una vez por perfil/carrera y se inyecta en `crearCalculadorRumbo`; el `GameEngine` y el CSV no se modifican. Se reporta tasa de aprobación, score medio, cuantiles p10/p50/p90 y combos por bot y ronda. Mismo `n`, semilla y configuración ⇒ mismo resultado (ver test de determinismo).
- **Bots** (definición documentada, no inferida por la IA): **Aleatorio** elige entre acciones legales de juego sin usar consejo/chat/señales; **Voraz** mejora la mano por score inmediato (reorden y pares descarte+catálogo entre las 3 mejores cartas por desglose) y sigue la sugerencia al soltar; **Óptimo** evalúa las 8 mejores del catálogo con más pasos y elige al soltar la carta que maximiza la ronda siguiente. El par descarte+catálogo es necesario porque, con los slots llenos, una carta nueva sería banca (R1) o lastre (R2/R3) y no mejoraría por sí sola.
- **Metas finales (recalibradas)**: `metas = {1: 60, 2: 50, 3: 55}` (antes 65/55/58). La fórmula, escalas y bonos de la Fase 2 no cambian; sí cambió el modelo de intereses (§2) para reconocer afinidad por área y puentes de intereses, porque con el modelo anterior P08 y P10 no podían llegar a verde aunque eligieran bien.
- **Bot estudiante** (`scripts/diagnostico-estudiante.ts`): simula una partida realista sin optimizar. Ve el mazo completo en el swipe, conserva las primeras cinco cartas que le atraen (interés o área), roba hasta el tope de cada ronda y suelta la carta sugerida. Es la vara con la que se fijaron las metas: **91 % de rondas en verde** (N=200 por perfil), sin bonos de IA ni cambios de mano. Sirve para comprobar que un jugador que elige por afinidad termina en verde la mayoría de las veces.
- **Verificación**: `npm test` 35/35, `npm run build` OK, `npm run lint` OK.

### Tabla de calibración (N = 100 por perfil y bot; semilla 20261201)

| Bot | R1 aprobado / score medio | R2 aprobado / score medio | R3 aprobado / score medio |
|---|---:|---:|---:|
| Aleatorio | 9.4 % / 49.0 | 53.9 % / 51.8 | 53.7 % / 59.6 |
| Voraz | 100 % / 90.8 | 100 % / 78.0 | 100 % / 93.6 |
| Óptimo | 100 % / 90.8 | 90.0 % / 77.5 | 100 % / 96.9 |
| Estudiante (diagnóstico) | 100 % | 84 % | 93 % |

- Cuantiles p10/p50/p90: Aleatorio R1 25.0/52.5/59.9, R2 33.0/50.7/72.7, R3 29.3/57.2/96.2; Voraz R1 85.5/95.0/95.0, R2 62.4/85.8/111.2, R3 58.1/100.8/121.9; Óptimo igual en R1/R2 y R3 58.1/104.5/121.7.
- Resultado: una partida de estudiante que elige por afinidad cierra la mayoría de rondas en verde, y las decisiones al azar siguen castigadas (9 % en R1). El umbral pedagógico —premiar decisiones razonables sin regalar el verde— queda cubierto sin excluir perfiles.

## 15. Fase 4 — API de Rumbo

- **Hallazgo**: el prompt habla de «añadir a la API existente», pero el repo real no tiene backend (§9 y §11). Se añade un servidor Node mínimo; el handler (`backend/api/servicio.ts`) es transport-agnóstico para que un futuro adaptador Fastify no tenga que reescribir reglas. A petición del usuario, todo el backend se reubicó en `backend/`; el dominio (`GameEngine`, score, combos) sigue en `src/lib/rumbo/`.
- **Dependencia nueva**: `zod@^4.6.7` (era la única forma de cumplir «todas validadas con zod» del §6 del prompt). Se instala con `npm install zod`; `package-lock.json` queda actualizado. El resto del stack no cambia.
- **Contrato**: 9 rutas del §6 del prompt + `crear partida`, `obtener partida`, `catalogo`, `perfiles` y `cerrar` (necesarias para jugar desde un cliente). Bodies con `z.strictObject`: se rechazan campos desconocidos; señales con enum cerrado; errores `{codigo, mensaje}` con `VALIDACION` 400/413, `NO_ENCONTRADO` 404, `RUTA_NO_ENCONTRADA` 404, `METODO_NO_PERMITIDO` 405, `ESTADO_INVALIDO` 409 y `ERROR_INTERNO` 500. Contrato completo en `docs/API.md`.
- **Fuente de verdad**: el repositorio en memoria guarda `PartidaRumbo`; cada comando llama a `GameEngine.dispatch` con `crearCalculadorRumbo()` y devuelve la partida + acciones válidas. La API no calcula score, combos ni transiciones; el cliente no guarda estado propio.
- **R3 no tiene soltar** (ver `FASE_SOLTAR` en `GameEngine`): desde `R3_RESULTADO`, `ronda/siguiente` lleva directo a `REPORTE`. La documentación de la API lo indica para evitar un flujo inválido en el cliente.
- **Costura IA**: `ProveedorIA` con `proveedorIAMock` determinista (solo nombres del CSV, ronda del motor y sugerencia del motor; sin datos externos ni cadena «gratis»). `consejo` y `respuesta` se validan con zod antes de responder, pero no puntúan. El validador anti-alucinación y Google ADK quedan para la Fase 6 (`TODO ADK` en `backend/api/ia.ts`).
- **Carga de datos compartida**: `backend/datos.ts` lee los CSV reales; el simulador y el servidor usan el mismo loader. La app V2 y los estilos no se tocan.
- **Verificación Fase 4**: `npm test` **33/33** (6 tests nuevos de API, incluyendo HTTP real, validación zod, comodines, flujo P09 y determinismo), `npm run build` OK, `npm run lint` OK, `node scripts/verify-engine.ts` 96/96 y smoke de `npm run api` con `curl`.

## 16. Fase 5 — front jugable de Rumbo (móvil primero)

- **Ruta aislada**: la nueva dinámica se abre en `#/rumbo` desde una tarjeta de Inicio; la app V2 (`#/`, `#/swipe`, `#/mano`, `#/reporte`) sigue intacta. El tablero consume solo la API (`src/lib/rumbo/cliente.ts` + `src/state/useRumbo.ts`); el `GameEngine` sigue siendo la única fuente de verdad.
- **Proxy de desarrollo**: `vite.config.ts` redirige `/api` a `http://localhost:3001`. La API debe estar arrancada con `npm run api`; si no responde, la pantalla muestra un aviso con instrucciones y un botón de reintento.
- **Sin dependencias nuevas de UI**: no se añade Zustand ni una librería de drag. El estado de servidor vive en el hook (`useState` + `fetch`) y el reorden se hace con botones ◀/▶ accesibles (el arrastre queda para la Fase 7). `playwright-core` se usó solo para la verificación manual y no quedó en `package.json`.
- **Meta visible en ajuste**: `BarraScore` lee `RUMBO_CONFIG.metas` solo para mostrar el número necesario antes de jugar; el score, combos y resultado siempre vienen del servidor. El front no recalcula fichas ni transiciones.
- **Animación de score**: las fichas por carta y las filas del resultado aparecen con CSS; el total se cuenta con `requestAnimationFrame` (~900 ms). Con `prefers-reduced-motion` se muestra el valor final sin animación. El componente se remonta por ronda (`key`) para reiniciar el conteo.
- **Modal de soltar no bloqueante**: se abre al entrar en `R*_SOLTAR`, se puede cerrar y reabrir desde la tarjeta de decisión. Ofrece soltar la sugerida, conservarla o elegir otra; conservar deja la carta marcada como lastre (ancla + "25 %").
- **Carta IA (mock)**: el panel permite pedir consejo (1 por ronda) y conversar (≤8 mensajes por ronda) contra `backend/api/ia.ts`. Las señales propuestas se pueden confirmar en R3; el mock no propone señales, así que la sección no aparece hasta la Fase 6. El chat no se persiste fuera de la partida.
- **Persistencia de sesión**: `sessionStorage` guarda solo el `id` de la partida para reanudarla al recargar. "Nueva partida" limpia ese id y vuelve al setup.
- **Verificación Fase 5**: `npm test` **34/34**, `npm run build` OK, `npm run lint` OK (0 warnings), y recorrido P09 completo con Chromium a 360×780: setup → 5 cartas → consejo y chat → catálogo (6 cartas) → descarte (vuelve a 5) → reorden → R1 (resultado y modal de soltar) → R2 (tope 4) → R3 (tope 3) → reporte con 3 caminos. También se verificó el camino "No, conservarla": 1 carta con lastre y su sello "25 %". Sin errores de consola.
- **Límites**: tablet/PC de 3 zonas, teclado completo y e2e automatizado quedan para la Fase 7/8. La IA real y el validador anti-alucinación, para la Fase 6.

## 17. Fase 5.1 — flujo único y mano heredada del swipe

- **Ruta única**: `#/` (inicio y elección de perfil) → `#/swipe` (conservar/descartar) → `#/rumbo` (3 rondas y reporte). Se retiraron `#/mano`, `#/catalogo` y `#/reporte` junto con sus pantallas (`screens/Mano.tsx`, `screens/Catalogo.tsx`, `screens/Reporte.tsx`) y los componentes que solo ellas usaban (`BarraRonda`, `Mano`, `Pilas`, `CatalogoCompleto`, `ReporteFamilia`).
- **Por qué**: la mesa de Rumbo ya cubre mano, catálogo, comodines, IA y reporte. Mantener dos interfaces de juego duplicaba estado (`useGame` local vs. API) y permitía llegar a una pantalla intermedia sin partida de Rumbo. El motor V2 queda solo como lo que alimenta el swipe (`useGame`, `game.ts`); sus métodos de ejes no se usan desde la UI.
- **Mano heredada**: `POST /api/partidas` acepta `cartasIniciales: string[]` (máx. 5). `GameEngine.crearPartida` las coloca primero, ignora ids inexistentes o repetidos y rellena hasta `manoInicial` (5) con el reparto determinista de siempre; el mazo excluye todas las cartas en mano. `Swipe` llama a `clienteRumbo.crear(perfil, undefined, partida.mano)` y solo después cierra el swipe local, de modo que un fallo de API no pierde la elección.
- **Perfil propio**: el mismo endpoint acepta `perfil` completo (validado con zod, mismos campos del CSV) además de `perfilId`; sirve para el formulario del inicio, que antes dejaba la partida de Rumbo sin crear. Enviar ambos devuelve 400.
- **Arte de la mesa**: la Carta IA usa el SVG completo `assets/cards/carta-ia.svg` y el mazo el reverso `assets/cards/card-back.svg`.
- **Ajuste posterior (mesa según boceto)**:
  - **Arranque automático**: el swipe cierra la fase al conservar la quinta carta o al agotar la baraja. `Swipe` detecta ese cierre, crea la partida con `cartasIniciales` y navega a `#/rumbo` sin botón intermedio; también se guarda la mano en `sessionStorage` (`rumbo-arranque`) para reabrir la mesa con las mismas cartas si la API pierde la partida al reiniciarse. Se eliminó la pantalla de perfiles de `#/rumbo`; si no hay partida ni mano guardada, la pantalla solo invita a volver al inicio.
  - **Mesa sin pasos de ronda**: la cabecera es centrada (RUMBO, `Ronda N`, SCORE y meta) y ya no muestra la barra R1/R2/R3 ni el bloque "Arma tu mano". La mano va arriba con cartas más grandes; abajo, comodines apilados, Carta IA y mazo con reverso, más las indicaciones de clic izquierdo (robar) y clic derecho (hablar/consejo).
  - **Compatibilidad bajo demanda**: el desglose /12 queda oculto por defecto y se abre con "Ver compatibilidad" por carta, para no sesgar la elección hacia lo que más puntúa. La Carta IA muestra primero Hablar y después Consejo.
  - **Inicio**: se quitó el aviso de "esto no está en el catálogo", se movió "Cómo funciona" debajo de "Cómo se juega" y los perfiles quedaron al final de la página.
  - **Animaciones del swipe**: arrastre con inercia (umbral por distancia o velocidad), carta que se apoya/inclina, siguiente carta que emerge desde atrás, sellos *Conservar/Descartar* que se estampan, tinte y sombra laterales, salida volando (240 ms) antes de ejecutar la acción, resorte al soltar sin decidir y carrusel de reposo. Los botones usan la misma animación (`accionExterna`). Todo respeta `prefers-reduced-motion`.
  - **Mesa**: el mazo usa el mismo tamaño que la Carta IA (76 px de ancho, relación 300×420 del SVG), la pila y la Carta IA comparten fila con los comodines, y la columna de comodines se acortó para no dejar hueco. En 1000 px el tablero pasa a 760 px.
  - **Compatibilidad legible**: el /12 se acompaña de una banda verde (`Encaja con tu perfil`, ≥8), aqua (`Encaja en parte`, ≥6) o neutra (`Para explorar`). Las barras por factor se pintan en verde/aqua/gris según el porcentaje. No se usa ámbar para no confundir una carta floja con una decisión del jugador.
  - **Descarte bloqueado**: cuando quedan 3 cartas en total, el botón y el gesto de descartar se deshabilitan (antes el motor rechazaba y solo aparecía un aviso).
- **Verificación**: `npm test` 35/35, `npm run build` OK, `npm run lint` OK y recorrido con Playwright/Chromium: 5 cartas abren la mesa solas, el corte con 3 cartas también, el mazo suma una carta, el desglose está oculto hasta pulsar el botón y el menú de clic derecho abre Hablar/Consejo en ese orden. Capturas revisadas en 360, 430 y 1280 px sin desborde horizontal. Partida completa de P08 con elecciones de estudiante: 3/3 rondas en verde y reporte correcto.

## 18. Mano grande, animación de puntaje y chat lateral

- **Tamaño de carta**: 92/104/128/150 px (móvil/400/560/1000). El abanico conserva rotación y
  solape, pero con más ancho y altura para que el arte sea legible. El tablero de escritorio sube a
  1080 px para no desaprovechar la pantalla.
- **Multiplicador por carta**: `puntaje.ts` ya calcula `multiplicadorGlobal` y `bonoPlano` por
  carta. La UI solo los pinta (`ExplicacionCarta.multiplicador/bonoPlano`); la tira del resultado
  suma fichas + bonos y usa el multiplicador mayor, que es el que aplica a las cartas activas.
  Banca y lastre quedan en ×1 y 0 bono, así que nunca inflan la animación.
- **5 consejos por ronda**: reemplazan al consejo único. Se cuentan por ronda
  (`consejosPorRonda`) y la API recibe `indice` para no repetir el mismo texto. Es información, no
  una acción automática: el jugador sigue decidiendo.
- **Chat sin límite**: se eliminó `chatIA` de comodines. El chat no puntúa ni modifica la partida,
  solo agrega mensajes; por eso no hay razón pedagógica para limitarlo por ronda. Las señales de
  R3 siguen requiriendo confirmación explícita.
- **Panel lateral**: se implementa como variante de `BottomSheet` (`lateral`) para reutilizar
  foco, cierre y cabecera. En ≥1000 px se fija a la derecha, el overlay deja de interceptar clics y
  el `body` reserva 380 px; en móvil se mantiene la hoja inferior. Se prefirió esto a un layout de
  dos columnas permanente para no romper el resto de rutas ni el ancho de la app.
- **Verificación**: build, lint y 35/35 tests. Revisión visual con Chromium a 1440×950 y
  390×844: sin desborde horizontal ni errores de consola. Se movieron los sellos de fichas y
  multiplicador al borde izquierdo visible de cada carta (el derecho queda bajo la siguiente en el
  abanico) y en móvil los botones de cabecera pasan a una fila propia para no pisar «RUMBO».
