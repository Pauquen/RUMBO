# Carta IA con Google ADK (TypeScript)

La Carta IA de Rumbo **nunca puntúa las rondas**: solo aconseja, evalúa presiones de
contexto y propone señales que el jugador confirma. El modo real se elige en `.env`
(`RUMBO_IA_MODE=mock|live`): sin llave corre la plantilla determinista de
`backend/api/ia.ts`; con llave se llama a un proveedor compatible con OpenAI y el
mock queda como respaldo. Este documento deja el lugar exacto donde entra tu API de
Google ADK para probarla y desplegarla en la nube.

## Dónde vive

| Pieza | Archivo | Estado |
|---|---|---|
| Contrato y arranque en la nube | `backend/api/adk.ts` | **stub marcado `TODO ADK`** |
| Proveedor de la Carta IA | `backend/api/ia.ts` (`ProveedorIA`) | mock + `live` con respaldo |
| Carga de `.env` y modo | `backend/api/entorno.ts` | `RUMBO_IA_MODE`, `RUMBO_IA_*` |
| Llamada HTTP al modelo | `backend/api/llm.ts` | OpenAI-compatible, timeout y 1 reintento |
| Validación de la salida | `backend/api/contratos.ts` (zod) | valida `consejo`, `chat` y evaluación |

Las rutas no cambian: `POST /api/partidas/:id/ia/consejo`, `/ia/chat` y
`/ia/senales`. El servidor sigue siendo la única fuente de verdad; el agente
recibe solo el contexto cerrado del motor (mano, desglose, ronda, meta, alertas) y
nunca datos personales reales.

## Contrato previsto

```jsonc
// POST /ia/consejo y /ia/chat (cuerpo que recibe el agente)
{
  "estado": {
    "ronda": 2,
    "meta": 50,
    "mano": [{ "carreraId": "C05", "estado": "activa" }],
    "desglose": [{ "carreraId": "C05", "intereses": 4, "presupuesto": 2.5 }],
    "senalesConfirmadas": ["decision_propia"]
  },
  "mensaje": "Me preocupa no poder pagar la pensión"
}

// Respuesta que valida zod antes de salir al cliente
{
  "texto": "Tu mano entra en presupuesto...",
  "senales": ["miedo_economico"]
}
```

`SenalContexto` es un enum cerrado: `decision_propia`, `presion_familiar`,
`estereotipo_de_genero`, `estereotipo_de_prestigio`, `miedo_economico`,
`sin_informacion`. Si el agente devuelve algo fuera del enum o un texto que
inventa carreras, pensiones o un puntaje, se descarta y se responde con la
plantilla mock.

## Variables de entorno (solo servidor)

```bash
# Proveedor compatible con OpenAI (lo usa la Carta IA en modo live)
RUMBO_IA_MODE=live
RUMBO_IA_API_URL=https://api.openai.com/v1
RUMBO_IA_API_KEY=<llave del proveedor del modelo>
RUMBO_IA_MODEL=gpt-4o-mini

# Servidor de agentes de Google ADK (opcional, para el adaptador)
RUMBO_ADK_URL=https://<servicio>-<hash>.<region>.run.app
RUMBO_ADK_AGENT=rumbo_orientador
RUMBO_ADK_API_KEY=<llave del agente>
```

`cargarEntorno()` lee `.env` al arrancar y `configAdkDesdeEntorno` en
`backend/api/adk.ts` obtiene `RUMBO_ADK_*`; si falta una, la API sigue en modo mock
y lo indica en el log. Nunca expongas estas llaves en el bundle del navegador ni
en `VITE_*`. El modo `live` del proveedor OpenAI-compatible ya está implementado;
ADK queda como adaptador opcional.

## Probar en local

1. Crea el agente en TypeScript con ADK y define su instrucción (rol de
   orientador, tono empático, prohibido puntuar o inventar carreras).
2. Arráncalo:
   ```bash
   adk web        # interfaz de pruebas en http://localhost:8000
   adk api_server # API HTTP para conectar con Rumbo
   ```
3. Prueba el contrato sin tocar el juego:
   ```bash
   curl -s -X POST localhost:8000/... -H 'content-type: application/json' \
     -d '{"estado":{...},"mensaje":"..."}'
   ```
4. Implementa `consultarAgente` en `backend/api/adk.ts` con timeout (~8 s), un
   reintento y validación zod.
5. Define `RUMBO_IA_MODE=live` en `.env` y corre `npm run api` + `npm test`. Los
   tests de `tests/rumbo/api.test.ts` no deben depender de la red: crean el
   servicio sin proveedor y usan la plantilla.

## Desplegar en la nube

1. Despliega el agente (`adk deploy cloud_run` o el flujo de tu proyecto) con
   `--no-allow-unauthenticated` si solo lo llama tu API.
2. Guarda `RUMBO_IA_API_KEY` (y `RUMBO_ADK_*` si usas el adaptador) como secretos
   del servicio de la API de Rumbo.
3. Publica la API (Cloud Run, Fly.io, etc.) y verifica:
   - `POST /api/partidas/:id/ia/chat` responde con `respuesta` y `senales`.
   - El juego cae a `mock` si el proveedor falla, expira o responde fuera de contrato.
   - El informe final no cambia: sigue saliendo del motor, no del agente.

## Checklist antes de producción

- [ ] El agente no recibe nombre, colegio, ciudad ni textos libres fuera del chat.
- [ ] La salida se filtra con zod y con el enum cerrado de señales.
- [ ] Errores y timeouts caen a la plantilla mock sin bloquear la partida.
- [ ] Costo y latencia medidos con una partida completa (3 rondas, 5 consejos).
- [ ] Una prueba manual confirma que las señales propuestas no restan puntos.
