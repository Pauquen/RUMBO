# API de Rumbo (Fase 4)

El repo no tenía backend (ver `DECISIONES.md` §9 y §11), así que esta fase añade un servidor Node mínimo. El handler es transport-agnóstico (`crearServicioRumbo`) y el adaptador HTTP (`backend/api/servidor-http.ts`) es delgado: migrar a Fastify solo requiere sustituir el adaptador. Todo el backend vive en `backend/`.

**El servidor es la única fuente de verdad.** El cliente envía comandos, nunca calcula ni guarda el estado. Todas las respuestas de comando incluyen la `partida` completa y `acciones` (eventos válidos según `GameEngine`). `GameEngine` + `crearCalculadorRumbo` producen fases, topes, banca/lastre, fichas, combos y resultados.

## Arranque

```bash
npm install
cp .env.example .env   # opcional: sin .env todo corre en modo mock
npm run api            # http://localhost:3001, RUMBO_API_PORT configurable
```

La API carga `.env` al arrancar (`backend/api/entorno.ts`). Las variables de la Carta IA son `RUMBO_IA_MODE` (`mock` o `live`), `RUMBO_IA_API_URL`, `RUMBO_IA_API_KEY` y `RUMBO_IA_MODEL`; con `RUMBO_IA_MODE=live` y URL y llave completas, el backend llama a tu proveedor compatible con OpenAI y, si falla o expira, responde con la plantilla determinista. Sin red ni llave, el juego funciona igual en modo `mock`.

Nunca pongas llaves en variables `VITE_*`: terminan en el navegador. El cliente solo lee `VITE_RUMBO_API_URL` (vacía usa el proxy de Vite). El contrato de ADK, sus variables (`RUMBO_ADK_*`), las pruebas en local y el despliegue están en `backend/api/adk.ts` y `docs/ADK.md`.

## Convenciones

- `Content-Type: application/json`. Cuerpo JSON cerrado: se rechazan campos desconocidos.
- Errores: `{ "codigo": "...", "mensaje": "..." }`.

| Código | HTTP | Cuándo |
|---|---:|---|
| `VALIDACION` | 400 / 413 | Body inválido con zod, JSON malformado o cuerpo demasiado grande |
| `NO_ENCONTRADO` | 404 | Perfil o partida inexistente |
| `RUTA_NO_ENCONTRADA` | 404 | Ruta desconocida |
| `METODO_NO_PERMITIDO` | 405 | Ruta existente con otro método |
| `ESTADO_INVALIDO` | 409 | Acción fuera de fase, comodín agotado, etc. (lo rechaza el motor) |
| `ERROR_INTERNO` | 500 | Fallo inesperado; no expone detalles |

Las respuestas de IA se validan con zod antes de enviarse (`consejoSchema`, `respuestaChatSchema`). Los datos (`carreras`, `perfiles`) salen de `src/data/*.csv`; no se inventan carreras, sueldos ni señales.

## Rutas

| Método | Ruta | Body | Respuesta |
|---|---|---|---|
| GET | `/api/catalogo` | — | `{ carreras }` |
| GET | `/api/perfiles` | — | `{ perfiles }` |
| POST | `/api/partidas` | `{ perfilId \| perfil, semilla?, cartasIniciales? }` | `201 { partida, acciones }` |
| GET | `/api/partidas/:id` | — | `{ partida, acciones }` |
| POST | `/api/partidas/:id/robar` | `{}` | `{ partida, acciones }` |
| POST | `/api/partidas/:id/comodin/descarte` | `{ cartaId, reponer? }` | `{ partida, acciones }` |
| POST | `/api/partidas/:id/comodin/catalogo` | `{ carreraId }` | `{ partida, acciones }` |
| POST | `/api/partidas/:id/reordenar` | `{ cartaId, indiceDestino }` | `{ partida, acciones }` (solo en ajuste) |
| POST | `/api/partidas/:id/ronda/jugar` | `{}` | `{ partida, acciones }` con resultado de la ronda |
| POST | `/api/partidas/:id/ronda/soltar` | `{ accion: "soltar"\|"conservar", cartaId }` | `{ partida, acciones }` (R1/R2) |
| POST | `/api/partidas/:id/ronda/siguiente` | `{}` | `{ partida, acciones }` (avanza o marca lastre) |
| POST | `/api/partidas/:id/ia/consejo` | `{}` | `{ partida, acciones, consejo }` (1 por ronda) |
| POST | `/api/partidas/:id/ia/chat` | `{ mensaje }` | `{ partida, acciones, respuesta }` (≤500 caracteres) |
| POST | `/api/partidas/:id/ia/senales` | `{ ids: SenalContexto[] }` | `{ partida, acciones }` (guarda `evaluacionPresiones`) |
| POST | `/api/partidas/:id/cerrar` | `{}` | `{ partida, acciones: [] }` |

