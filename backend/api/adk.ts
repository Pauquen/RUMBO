import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { parseCsv } from '../../src/lib/data/parseCsv.ts';
import type { EntornoIa } from './entorno.ts';

/**
 * Adaptador de Google ADK (Agent Development Kit, TypeScript).
 *
 * La Carta IA corre como un `LlmAgent` en el mismo proceso de la API: no hay
 * segundo servicio que desplegar. El agente recibe el contexto cerrado del
 * motor (perfil, mano, rondas, finales) y tiene una herramienta que lee el CSV
 * del catálogo, de modo que cualquier costo, duración o requisito que mencione
 * sale del archivo real y no de la memoria del modelo.
 *
 * Reglas que no se negocian: el agente no puntúa rondas, no inventa carreras ni
 * cifras y no decide por el estudiante. Si falla, expira o responde fuera del
 * contrato, quien llama cae a la plantilla determinista de `ia.ts`.
 */

export interface ConfigAdk {
  apiKey: string;
  modelo: string;
  agente: string;
}

export interface OpcionesAgente {
  /** Instrucción de la tarea (consejo, chat, evaluación o informe). */
  sistema: string;
  /** Contexto del motor y mensaje del estudiante. */
  usuario: string;
  /** Pide JSON estricto y desactiva herramientas (evaluación de presiones). */
  json?: boolean;
  temperatura?: number;
  esperaMs?: number;
}

interface CarreraCatalogo {
  id: string;
  nombre: string;
  tipo: string;
  area: string;
  duracion: string;
  pension: string;
  requisitos: string;
  intereses: string;
  salidas: string;
}

const RUTA_CATALOGO = 'src/data/manantial-carreras.csv';
const ESPERA_POR_DEFECTO = 12_000;
const INTENTOS = 2;

const SISTEMA_BASE = `Eres la Carta GUÍA de Rumbo, un orientador vocacional empático para estudiantes de secundaria en Perú.
Usa solo los datos del contexto JSON y de la herramienta consultar_catalogo. Nunca inventes carreras, instituciones, costos, duración, requisitos ni sueldos.
Si vas a mencionar el costo, la duración, los requisitos o las salidas de una carrera, primero consúltala con la herramienta.
No elijas por el estudiante ni digas cuál opción es "la mejor": explica las opciones y devuelve la decisión al jugador.
No calcules ni cambies puntajes: el motor del juego ya los calculó.
Responde en español neutro, en 2 a 4 frases, sin markdown, sin viñetas y sin saludos largos.`;

let catalogoCache: CarreraCatalogo[] | null = null;

/** Lee el CSV canónico del catálogo una vez por proceso. */
function leerCatalogo(): CarreraCatalogo[] {
  if (catalogoCache) return catalogoCache;
  const texto = readFileSync(resolve(process.cwd(), RUTA_CATALOGO), 'utf8');
  const [cabecera, ...filas] = parseCsv(texto);
  const indice = (nombre: string) => cabecera.findIndex((columna) => columna === nombre);
  const columnas = {
    id: indice('id'),
    nombre: indice('nombre'),
    tipo: indice('tipo'),
    area: indice('area'),
    duracion: indice('duracion_anios'),
    minimo: indice('pension_mensual_min_soles_ref'),
    maximo: indice('pension_mensual_max_soles_ref'),
    requisitos: indice('requisitos'),
    intereses: indice('intereses_afines'),
    salidas: indice('salidas_laborales'),
  };
  catalogoCache = filas.map((celdas) => ({
    id: celdas[columnas.id] ?? '',
    nombre: celdas[columnas.nombre] ?? '',
    tipo: celdas[columnas.tipo] ?? '',
    area: celdas[columnas.area] ?? '',
    duracion: celdas[columnas.duracion] ?? '',
    pension: `S/ ${celdas[columnas.minimo] ?? '0'} a S/ ${celdas[columnas.maximo] ?? '0'}`,
    requisitos: celdas[columnas.requisitos] ?? '',
    intereses: celdas[columnas.intereses] ?? '',
    salidas: celdas[columnas.salidas] ?? '',
  }));
  return catalogoCache;
}

