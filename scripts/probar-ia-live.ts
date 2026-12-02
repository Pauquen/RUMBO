/**
 * Prueba punta a punta el proveedor real de la Carta IA (modo `live`).
 *
 * Uso:
 *   npm run ia:check                      # API en http://localhost:3001
 *   npm run ia:check -- http://localhost:4000
 *
 * Requiere `npm run api` corriendo. Lee `.env` igual que el servidor, nunca
 * imprime la llave y distingue un fallo del proveedor de una respuesta que
 * sigue saliendo de la plantilla local (por ejemplo, API sin reiniciar).
 */
import { configAdk, consultarAgente } from '../backend/api/adk.ts';
import {
  cargarEntorno,
  iaEnVivoLista,
  leerEntornoIa,
} from '../backend/api/entorno.ts';
import { proveedorIAMock } from '../backend/api/ia.ts';
import type { PartidaRumbo } from '../src/lib/rumbo/types.ts';
import type { Carrera } from '../src/lib/types.ts';

const BASE = (process.argv[2] ?? 'http://localhost:3001').replace(/\/+$/, '');
const fallos: string[] = [];

function ok(nombre: string, detalle = ''): void {
  console.log(`OK   · ${nombre}${detalle ? ` · ${detalle}` : ''}`);
}

/** Compara contra la plantilla determinista para saber si la API está en mock. */
function compararConPlantilla(nombre: string, recibido: string, plantilla: string): void {
  if (recibido.trim() === plantilla.trim()) {
    fallo(nombre, 'la API sigue respondiendo con la plantilla · reinicia npm run api');
    return;
  }
  ok(nombre, 'texto distinto de la plantilla');
}

function fallo(nombre: string, detalle = ''): void {
  console.log(`FALLA · ${nombre}${detalle ? ` · ${detalle}` : ''}`);
  fallos.push(nombre);
}

function recortar(texto: string, maximo = 600): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length <= maximo ? limpio : `${limpio.slice(0, maximo - 1).trimEnd()}…`;
}

function mostrar(etiqueta: string, texto: string): void {
  console.log(`\n${etiqueta}\n  ${recortar(texto)}`);
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  const respuesta = await fetch(`${BASE}${ruta}`, init);
  const datos = (await respuesta.json()) as T & { mensaje?: string; codigo?: string };
  if (!respuesta.ok) {
    throw new Error(`${ruta} → ${respuesta.status} ${datos.codigo ?? ''} ${datos.mensaje ?? ''}`);
  }
  return datos;
}

function publicar(id: string, ruta: string, cuerpo: Record<string, unknown> = {}) {
  return pedir<{ partida: PartidaRumbo }>(`/api/partidas/${id}/${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
}

/** Llamada mínima directa al agente de Google ADK (sin pasar por la API de Rumbo). */
async function probarAgenteAdk(entorno: ReturnType<typeof leerEntornoIa>): Promise<boolean> {
  const config = configAdk(entorno);
  if (!config) {
    fallo('el agente ADK tiene configuración', 'falta RUMBO_IA_API_KEY');
    return false;
  }
  const inicio = performance.now();
  const texto = await consultarAgente(config, {
    sistema: 'Responde solo con la palabra OK.',
    usuario: 'Di OK.',
    esperaMs: 25_000,
  });
  const ms = Math.round(performance.now() - inicio);
  if (!texto) {
    fallo('el agente ADK responde', `sin respuesta en ${ms} ms · revisa llave, modelo y cuota`);
    return false;
  }
  ok('el agente ADK responde', `${ms} ms · "${recortar(texto, 40)}"`);
  return true;
}

/** Llamada mínima directa a un proveedor OpenAI-compatible. */
async function probarProveedor(url: string, clave: string, modelo: string): Promise<boolean> {
  const destino = /\/chat\/completions\/?$/.test(url) ? url : `${url}/chat/completions`;
  const inicio = performance.now();
  try {
    const respuesta = await fetch(destino, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${clave}` },
      body: JSON.stringify({
        model: modelo,
        messages: [{ role: 'user', content: 'Responde solo con la palabra OK.' }],
        temperature: 0,
        max_tokens: 8,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const ms = Math.round(performance.now() - inicio);
    const crudo = await respuesta.text();
    if (!respuesta.ok) {
      fallo(
        'el proveedor responde',
        `HTTP ${respuesta.status} en ${ms} ms · ${recortar(crudo, 300)}`,
      );
      return false;
    }
    let contenido = '';
    try {
      const datos = JSON.parse(crudo) as { choices?: { message?: { content?: unknown } }[] };
      contenido =
        typeof datos.choices?.[0]?.message?.content === 'string'
          ? datos.choices[0].message.content
          : '';
    } catch {
      fallo('el proveedor devuelve JSON de chat completions', recortar(crudo, 300));
      return false;
    }
    ok('el proveedor responde', `${ms} ms · "${recortar(contenido, 40)}"`);
    return true;
  } catch (error) {
    fallo(
      'el proveedor responde',
      `${error instanceof Error ? error.name : 'error'} · ${recortar(String(error), 200)}`,
    );
    return false;
  }
}

cargarEntorno();
const entorno = leerEntornoIa();

console.log('Carta IA · prueba del modo live\n');
console.log(`  modo       ${entorno.modo}`);
console.log(
  `  proveedor  ${entorno.proveedor}${
    entorno.proveedor === 'openai'
      ? entorno.url
        ? ` · ${new URL(entorno.url).host}`
        : ' · (sin RUMBO_IA_API_URL)'
      : ' · Google AI Studio'
  }`,
);
console.log(`  modelo     ${entorno.modelo}`);
console.log(`  llave      ${entorno.clave ? `cargada (${entorno.clave.length} caracteres)` : '(sin RUMBO_IA_API_KEY)'}`);
console.log(`  API        ${BASE}\n`);

const faltantes: string[] = [];
if (entorno.modo !== 'live') faltantes.push('RUMBO_IA_MODE=live');
if (entorno.proveedor === 'openai' && !entorno.url) faltantes.push('RUMBO_IA_API_URL');
if (!entorno.clave) faltantes.push('RUMBO_IA_API_KEY');

if (faltantes.length > 0) {
  fallo('configuración del .env', `falta ${faltantes.join(', ')}`);
  console.log('\nEdita .env con los datos de tu proveedor y vuelve a correr npm run ia:check.');
  process.exit(1);
}

if (!iaEnVivoLista(entorno)) {
  fallo('el servidor puede usar el proveedor real');
  process.exit(1);
}

const proveedorListo =
  entorno.proveedor === 'adk'
    ? await probarAgenteAdk(entorno)
    : await probarProveedor(entorno.url ?? '', entorno.clave, entorno.modelo);
if (!proveedorListo) {
  console.log('\nRevisa URL, llave, modelo y saldo del proveedor. La partida seguiría en mock.');
  process.exit(1);
}

try {
  await pedir('/api/catalogo');
  ok('la API local responde', BASE);
} catch (error) {
  fallo('la API local responde', `${recortar(String(error), 200)} · ¿corriste npm run api?`);
  process.exit(1);
}

const catalogo = await pedir<{ carreras: Carrera[] }>('/api/catalogo');
const carreras = catalogo.carreras;

const creada = await pedir<{ partida: PartidaRumbo }>('/api/partidas', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ perfilId: 'P09', semilla: 'verificacion-live' }),
});
let partida = creada.partida;
const id = partida.id;

