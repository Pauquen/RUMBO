import type { Carrera, Desglose, Perfil } from '../src/lib/types.ts';
import { calcularDesglose } from '../src/lib/engine/score.ts';
import { mulberry32 } from '../src/lib/engine/seed.ts';
import {
  GameEngine,
  accionesValidas,
  esAjuste,
  esResultado,
  esSoltar,
  marcarEstados,
  puedeDescarte,
} from '../src/lib/rumbo/GameEngine.ts';
import { crearCalculadorRumbo } from '../src/lib/rumbo/puntaje.ts';
import { RUMBO_CONFIG, conConfig } from '../src/lib/rumbo/rumbo.config.ts';
import type { RumboConfig } from '../src/lib/rumbo/rumbo.config.ts';
import type {
  CalcularResultado,
  CartaEnMano,
  EventoRumbo,
  PartidaRumbo,
  ResultadoRonda,
  Ronda,
} from '../src/lib/rumbo/types.ts';
import { cargarDatosRumbo } from '../backend/datos.ts';

export type Bot = 'aleatorio' | 'voraz' | 'optimo';
export const BOTS: readonly Bot[] = ['aleatorio', 'voraz', 'optimo'];
export const RONDAS: readonly Ronda[] = [1, 2, 3];

export interface DatosSimulacion {
  carreras: Carrera[];
  perfiles: Perfil[];
}

/** Carga los CSV reales; el simulador nunca inventa carreras ni perfiles. */
export const cargarDatos = cargarDatosRumbo;

interface Contexto {
  carreras: Carrera[];
  config: RumboConfig;
  engine: GameEngine;
  calcular: CalcularResultado;
  desgloses: Map<string, Desglose>;
  /** Cache de scores por mano/estado/ronda dentro de un mismo perfil y config. */
  cache: Map<string, number>;
}

/** Búsqueda acotada del bot Óptimo: evalúa las 8 mejores cartas del catálogo. */
const MAX_CATALOGO_OPTIMO = 8;

/**
 * El desglose se calcula una vez por perfil y carrera: `crearCalculadorRumbo`
 * admite inyectarlo, igual que en los tests de la Fase 2. El motor de juego
 * (`crearPartida`, `sugerirCarta`) sigue usando `calcularDesglose` sin cambios.
 */
function crearContexto(datos: DatosSimulacion, perfil: Perfil, config: RumboConfig): Contexto {
  const desgloses = new Map<string, Desglose>(
    datos.carreras.map((carrera) => [carrera.id, calcularDesglose(carrera, perfil)]),
  );
  const calcular = crearCalculadorRumbo({
    desglose: (carrera) => {
      const desglose = desgloses.get(carrera.id);
      if (!desglose) throw new Error(`Sin desglose para ${carrera.id}.`);
      return desglose;
    },
  });
  return {
    carreras: datos.carreras,
    config,
    calcular,
    desgloses,
    cache: new Map(),
    engine: new GameEngine({ carreras: datos.carreras, calcularResultado: calcular, config }),
  };
}

/** Evalúa una mano hipotética sin mutar la partida; respeta banca/lastre por orden. */
function evaluarMano(
  partida: PartidaRumbo,
  ids: string[],
  ronda: Ronda,
  contexto: Contexto,
): ResultadoRonda {
  const mano: CartaEnMano[] = ids.map((carreraId) => ({
    carreraId,
    estado: 'activa',
    origen: 'inicial',
  }));
  const hipotetica: PartidaRumbo = { ...partida, ronda, mano };
  return contexto.calcular({
    ronda,
    partida: { ...hipotetica, mano: marcarEstados(hipotetica, ronda, contexto.config) },
    carreras: contexto.carreras,
    config: contexto.config,
  });
}

function score(
  partida: PartidaRumbo,
  ids: string[],
  contexto: Contexto,
  ronda: Ronda = partida.ronda,
): number {
  const clave = `${ronda}|${ids.join(',')}|${[...partida.conservadas].sort().join(',')}`;
  const guardado = contexto.cache.get(clave);
  if (guardado !== undefined) return guardado;
  const valor = evaluarMano(partida, ids, ronda, contexto).score;
  contexto.cache.set(clave, valor);
  return valor;
}

