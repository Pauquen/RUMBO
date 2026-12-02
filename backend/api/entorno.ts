import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Carga de `.env` sin dependencias: `process.loadEnvFile` (Node ≥ 20.12) lee
 * el archivo y respeta las variables que ya existan en el proceso. Si el
 * archivo no está, la API sigue con el modo mock y sin red.
 */
export function cargarEntorno(archivo = '.env'): boolean {
  const ruta = resolve(process.cwd(), archivo);
  if (!existsSync(ruta)) return false;
  try {
    process.loadEnvFile(ruta);
    return true;
  } catch {
    return false;
  }
}

export interface EntornoIa {
  /** 'mock' no usa red; 'live' usa Google ADK o un proveedor compatible con OpenAI. */
  modo: 'mock' | 'live';
  /** 'adk' = agente de Google en el proceso; 'openai' = endpoint OpenAI-compatible. */
  proveedor: 'adk' | 'openai';
  /** Solo se usa con `proveedor=openai`. */
  url: string | null;
  clave: string | null;
  modelo: string;
}

function leerProveedor(env: NodeJS.ProcessEnv): 'adk' | 'openai' {
  const valor = env.RUMBO_IA_PROVIDER?.trim().toLowerCase();
  if (valor === 'openai' || valor === 'openai-compatible') return 'openai';
  return 'adk';
}

function limpiarUrl(valor: string | undefined): string | null {
  const limpio = valor?.trim().replace(/\/+$/, '');
  return limpio ? limpio : null;
}

/** Lee la configuración de la Carta IA desde el entorno. Nunca imprime la llave. */
export function leerEntornoIa(env: NodeJS.ProcessEnv = process.env): EntornoIa {
  const modo = env.RUMBO_IA_MODE?.trim().toLowerCase() === 'live' ? 'live' : 'mock';
  return {
    modo,
    proveedor: leerProveedor(env),
    url: limpiarUrl(env.RUMBO_IA_API_URL),
    clave: env.RUMBO_IA_API_KEY?.trim() || null,
    modelo: env.RUMBO_IA_MODEL?.trim() || 'gemini-2.5-flash',
  };
}

/** Indica si hay un proveedor real completo; si falta algo, se usa la plantilla. */
export function iaEnVivoLista(entorno: EntornoIa): boolean {
  if (entorno.modo !== 'live' || !entorno.clave) return false;
  return entorno.proveedor === 'adk' || Boolean(entorno.url);
}

export function leerPuerto(env: NodeJS.ProcessEnv = process.env): number {
  const valor = Number(env.RUMBO_API_PORT ?? env.PORT ?? 3001);
  return Number.isInteger(valor) && valor > 0 && valor < 65536 ? valor : 3001;
}

/** Resumen seguro para el log de arranque (sin llaves ni URLs completas). */
export function resumenEntornoIa(entorno: EntornoIa): string {
  if (iaEnVivoLista(entorno)) return `${entorno.proveedor} · ${entorno.modelo}`;
  if (entorno.modo === 'live') return 'live sin configuración completa → mock';
  return 'mock';
}
