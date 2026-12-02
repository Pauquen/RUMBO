import type { Carrera, Desglose, Perfil } from '../types.ts';
import { explicarCarrera } from '../engine/explanations.ts';
import { BASE_API } from '../rumbo/cliente.ts';
import { validateAiText } from './validate.ts';

export interface LlmRequest {
  system: string;
  json: unknown;
}

export interface LlmProvider {
  mode: 'template' | 'live';
  generate(request: LlmRequest): Promise<string>;
}

export interface ExplicacionInput {
  carrera: Carrera;
  perfil: Perfil;
  desglose: Desglose;
}

export const SYSTEM_PROMPT = `Solo puedes usar los datos del JSON recibido.
Prohibido citar sueldos, ciudades, universidades o cifras que no estén presentes en el JSON.
Escribe 2 o 3 líneas, en español, con tono cercano y sin juicios.
No decidas por el estudiante: explica por qué la opción puede encajar y qué revisar.
Responde solo texto, sin markdown ni viñetas.`;

export class TemplateProvider implements LlmProvider {
  mode = 'template' as const;

  async generate(request: LlmRequest): Promise<string> {
    const payload = request.json as {
      tipo?: string;
      carrera?: Carrera;
      perfil?: Perfil;
      desglose?: Desglose;
    };
    if (payload.tipo === 'explicacion' && payload.carrera && payload.perfil && payload.desglose) {
      return explicarCarrera(payload.carrera, payload.perfil, payload.desglose).join(' ');
    }
    return '';
  }
}

export class RemoteLlmProvider implements LlmProvider {
  mode = 'live' as const;
  endpoint: string;

  // La URL sale de `.env` (VITE_RUMBO_API_URL); vacía usa el proxy de Vite.
  constructor(endpoint = `${BASE_API}/api/ia/explicar`) {
    this.endpoint = endpoint;
  }

  async generate(request: LlmRequest): Promise<string> {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!response.ok) {
      throw new Error(`La API de IA respondió ${response.status}.`);
    }
    const data = (await response.json()) as { texto?: string };
    if (!data.texto) throw new Error('La API de IA no devolvió texto.');
    return data.texto;
  }
}

export const templateProvider = new TemplateProvider();

/**
 * Ejecuta el proveedor y valida la salida. Si la IA inventa datos, cae a plantilla.
 * El modo template no se valida contra sí mismo: es la fuente segura.
 */
export async function generarExplicacion(
  input: ExplicacionInput,
  provider: LlmProvider = templateProvider,
): Promise<string> {
  const fallback = explicarCarrera(input.carrera, input.perfil, input.desglose).join(' ');
  try {
    const raw = await provider.generate({
      system: SYSTEM_PROMPT,
      json: {
        tipo: 'explicacion',
        carrera: input.carrera,
        perfil: input.perfil,
        desglose: input.desglose,
      },
    });
    if (!raw.trim() || provider.mode === 'template') return raw.trim() || fallback;
    const validation = validateAiText(raw, input.carrera, input.perfil);
    return validation.ok ? raw.trim() : fallback;
  } catch {
    return fallback;
  }
}
