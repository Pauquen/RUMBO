# Carta IA con Google ADK

La Carta IA de Rumbo **nunca puntúa las rondas**: solo aconseja, evalúa presiones de
contexto y propone señales que el jugador confirma. Corre como `LlmAgent` de
**Google ADK** dentro de la misma API de Node (no hay un segundo servicio que
desplegar) y usa un modelo de Gemini con la llave de Google AI Studio.

## Dónde vive

| Pieza | Archivo | Qué hace |
|---|---|---|
| Agente ADK | `backend/api/adk.ts` | `LlmAgent` + `InMemoryRunner`, herramienta `consultar_catalogo` que lee el CSV |
| Proveedor de la Carta IA | `backend/api/ia.ts` (`ProveedorIA`) | prompts, contexto del motor y respaldo a plantilla |
| Carga de `.env` y modo | `backend/api/entorno.ts` | `RUMBO_IA_MODE`, `RUMBO_IA_PROVIDER`, `RUMBO_IA_*` |
| Transporte alternativo | `backend/api/llm.ts` | endpoint compatible con OpenAI (opcional) |
| Validación de la salida | `backend/api/contratos.ts` (zod) | valida `consejo`, `chat` y evaluación |
| Prueba punta a punta | `scripts/probar-ia-live.ts` (`npm run ia:check`) | agente directo + las cuatro rutas de la API |

Las rutas no cambian: `POST /api/partidas/:id/ia/consejo`, `/ia/chat` y `/ia/senales`.
El servidor sigue siendo la única fuente de verdad; el agente recibe solo el
contexto cerrado del motor (perfil, mano con afinidad, ronda, meta, resultados,
finales y evaluación de presiones) y nunca datos personales reales.

## Qué puede hacer el agente

- **Consejo de ronda**: comenta la mano, el combo que conviene y qué carta pesa
  menos, sin elegir por el estudiante.
- **Chat de la partida**: responde dudas de costo, familia, combos o puntaje con
  los datos del motor.
- **Evaluación de presiones**: devuelve JSON estricto
  (`puntajeAutonomia`, `nivelPresion`, `lectura`, `recomendaciones`) que se valida
  con zod y se guarda con `origen: 'agente'`.
- **Chat del informe**: conoce las tres rutas finales y la evaluación, y ayuda a
  conversar la decisión final en familia.
- **Catálogo**: la herramienta `consultar_catalogo` lee
  `src/data/manantial-carreras.csv` por nombre, área, interés o salida laboral;
  así los costos, requisitos y duraciones citados salen del archivo real.

Si el agente falla, expira (12 s, dos intentos) o responde fuera de contrato, la
API responde con la plantilla determinista: la partida nunca se bloquea.

## Variables de entorno (solo servidor)

```bash
RUMBO_IA_MODE=live
RUMBO_IA_PROVIDER=adk            # adk (por defecto) | openai
RUMBO_IA_API_KEY=<llave de AI Studio>
RUMBO_IA_MODEL=gemini-3.5-flash-lite

# Solo con RUMBO_IA_PROVIDER=openai
RUMBO_IA_API_URL=https://api.openai.com/v1
```

Nunca expongas estas variables en `VITE_*`: terminan en el navegador. La API lee
`.env` al arrancar y calienta el cliente de ADK en segundo plano para que la
primera carta no espere el arranque en frío.

## Probar en local

```bash
npm run api          # log esperado: IA=adk · gemini-... · .env
npm run ia:check     # agente directo + consejo, chat, presiones e informe
```

`ia:check` distingue un fallo del proveedor de una API que sigue respondiendo con
la plantilla (por ejemplo, si no reiniciaste `npm run api`). Los tests de
`tests/rumbo/api.test.ts` no tocan la red: crean el servicio sin proveedor.

## Desplegar en la nube

1. La API (`backend/api/servidor.ts`) y los estáticos (`dist/`) viajan en el mismo
   contenedor; ver `Dockerfile` y `docs/DESPLIEGUE.md`.
2. Guarda `RUMBO_IA_API_KEY` como secreto del servicio, nunca en la imagen.
3. Verifica en producción:
   - `POST /api/partidas/:id/ia/chat` responde con `respuesta` y `senales`.
   - El log de arranque muestra `IA=adk · <modelo>` y no `mock`.
   - Si el proveedor falla, el juego sigue con la plantilla.

## Checklist antes de producción

- [x] El agente no recibe nombre, colegio ni ciudad, solo el contexto del motor.
- [x] La salida se valida con zod y el enum cerrado de señales.
- [x] Errores y timeouts caen a la plantilla mock sin bloquear la partida.
- [ ] Costo y latencia medidos con una partida completa (3 rondas, 5 consejos).
- [ ] Una prueba manual confirma que las señales propuestas no restan puntos.