/** Mueve una carta a su posición deseada; un evento por llamada para no mutar el motor. */
function siguienteReordenamiento(
  partida: PartidaRumbo,
  idsDeseados: string[],
): EventoRumbo | null {
  const actuales = partida.mano.map((carta) => carta.carreraId);
  const indice = actuales.findIndex((id, pos) => id !== idsDeseados[pos]);
  if (indice < 0) return null;
  const cartaId = idsDeseados[indice];
  return { tipo: 'REORDENAR', cartaId, indiceDestino: indice };
}

interface Mejora {
  eventos: EventoRumbo[];
  score: number;
}

/**
 * Un paso de mejora local: reordena por fichas o cambia cartas. El cambio se
 * evalúa como par descarte+catálogo, porque con los slots llenos una carta
 * nueva sería banca (R1) o lastre (R2/R3) y no mejoraría nada por sí sola.
 * `optimo` evalúa todo el catálogo; `voraz` solo las 3 mejores por desglose.
 */
function mejorarUnPaso(partida: PartidaRumbo, contexto: Contexto, bot: 'voraz' | 'optimo'): Mejora | null {
  const ids = partida.mano.map((carta) => carta.carreraId);
  const resultado = evaluarMano(partida, ids, partida.ronda, contexto);
  const fichas = new Map(resultado.porCarta.map((item) => [item.carreraId, item.fichas]));
  const porFichas = [...ids].sort(
    (a, b) => (fichas.get(b) ?? 0) - (fichas.get(a) ?? 0) || a.localeCompare(b),
  );
  const reorden = siguienteReordenamiento(partida, porFichas);
  const base = resultado.score;
  if (reorden) return { eventos: [reorden], score: base };

  const opciones: Mejora[] = [];
  const puedeCambiar =
    puedeDescarte(partida) &&
    partida.comodines.catalogo > 0 &&
    ids.length - 1 < contexto.config.topeManoPorRonda[partida.ronda];
  if (puedeCambiar) {
    const disponibles = contexto.carreras
      .filter((carrera) => !ids.includes(carrera.id))
      .sort(
        (a, b) =>
          (contexto.desgloses.get(b.id)?.total ?? 0) - (contexto.desgloses.get(a.id)?.total ?? 0) ||
          a.id.localeCompare(b.id),
      );
    const evaluadas = disponibles.slice(0, bot === 'voraz' ? 3 : MAX_CATALOGO_OPTIMO);
    for (const id of ids) {
      for (const carrera of evaluadas) {
        const nuevos = [...ids.filter((item) => item !== id), carrera.id];
        const ganancia = score(partida, nuevos, contexto);
        if (ganancia > base) {
          opciones.push({
            eventos: [
              { tipo: 'USAR_COMODIN_DESCARTE', cartaId: id },
              { tipo: 'USAR_COMODIN_CATALOGO', carreraId: carrera.id },
            ],
            score: ganancia,
          });
        }
      }
    }
  }
  opciones.sort(
    (a, b) => b.score - a.score || JSON.stringify(a.eventos).localeCompare(JSON.stringify(b.eventos)),
  );
  return opciones[0] ?? null;
}

/** Para el bot Óptimo: elige la carta que maximiza el score de la ronda siguiente. */
function mejorCartaParaSoltar(partida: PartidaRumbo, contexto: Contexto): string {
  const sugerida = partida.resultados.at(-1)?.sugerenciaSoltar ?? partida.mano[0].carreraId;
  if (partida.ronda === 3) return sugerida;
  const siguiente = (partida.ronda + 1) as 2 | 3;
  let mejorId = sugerida;
  let mejorScore = -1;
  for (const carta of partida.mano) {
    const ids = partida.mano
      .filter((item) => item.carreraId !== carta.carreraId)
      .map((item) => item.carreraId);
    const valor = score(partida, ids, contexto, siguiente);
    if (valor > mejorScore || (valor === mejorScore && carta.carreraId < mejorId)) {
      mejorScore = valor;
      mejorId = carta.carreraId;
    }
  }
  return mejorId;
}

