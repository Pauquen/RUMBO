import type { EntornoIa } from './entorno.ts';
import { iaEnVivoLista } from './entorno.ts';

export interface OpcionesLlm {
  sistema: string;
  usuario: string;
  /** Pide JSON al proveedor (evaluación y salidas estructuradas). */
  json?: boolean;
  temperatura?: number;
  /** Tiempo máximo por intento; si expira se usa la plantilla local. */
  esperaMs?: number;
}

interface RespuestaChatCompletion {
  choices?: { message?: { content?: unknown } }[];
}

const ESPERA_POR_DEFECTO = 9_000;
const INTENTOS = 2;

function urlChat(entorno: EntornoIa): string {
  const base = entorno.url ?? '';
  return /\/chat\/completions\/?$/.test(base) ? base : `${base}/chat/completions`;
}

async function pedir(entorno: EntornoIa, opciones: OpcionesLlm): Promise<string | null> {
  const cuerpo = {
    model: entorno.modelo,
    messages: [
      { role: 'system', content: opciones.sistema },
      { role: 'user', content: opciones.usuario },
    ],
    temperature: opciones.temperatura ?? 0.3,
    ...(opciones.json ? { response_format: { type: 'json_object' } } : {}),
  };

  const respuesta = await fetch(urlChat(entorno), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${entorno.clave ?? ''}`,
    },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(opciones.esperaMs ?? ESPERA_POR_DEFECTO),
  });
  if (!respuesta.ok) return null;

  const datos = (await respuesta.json()) as RespuestaChatCompletion;
  const texto = datos.choices?.[0]?.message?.content;
  return typeof texto === 'string' && texto.trim() ? texto.trim() : null;
}

/**
 * Llamada genérica a un proveedor compatible con OpenAI. Devuelve `null` ante
 * cualquier fallo (red, timeout, HTTP, formato): quien llama cae a la plantilla
 * determinista, de modo que el juego nunca se bloquea por la IA.
 */
export async function consultarLlm(
  entorno: EntornoIa,
  opciones: OpcionesLlm,
): Promise<string | null> {
  if (!iaEnVivoLista(entorno)) return null;
  for (let intento = 0; intento < INTENTOS; intento += 1) {
    try {
      const texto = await pedir(entorno, opciones);
      if (texto) return texto;
    } catch {
      // Reintento y, si vuelve a fallar, la plantilla local responde.
    }
  }
  return null;
}