const consejo = await pedir<{ partida: PartidaRumbo; consejo: { texto: string } }>(
  `/api/partidas/${id}/ia/consejo`,
  { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' },
);
partida = consejo.partida;
mostrar('Consejo de la Carta IA:', consejo.consejo.texto);
const consejoPlantilla = (await proveedorIAMock.consejo(partida, carreras, 0)).texto;
compararConPlantilla('el consejo no es la plantilla local', consejo.consejo.texto, consejoPlantilla);

const mensaje = 'No sé si elegir por lo que me gusta o por el costo, ¿qué reviso?';
const chat = await pedir<{ partida: PartidaRumbo; respuesta: { texto: string } }>(
  `/api/partidas/${id}/ia/chat`,
  {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mensaje }),
  },
);
partida = chat.partida;
mostrar('Respuesta en la partida:', chat.respuesta.texto);
const chatPlantilla = (await proveedorIAMock.responder(partida, mensaje, carreras)).texto;
compararConPlantilla('el chat no es la plantilla local', chat.respuesta.texto, chatPlantilla);

for (let ronda = 0; ronda < 2; ronda += 1) {
  partida = (await publicar(id, 'ronda/jugar')).partida;
  partida = (await publicar(id, 'ronda/siguiente')).partida;
  const sugerida = partida.resultados.at(-1)?.sugerenciaSoltar;
  if (sugerida) {
    partida = (
      await publicar(id, 'ronda/soltar', { accion: 'conservar', cartaId: sugerida })
    ).partida;
  }
  partida = (await publicar(id, 'ronda/siguiente')).partida;
}

if (partida.fase !== 'R3_AJUSTE') throw new Error(`Fase inesperada: ${partida.fase}`);

const senales = await pedir<{ partida: PartidaRumbo }>(`/api/partidas/${id}/ia/senales`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ ids: ['miedo_economico', 'presion_familiar'] }),
});
partida = senales.partida;
const evaluacion = partida.evaluacionPresiones;
if (evaluacion) {
  mostrar('Lectura de presiones:', evaluacion.lectura);
  ok(
    'la evaluación sale del proveedor real',
    evaluacion.origen === 'agente' ? `origen=${evaluacion.origen}` : 'origen=plantilla',
  );
} else {
  fallo('la evaluación de presiones se guardó');
}

partida = (await publicar(id, 'ronda/jugar')).partida;
partida = (await publicar(id, 'ronda/siguiente')).partida;
if (partida.fase !== 'REPORTE') fallo('la partida llega al informe', `fase=${partida.fase}`);

const preguntaInforme = '¿Cómo le explico estas tres rutas a mi familia?';
const informe = await pedir<{ respuesta: { texto: string } }>(`/api/partidas/${id}/ia/chat`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ mensaje: preguntaInforme }),
});
mostrar('Respuesta en el informe:', informe.respuesta.texto);
const informePlantilla = (
  await proveedorIAMock.responderInforme(partida, preguntaInforme, carreras)
).texto;
compararConPlantilla(
  'el chat del informe no es la plantilla local',
  informe.respuesta.texto,
  informePlantilla,
);

console.log(
  fallos.length === 0
    ? '\nTodo listo: tu proveedor está conectado y la Carta IA responde en vivo.'
    : `\n${fallos.length} comprobación(es) con problemas. Si el proveedor responde pero la API usa la plantilla, reinicia npm run api para que lea .env.`,
);
process.exit(fallos.length === 0 ? 0 : 1);
