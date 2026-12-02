import type { Carrera, Perfil } from '../types.ts';
import type { EventoRumbo, PartidaRumbo, SenalContexto } from './types.ts';

/** Id de la partida de RUMBO que se reanuda al recargar (solo el id, no el estado). */
export const CLAVE_PARTIDA_RUMBO = 'rumbo-dinamica-id';

/** Mano que sale del swipe, para abrir la mesa sin pedir nada más. */
export const CLAVE_ARRANQUE_RUMBO = 'rumbo-arranque';

interface ArranqueRumbo {
  perfil: Perfil;
  cartas: string[];
}

export function guardarArranqueRumbo(perfil: Perfil, cartas: string[]): void {
  try {
    sessionStorage.setItem(CLAVE_ARRANQUE_RUMBO, JSON.stringify({ perfil, cartas }));
  } catch {
    // Sin sessionStorage la mesa sigue funcionando con la partida ya creada.
  }
}

export function leerArranqueRumbo(): ArranqueRumbo | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE_ARRANQUE_RUMBO);
    if (!crudo) return null;
    const datos = JSON.parse(crudo) as Partial<ArranqueRumbo>;
    if (!datos.perfil || !Array.isArray(datos.cartas)) return null;
    return { perfil: datos.perfil, cartas: datos.cartas.filter((id) => typeof id === 'string') };
  } catch {
    return null;
  }
}

export function olvidarArranqueRumbo(): void {
  try {
    sessionStorage.removeItem(CLAVE_ARRANQUE_RUMBO);
  } catch {
    // Nada que limpiar.
  }
}

/** Todo el estado de la partida viene del servidor; el cliente solo envía comandos. */
export interface RespuestaComando {
  partida: PartidaRumbo;
  acciones: EventoRumbo['tipo'][];
  consejo?: { ronda: number; texto: string; sugerenciaSoltar: string };
  respuesta?: { texto: string; senalesPropuestas: SenalContexto[] };
}

/**
 * URL de la API. Vacía usa el proxy de Vite (`/api` -> localhost:3001); en
 * producción se define `VITE_RUMBO_API_URL` en `.env` (nunca llaves aquí).
 */
export const BASE_API = (import.meta.env.VITE_RUMBO_API_URL ?? '')
  .trim()
  .replace(/\/+$/, '');

function urlApi(ruta: string): string {
  return `${BASE_API}${ruta}`;
}

export class ErrorApiRumbo extends Error {
  readonly codigo: string;
  readonly status: number;

  constructor(codigo: string, status: number, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorApiRumbo';
    this.codigo = codigo;
    this.status = status;
  }
}

async function pedir<T>(ruta: string, cuerpo?: unknown): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(urlApi(ruta), {
      method: cuerpo === undefined ? 'GET' : 'POST',
      headers: cuerpo === undefined ? undefined : { 'content-type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorApiRumbo(
      'SIN_CONEXION',
      0,
      'No se pudo conectar con la API de Rumbo. Arráncala con npm run api.',
    );
  }
  const datos = (await respuesta.json().catch(() => ({}))) as Record<string, unknown>;
  if (!respuesta.ok) {
    throw new ErrorApiRumbo(
      String(datos.codigo ?? 'ERROR'),
      respuesta.status,
      String(datos.mensaje ?? 'No se pudo completar la solicitud.'),
    );
  }
  return datos as T;
}

function comando(evento: EventoRumbo): { ruta: string; cuerpo: unknown } {
  switch (evento.tipo) {
    case 'ROBAR':
      return { ruta: 'robar', cuerpo: {} };
    case 'USAR_COMODIN_DESCARTE':
      return {
        ruta: 'comodin/descarte',
        cuerpo: { cartaId: evento.cartaId, reponer: evento.reponer },
      };
    case 'USAR_COMODIN_CATALOGO':
      return { ruta: 'comodin/catalogo', cuerpo: { carreraId: evento.carreraId } };
    case 'REORDENAR':
      return {
        ruta: 'reordenar',
        cuerpo: { cartaId: evento.cartaId, indiceDestino: evento.indiceDestino },
      };
    case 'JUGAR_RONDA':
      return { ruta: 'ronda/jugar', cuerpo: {} };
    case 'SOLTAR':
    case 'CONSERVAR':
      return {
        ruta: 'ronda/soltar',
        cuerpo: { accion: evento.tipo.toLowerCase(), cartaId: evento.cartaId },
      };
    case 'SIGUIENTE':
      return { ruta: 'ronda/siguiente', cuerpo: {} };
    case 'PEDIR_CONSEJO':
      return { ruta: 'ia/consejo', cuerpo: {} };
    case 'ENVIAR_CHAT':
      return { ruta: 'ia/chat', cuerpo: { mensaje: evento.mensaje } };
    case 'CONFIRMAR_SENALES':
      return { ruta: 'ia/senales', cuerpo: { ids: evento.ids } };
    case 'CERRAR':
      return { ruta: 'cerrar', cuerpo: {} };
  }
}

export const clienteRumbo = {
  perfiles: () => pedir<{ perfiles: Perfil[] }>('/api/perfiles'),
  catalogo: () => pedir<{ carreras: Carrera[] }>('/api/catalogo'),
  /** Acepta el id de un perfil demo o un perfil propio completo. */
  crear: (perfil: string | Perfil, semilla?: string, cartasIniciales?: string[]) =>
    pedir<RespuestaComando>('/api/partidas', {
      ...(typeof perfil === 'string' ? { perfilId: perfil } : { perfil }),
      ...(semilla ? { semilla } : {}),
      ...(cartasIniciales && cartasIniciales.length > 0 ? { cartasIniciales } : {}),
    }),
  obtener: (id: string) => pedir<RespuestaComando>(`/api/partidas/${encodeURIComponent(id)}`),
  enviar: (id: string, evento: EventoRumbo) => {
    const { ruta, cuerpo } = comando(evento);
    return pedir<RespuestaComando>(
      `/api/partidas/${encodeURIComponent(id)}/${ruta}`,
      cuerpo,
    );
  },
};