/** Política de un bot: devuelve uno o dos eventos válidos para la fase actual. */
function decidir(
  partida: PartidaRumbo,
  contexto: Contexto,
  bot: Bot,
  random: () => number,
  accionesEnFase: number,
): EventoRumbo[] {
  if (esAjuste(partida.fase)) {
    if (bot === 'aleatorio') {
      const permitidos = accionesValidas(partida, contexto.config).filter(
        (tipo) => !['PEDIR_CONSEJO', 'ENVIAR_CHAT', 'CONFIRMAR_SENALES'].includes(tipo),
      );
      if (accionesEnFase >= 3 || random() < 0.4) return [{ tipo: 'JUGAR_RONDA' }];
      const tipo = permitidos[Math.floor(random() * permitidos.length)] ?? 'JUGAR_RONDA';
      if (tipo === 'ROBAR') return [{ tipo: 'ROBAR' }];
      if (tipo === 'USAR_COMODIN_DESCARTE') {
        return [{
          tipo,
          cartaId: partida.mano[Math.floor(random() * partida.mano.length)].carreraId,
        }];
      }
      if (tipo === 'USAR_COMODIN_CATALOGO') {
        const libres = contexto.carreras.filter(
          (carrera) => !partida.mano.some((carta) => carta.carreraId === carrera.id),
        );
        return [{
          tipo,
          carreraId: libres.length
            ? libres[Math.floor(random() * libres.length)].id
            : partida.mano[0].carreraId,
        }];
      }
      if (tipo === 'REORDENAR') {
        return [{ tipo, cartaId: partida.mano[0].carreraId, indiceDestino: partida.mano.length - 1 }];
      }
      return [{ tipo: 'JUGAR_RONDA' }];
    }
    const mejora = mejorarUnPaso(partida, contexto, bot);
    if (mejora && accionesEnFase < (bot === 'optimo' ? 8 : 5)) return mejora.eventos;
    return [{ tipo: 'JUGAR_RONDA' }];
  }
  if (esResultado(partida.fase)) return [{ tipo: 'SIGUIENTE' }];
  if (esSoltar(partida.fase)) {
    if (partida.resueltaSoltar[partida.ronda]) return [{ tipo: 'SIGUIENTE' }];
    const sugerida = partida.resultados.at(-1)?.sugerenciaSoltar ?? partida.mano[0].carreraId;
    if (bot === 'aleatorio') {
      const conservar = random() < 0.3;
      const elegida = partida.mano[Math.floor(random() * partida.mano.length)].carreraId;
      return [conservar
        ? { tipo: 'CONSERVAR', cartaId: elegida }
        : { tipo: 'SOLTAR', cartaId: elegida }];
    }
    const elegida = bot === 'optimo' ? mejorCartaParaSoltar(partida, contexto) : sugerida;
    return [{ tipo: 'SOLTAR', cartaId: elegida }];
  }
  return [{ tipo: 'SIGUIENTE' }];
}

function jugarPartida(
  contexto: Contexto,
  perfil: Perfil,
  semilla: number,
  bot: Bot,
): PartidaRumbo {
  let partida = contexto.engine.crearPartida(perfil, semilla);
  const random = mulberry32(semilla ^ 0x85ebca6b);
  let fase = partida.fase;
  let accionesEnFase = 0;
  let pasos = 0;
  while (partida.fase !== 'REPORTE' && pasos < 160) {
    if (partida.fase !== fase) {
      fase = partida.fase;
      accionesEnFase = 0;
    }
    for (const evento of decidir(partida, contexto, bot, random, accionesEnFase)) {
      partida = contexto.engine.dispatch(partida, evento);
      accionesEnFase += 1;
      pasos += 1;
    }
  }
  if (partida.fase !== 'REPORTE') throw new Error(`Partida ${perfil.id}/${bot} no terminó.`);
  return partida;
}

export interface Cuantiles {
  p10: number;
  p50: number;
  p90: number;
}

