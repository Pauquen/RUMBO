import type { Carrera, Desglose, Perfil } from '../types.ts';
import { calcularDesglose as desgloseReal } from '../engine/score.ts';
import { detectarCombos } from './combos.ts';
import type { CartaEvaluada } from './combos.ts';
import type {
  CalcularResultado,
  ComboDetectado,
  ContextoResultado,
  ExplicacionCarta,
  Ronda,
  ResultadoRonda,
} from './types.ts';

export type ProveedorDesglose = (carrera: Carrera, perfil: Perfil) => Desglose;

const BASE_FICHAS = 10;

function limitar01(valor: number): number {
  return Math.min(1, Math.max(0, valor));
}

function redondear1(valor: number): number {
  return Math.round(valor * 10) / 10;
}

function fmt(valor: number): string {
  return String(redondear1(valor));
}

function evaluarCarta(
  carreraId: string,
  carrera: Carrera,
  desglose: Desglose,
  estado: CartaEvaluada['estado'],
): CartaEvaluada {
  return {
    carreraId,
    area: carrera.area_visual,
    tipo: carrera.tipo,
    pInt: desglose.intereses,
    pPres: desglose.presupuesto,
    ctx: (desglose.academico + desglose.preferencia) / 5,
    estado,
  };
}

function fichasBase(carta: CartaEvaluada, ronda: Ronda, config: ContextoResultado['config']): number {
  const pesos = config.pesos[ronda];
  const normalizado =
    pesos.interes * limitar01(carta.pInt / 4) +
    pesos.presupuesto * limitar01(carta.pPres / 3) +
    pesos.contexto * limitar01(carta.ctx);
  return BASE_FICHAS * config.escala[ronda] * normalizado;
}

function detalleFichas(
  carta: CartaEvaluada,
  ronda: Ronda,
  config: ContextoResultado['config'],
): string {
  const pesos = config.pesos[ronda];
  const partes: string[] = [];
  if (pesos.interes > 0) partes.push(`interés ${fmt(pesos.interes)}×${fmt(limitar01(carta.pInt / 4))}`);
  if (pesos.presupuesto > 0) {
    partes.push(`presupuesto ${fmt(pesos.presupuesto)}×${fmt(limitar01(carta.pPres / 3))}`);
  }
  if (pesos.contexto > 0) partes.push(`contexto ${fmt(pesos.contexto)}×${fmt(limitar01(carta.ctx))}`);
  return `${partes.join(' + ')} = ${fmt(fichasBase(carta, ronda, config))} fichas`;
}

/** Combos por carta: bono plano solo a su carta; multiplicador a todas las activas. */
function nombresPorCarta(combo: ComboDetectado, activas: CartaEvaluada[]): string[] {
  return combo.bonoPlano !== undefined
    ? combo.cartas
    : activas.map((carta) => carta.carreraId);
}

/**
 * Calculador determinista. `crearCalculadorRumbo` permite inyectar el desglose
 * en tests con una tabla esperada; en producción usa `calcularDesglose` del CSV.
 */
export function crearCalculadorRumbo(
  opciones: { desglose?: ProveedorDesglose } = {},
): CalcularResultado {
  const proveedorDesglose = opciones.desglose ?? desgloseReal;
  return (contexto: ContextoResultado): ResultadoRonda => {
    const { ronda, partida, carreras, config } = contexto;
    const evaluadas = partida.mano.map((cartaEnMano) => {
      const carrera = carreras.find((item) => item.id === cartaEnMano.carreraId);
      if (!carrera) throw new Error(`No existe la carrera ${cartaEnMano.carreraId} en el catálogo.`);
      const desglose = proveedorDesglose(carrera, partida.perfil);
      return evaluarCarta(carrera.id, carrera, desglose, cartaEnMano.estado);
    });

    const combos = detectarCombos({
      ronda,
      cartas: evaluadas,
      senalesConfirmadas: partida.senalesConfirmadas,
    });
    const activas = evaluadas.filter((carta) => carta.estado === 'activa');
    const combosPorCarta = new Map<string, string[]>();
    const bonoPorCarta = new Map<string, number>();
    for (const combo of combos) {
      for (const carreraId of nombresPorCarta(combo, activas)) {
        const nombres = combosPorCarta.get(carreraId) ?? [];
        nombres.push(combo.nombre);
        combosPorCarta.set(carreraId, nombres);
      }
      if (combo.bonoPlano !== undefined) {
        for (const carreraId of combo.cartas) {
          bonoPorCarta.set(
            carreraId,
            (bonoPorCarta.get(carreraId) ?? 0) + combo.bonoPlano * config.escala[ronda],
          );
        }
      }
    }
    // Todos los combos con multiplicador caen sobre las cartas activas, así que
    // el multiplicador es el mismo para toda la mano (lectura tipo Balatro).
    const multiplicadorGlobal =
      1 + combos.reduce((total, combo) => total + (combo.multiplicador ?? 0), 0);

    const porCarta: ExplicacionCarta[] = evaluadas.map((carta) => {
      if (carta.estado === 'banca') {
        return {
          carreraId: carta.carreraId,
          fichas: 0,
          detalle: 'Banca: no puntúa ni penaliza en esta ronda.',
          combos: [],
          multiplicador: 1,
          bonoPlano: 0,
        };
      }
      const base = fichasBase(carta, ronda, config);
      const esLastre = carta.estado === 'lastre';
      const esReducir = config.penalizacion.modo === 'reducir';
      const fichas = redondear1(esLastre && esReducir ? base * config.penalizacion.factor : base);
      const aviso = esLastre
        ? esReducir
          ? ` · lastre al ${fmt(config.penalizacion.factor * 100)} %`
          : ' · lastre (penalización fija al final)'
        : '';
      return {
        carreraId: carta.carreraId,
        fichas,
        detalle: `${detalleFichas(carta, ronda, config)}${aviso}`,
        combos: combosPorCarta.get(carta.carreraId) ?? [],
        multiplicador: esLastre ? 1 : multiplicadorGlobal,
        bonoPlano: esLastre ? 0 : bonoPorCarta.get(carta.carreraId) ?? 0,
      };
    });

    const sumaFichas = redondear1(porCarta.reduce((total, carta) => total + carta.fichas, 0));
    const bonosPlanos = redondear1(
      combos.reduce(
        (total, combo) => total + (combo.bonoPlano ?? 0) * config.escala[ronda],
        0,
      ),
    );
    const multiplicadores = combos.reduce((total, combo) => total + (combo.multiplicador ?? 0), 0);
    const restas =
      config.penalizacion.modo === 'restar'
        ? evaluadas.filter((carta) => carta.estado === 'lastre').length * config.penalizacion.resta
        : 0;
    const score = redondear1(
      Math.max(0, (sumaFichas + bonosPlanos) * (1 + multiplicadores) - restas),
    );
    const meta = config.metas[ronda];

    return {
      ronda,
      meta,
      score,
      alcanzo: score >= meta,
      combos,
      porCarta,
      sugerenciaSoltar: '',
    };
  };
}

/** Calculador por defecto: usa los datos del CSV a través de `calcularDesglose`. */
export const calcularResultadoRumbo: CalcularResultado = crearCalculadorRumbo();