/** Busca por nombre, área, intereses o salidas; devuelve hasta 4 coincidencias. */
function buscarEnCatalogo(texto: string): CarreraCatalogo[] | string {
  const limpio = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const terminos = limpio.split(/\s+/).filter((termino) => termino.length > 2);
  const encontradas = leerCatalogo().filter((carrera) => {
    const ficha = `${carrera.nombre} ${carrera.area} ${carrera.intereses} ${carrera.salidas}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return terminos.every((termino) => ficha.includes(termino));
  });
  if (encontradas.length === 0) {
    return `No hay carreras en el catálogo para "${texto}". No inventes una: dile al estudiante que no está en el catálogo.`;
  }
  return encontradas.slice(0, 4);
}

/** Configuración del agente a partir del entorno de la Carta IA. */
export function configAdk(entorno: EntornoIa): ConfigAdk | null {
  if (!entorno.clave) return null;
  return {
    apiKey: entorno.clave,
    modelo: entorno.modelo,
    agente: 'rumbo_orientador',
  };
}

async function ejecutar(config: ConfigAdk, opciones: OpcionesAgente): Promise<string | null> {
  const adk = await import('@google/adk');
  // En producción solo queremos ver advertencias del SDK, no cada petición.
  adk.setLogLevel(adk.LogLevel.WARN);
  const { FunctionTool, Gemini, InMemoryRunner, LlmAgent, isFinalResponse, stringifyContent } = adk;

  const herramienta = new FunctionTool({
    name: 'consultar_catalogo',
    description:
      'Busca carreras en el catálogo real de Rumbo (CSV) por nombre, área, interés o salida laboral. Devuelve costo, duración, requisitos y salidas.',
    parameters: z.object({
      texto: z.string().describe('Nombre, área o interés a buscar, por ejemplo "salud" o "Ciencia de Datos".'),
    }),
    execute: ({ texto }) => buscarEnCatalogo(texto),
  });

  const agente = new LlmAgent({
    name: config.agente,
    model: new Gemini({ model: config.modelo, apiKey: config.apiKey }),
    instruction: `${SISTEMA_BASE}\n\n${opciones.sistema}`,
    tools: opciones.json ? [] : [herramienta],
    generateContentConfig: opciones.json
      ? { responseMimeType: 'application/json', temperature: opciones.temperatura ?? 0.2 }
      : { temperature: opciones.temperatura ?? 0.4 },
  });

  const runner = new InMemoryRunner({ agent: agente, appName: 'rumbo' });

  const recolectar = async (): Promise<string> => {
    let texto = '';
    for await (const evento of runner.runEphemeral({
      userId: 'rumbo',
      newMessage: { role: 'user', parts: [{ text: opciones.usuario }] },
    })) {
      if (isFinalResponse(evento)) texto += stringifyContent(evento);
    }
    return texto.trim();
  };

  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    const limite = new Promise<null>((resolver) => {
      temporizador = setTimeout(() => resolver(null), opciones.esperaMs ?? ESPERA_POR_DEFECTO);
    });
    return await Promise.race([recolectar(), limite]);
  } finally {
    if (temporizador) clearTimeout(temporizador);
  }
}

/**
 * Ejecuta el agente y devuelve su texto final, o `null` ante cualquier fallo
 * (llave ausente, red, timeout, respuesta vacía). Quien llama decide el
 * respaldo; nunca se propaga un error a la partida.
 */
export async function consultarAgente(
  config: ConfigAdk,
  opciones: OpcionesAgente,
): Promise<string | null> {
  for (let intento = 0; intento < INTENTOS; intento += 1) {
    try {
      const texto = await ejecutar(config, opciones);
      if (texto) return texto;
    } catch {
      // Reintento y, si vuelve a fallar, la plantilla local responde.
    }
  }
  return null;
}

/**
 * Calienta el cliente de Google en segundo plano al arrancar la API: la
 * primera carta del estudiante no paga el arranque en frío (~15 s). No bloquea
 * el arranque ni rompe nada si el proveedor no está disponible.
 */
export async function precalentarAgente(entorno: EntornoIa): Promise<void> {
  const config = configAdk(entorno);
  if (!config || entorno.proveedor !== 'adk') return;
  await consultarAgente(config, {
    sistema: 'Responde solo con la palabra OK.',
    usuario: 'Di OK.',
    esperaMs: 30_000,
  });
}