export interface MetricasBot {
  bot: Bot;
  /** Tasa de partidas que alcanzaron la meta en cada ronda. */
  aprobacion: Record<Ronda, number>;
  /** Score medio por ronda. */
  scoreMedio: Record<Ronda, number>;
  /** Veces que apareció cada combo (por partida y ronda). */
  combos: Record<string, number>;
  partidas: number;
  /** Distribución de score: sirve para elegir metas sin mirar solo el promedio. */
  cuantiles: Record<Ronda, Cuantiles>;
}

export interface ResultadoSimulacion {
  n: number;
  semillaBase: number;
  metas: Record<Ronda, number>;
  bots: Bot[];
  metricas: MetricasBot[];
}

export interface OpcionesSimulacion {
  n?: number;
  semillaBase?: number;
  config?: RumboConfig;
  datos?: DatosSimulacion;
  bots?: readonly Bot[];
  /** Filtro opcional de perfiles (p. ej. ['P01', 'P02']) para diagnóstico. */
  perfiles?: readonly string[];
}

function cuantilesDe(valores: number[]): Cuantiles {
  const ordenados = [...valores].sort((a, b) => a - b);
  const en = (p: number) => ordenados[Math.min(ordenados.length - 1, Math.floor(p * ordenados.length))] ?? 0;
  return { p10: en(0.1), p50: en(0.5), p90: en(0.9) };
}

/** N partidas por perfil y bot. Las semillas son fijas: misma entrada ⇒ misma salida. */
export function simular(opciones: OpcionesSimulacion = {}): ResultadoSimulacion {
  const n = opciones.n ?? 2000;
  const semillaBase = opciones.semillaBase ?? 20261201;
  const config = opciones.config ?? RUMBO_CONFIG;
  const cargados = opciones.datos ?? cargarDatos();
  const datos: DatosSimulacion = opciones.perfiles
    ? {
        carreras: cargados.carreras,
        perfiles: cargados.perfiles.filter((perfil) => opciones.perfiles?.includes(perfil.id)),
      }
    : cargados;
  if (datos.perfiles.length === 0) throw new Error('No hay perfiles para simular.');
  const bots = [...(opciones.bots ?? BOTS)];
  const contextosPorPerfil = new Map<string, Contexto>(
    datos.perfiles.map((perfil) => [perfil.id, crearContexto(datos, perfil, config)]),
  );

  const valoresPorBoton: Record<string, Record<Ronda, number[]>> = {};
  const metricas: MetricasBot[] = bots.map((bot) => {
    valoresPorBoton[bot] = { 1: [], 2: [], 3: [] };
    return {
      bot,
      aprobacion: { 1: 0, 2: 0, 3: 0 },
      scoreMedio: { 1: 0, 2: 0, 3: 0 },
      combos: {},
      partidas: 0,
      cuantiles: { 1: { p10: 0, p50: 0, p90: 0 }, 2: { p10: 0, p50: 0, p90: 0 }, 3: { p10: 0, p50: 0, p90: 0 } },
    };
  });

  datos.perfiles.forEach((perfil, indicePerfil) => {
    const contexto = contextosPorPerfil.get(perfil.id);
    if (!contexto) throw new Error(`Sin contexto para ${perfil.id}.`);
    bots.forEach((bot, indiceBot) => {
      const acumulado = metricas[indiceBot];
      for (let partidaNumero = 0; partidaNumero < n; partidaNumero += 1) {
        const semilla = (semillaBase + indicePerfil * 100_003 + partidaNumero * 97 + indiceBot * 17) >>> 0;
        const partida = jugarPartida(contexto, perfil, semilla, bot);
        acumulado.partidas += 1;
        for (const resultado of partida.resultados) {
          if (resultado.alcanzo) acumulado.aprobacion[resultado.ronda] += 1;
          acumulado.scoreMedio[resultado.ronda] += resultado.score;
          valoresPorBoton[bot][resultado.ronda].push(resultado.score);
          for (const combo of resultado.combos) {
            acumulado.combos[combo.id] = (acumulado.combos[combo.id] ?? 0) + 1;
          }
        }
      }
    });
  });

  for (const item of metricas) {
    for (const ronda of RONDAS) {
      item.aprobacion[ronda] = item.partidas ? item.aprobacion[ronda] / item.partidas : 0;
      item.scoreMedio[ronda] = item.partidas ? item.scoreMedio[ronda] / item.partidas : 0;
      item.cuantiles[ronda] = cuantilesDe(valoresPorBoton[item.bot][ronda]);
    }
  }
  return { n, semillaBase, metas: { ...config.metas }, bots, metricas };
}

