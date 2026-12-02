/**
 * Punto de integración previsto con Google ADK (TypeScript).
 *
 * Hoy la Carta IA resuelve su proveedor desde `.env` (`RUMBO_IA_MODE`): sin
 * llave usa la plantilla local y con llave un proveedor compatible con OpenAI.
 * Cuando exista el agente en ADK:
 *
 * 1. Implementar `ProveedorIA` en `ia.ts` usando `consultarAgente` de este archivo.
 * 2. Leer la configuración con `configAdkDesdeEntorno` al arrancar la API y
 *    caer a `RUMBO_IA_MODE=mock` si faltan variables.
 * 3. Validar la respuesta del agente con zod en `contratos.ts` antes de enviarla
 *    al cliente: la IA nunca puntúa ni inventa carreras o pensiones.
 *
 * Contrato previsto (servidor `adk api_server`, local o Cloud Run):
 *   POST /api/partidas/:id/ia/consejo   -> { partida, acciones, consejo }
 *   POST /api/partidas/:id/ia/chat      -> { partida, acciones, respuesta }
 *   POST /api/partidas/:id/ia/senales   -> { partida, acciones }
 *
 * Ver `docs/ADK.md` para probar en local y desplegar en la nube.
 */

import { leerEntornoAdk } from './entorno.ts';

export type ConfigAdk = NonNullable<ReturnType<typeof leerEntornoAdk>>;

export interface SolicitudAdk {
  /** Contexto cerrado del motor: mano, desglose, ronda, meta y alertas. */
  estado: Record<string, unknown>;
  /** Texto del estudiante (chat o pregunta del consejo). */
  mensaje: string;
}

export interface RespuestaAdk {
  texto: string;
  /** Señales propuestas; el jugador debe confirmarlas antes de que cuenten. */
  senales?: string[];
}

/**
 * Lee la configuración del agente desde `.env` (nunca del bundle del navegador):
 *   RUMBO_ADK_URL=https://<servicio>-<hash>.<region>.run.app
 *   RUMBO_ADK_AGENT=rumbo_orientador
 *   RUMBO_ADK_API_KEY=<llave del proveedor del modelo>
 * `cargarEntorno()` en `entorno.ts` deja esas variables disponibles.
 */
export function configAdkDesdeEntorno(
  env: NodeJS.ProcessEnv = process.env,
): ConfigAdk | null {
  return leerEntornoAdk(env);
}

/**
 * TODO ADK: reemplazar este cuerpo por una llamada al servidor de agentes
 * (`POST {url}/apps/{agente}/users/{usuario}/sessions/...`), con timeout,
 * un reintento y validación zod de la salida. Sin red, la API debe responder
 * `{ codigo: 'IA_NO_CONFIGURADA' }` y el front seguir usando el modo mock.
 */
export async function consultarAgente(
  _config: ConfigAdk,
  _solicitud: SolicitudAdk,
): Promise<RespuestaAdk> {
  throw new Error('Google ADK aún no está conectado a la API de Rumbo.');
}