`semilla` acepta cadena o entero. Enviarla hace el reparto reproducible; omitirla usa la hora actual. `reponer` en el descarte es opcional (por defecto `false`, según `RUMBO_CONFIG`).

`POST /api/partidas` acepta **o** `perfilId` (P01–P10 del CSV) **o** `perfil` completo (mismos campos, para el formulario propio); enviar ambos o ninguno devuelve 400. `cartasIniciales` (máx. 5) son las cartas conservadas en el swipe: abren la mano tal cual y el reparto determinista completa hasta 5, sin repetirlas ni dejarlas en el mazo.

```bash
curl -s -X POST localhost:3001/api/partidas \
  -H 'content-type: application/json' \
  -d '{"perfilId":"P09","cartasIniciales":["C05","C12","C33"]}'
# → mano: C05, C12, C33 + 2 cartas de reparto
```

`SenalContexto` es un enum cerrado: `decision_propia`, `presion_familiar`, `estereotipo_de_genero`, `estereotipo_de_prestigio`, `miedo_economico`, `sin_informacion`. La IA **nunca puntúa las rondas**: `consejo` y `respuesta` son informativos, y solo las señales confirmadas por el jugador se evalúan.

Al confirmar señales, el backend pide a la IA una lectura de presiones y guarda `partida.evaluacionPresiones` (`puntajeAutonomia` 0–100, `nivelPresion`, `lectura`, `recomendaciones`, `origen`). Ese índice es contextual: **no modifica fichas, metas ni finales**. Si el jugador llega al informe sin confirmar señales, la evaluación se genera automáticamente al pasar a `REPORTE`.

En fase `REPORTE`, `POST /ia/chat` responde con el contexto completo del informe (tres rutas, resultados de rondas y evaluación). En el resto de fases responde como Carta IA de la partida.

## Ejemplo: partida completa con P09

```bash
curl -s -X POST localhost:3001/api/partidas \
  -H 'content-type: application/json' \
  -d '{"perfilId":"P09","semilla":"demo-p09"}'
# → { "partida": { "id": "P09-...", "fase": "R1_AJUSTE", "mano": [...] }, "acciones": [...] }

ID='P09-...'  # el id devuelto
curl -s -X POST "localhost:3001/api/partidas/$ID/ia/consejo" -H 'content-type: application/json' -d '{}'
curl -s -X POST "localhost:3001/api/partidas/$ID/ronda/jugar" -H 'content-type: application/json' -d '{}'
curl -s -X POST "localhost:3001/api/partidas/$ID/ronda/soltar" \
  -H 'content-type: application/json' \
  -d '{"accion":"soltar","cartaId":"<sugerenciaSoltar del resultado>"}'
curl -s -X POST "localhost:3001/api/partidas/$ID/ronda/siguiente" -H 'content-type: application/json' -d '{}'
```

En R1 y R2, la secuencia es `jugar → siguiente` (entra en la fase de soltar) `→ soltar → siguiente` (avanza de ronda). En R3 **no hay fase de soltar**: `jugar → siguiente` lleva directo a `REPORTE`, con `finales` de longitud 3 y `metasNoAlcanzadas` marcadas si aplica. Fallar una meta **no bloquea** la partida.

## Cliente inválido

```bash
curl -i -X POST localhost:3001/api/partidas \
  -H 'content-type: application/json' \
  -d '{"perfilId":"P09","extra":true}'
# 400 { "codigo": "VALIDACION", "mensaje": "extra: Unrecognized key: \"extra\"" }
```

## Fuera de alcance en esta fase

- Generación real de la Carta IA, validador anti-alucinación y persistencia (Fases 6 y 8).
- UI y e2e (Fases 5, 7 y 8). El front V2 sigue usando su estado local hasta la Fase 5.
- Autenticación: la API es local y no envía datos del jugador a ningún proveedor en modo `mock`.