function pct(valor: number): string {
  return `${(valor * 100).toFixed(1)} %`;
}

export function formatear(resultado: ResultadoSimulacion): string {
  const lineas = [
    `Simulación: N=${resultado.n} por perfil y bot · ${resultado.metas[1]}/${resultado.metas[2]}/${resultado.metas[3]} metas · semilla ${resultado.semillaBase}`,
    '',
    '| Bot | R1 aprobado | R1 score | R2 aprobado | R2 score | R3 aprobado | R3 score |',
    '|---|---:|---:|---:|---:|---:|---:|',
  ];
  for (const item of resultado.metricas) {
    lineas.push(
      `| ${item.bot} | ${pct(item.aprobacion[1])} | ${item.scoreMedio[1].toFixed(1)} | ${pct(item.aprobacion[2])} | ${item.scoreMedio[2].toFixed(1)} | ${pct(item.aprobacion[3])} | ${item.scoreMedio[3].toFixed(1)} |`,
    );
  }
  lineas.push('', 'Distribución de score (p10 / mediana / p90):');
  for (const item of resultado.metricas) {
    lineas.push(
      `- ${item.bot}: ` +
        RONDAS.map((ronda) => {
          const q = item.cuantiles[ronda];
          return `R${ronda} ${q.p10.toFixed(1)}/${q.p50.toFixed(1)}/${q.p90.toFixed(1)}`;
        }).join(' · '),
    );
  }
  lineas.push('', 'Combos más usados (ocurrencias):');
  for (const item of resultado.metricas) {
    const top = Object.entries(item.combos)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([id, veces]) => `${id} (${veces})`)
      .join(', ');
    lineas.push(`- ${item.bot}: ${top || 'ninguno'}`);
  }
  return lineas.join('\n');
}

function argumento(nombre: string, porDefecto: number): number {
  const indice = process.argv.indexOf(`--${nombre}`);
  if (indice < 0) return porDefecto;
  const valor = Number(process.argv[indice + 1]);
  return Number.isFinite(valor) ? valor : porDefecto;
}

function main(): void {
  const n = argumento('n', 2000);
  const semillaBase = argumento('semilla', 20261201);
  const indiceMetas = process.argv.indexOf('--metas');
  const config =
    indiceMetas >= 0 && process.argv[indiceMetas + 1]
      ? conConfig({
          metas: (() => {
            const [m1, m2, m3] = process.argv[indiceMetas + 1].split(',').map(Number);
            if (![m1, m2, m3].every((valor) => Number.isFinite(valor))) {
              throw new Error('Formato de --metas: R1,R2,R3 (p. ej. 60,90,125).');
            }
            return { 1: m1, 2: m2, 3: m3 };
          })(),
        })
      : RUMBO_CONFIG;
  const indiceBots = process.argv.indexOf('--bots');
  const bots = indiceBots >= 0 && process.argv[indiceBots + 1]
    ? (process.argv[indiceBots + 1].split(',') as Bot[]).filter((bot) => BOTS.includes(bot))
    : undefined;
  const indicePerfiles = process.argv.indexOf('--perfiles');
  const perfiles = indicePerfiles >= 0 && process.argv[indicePerfiles + 1]
    ? process.argv[indicePerfiles + 1].split(',')
    : undefined;
  const resultado = simular({ n, semillaBase, config, bots, perfiles });
  console.log(formatear(resultado));
}

if (process.argv[1]?.endsWith('simulate.ts')) main();
