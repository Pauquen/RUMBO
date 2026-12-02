import type { Ronda } from './types.ts';

export interface PenalizacionConfig {
  /** 'reducir' aplica `factor` a las fichas del lastre; 'restar' descuenta `resta` puntos. */
  modo: 'reducir' | 'restar';
  factor: number;
  resta: number;
}

export interface RumboConfig {
  manoInicial: number;
  /** Tope de mano durante la fase de ajuste de la Ronda 1 (6 o 7). */
  handBuildMax: number;
  /**
   * Tope para añadir cartas en cada ronda (7/4/3). Las cartas que ya estaban
   * por encima al entrar se conservan como lastre; no se expulsan.
   */
  topeManoPorRonda: Record<Ronda, number>;
  /** Límite de caracteres por mensaje del chat IA (evita payloads grandes). */
  maxLongitudMensaje: number;
  /** Cartas que puntúan en cada ronda; el resto de R1 es banca. */
  scoringSlots: Record<Ronda, number>;
  /** Tope al entrar a R2/R3. Lo que exceda se marca como lastre. */
  topesEntrada: Record<2 | 3, number>;
  comodines: {
    descarte: number;
    catalogo: number;
    /** Consejos que la Carta IA puede dar en cada ronda. */
    consejoIA: number;
  };
  penalizacion: PenalizacionConfig;
  /** Por defecto, fallar una meta no bloquea: la partida sigue y el reporte lo indica. */
  failPolicy: 'continue_with_flag' | 'retry';
  /**
   * Metas calibradas con `scripts/simulate.ts` y `scripts/diagnostico-estudiante.ts`:
   * una partida de estudiante que elige por afinidad cierra la mayoría de rondas
   * en verde sin premiar decisiones al azar (ver DECISIONES.md §14).
   */
  metas: Record<Ronda, number>;
  escala: Record<Ronda, number>;
  pesos: Record<Ronda, { interes: number; presupuesto: number; contexto: number }>;
  /** El descarte/cambio puede robar una carta al azar al reponer. */
  reponerAlDescartar: boolean;
}

export const RUMBO_CONFIG: RumboConfig = {
  manoInicial: 5,
  handBuildMax: 7,
  topeManoPorRonda: { 1: 7, 2: 4, 3: 3 },
  maxLongitudMensaje: 500,
  scoringSlots: { 1: 5, 2: 4, 3: 3 },
  topesEntrada: { 2: 4, 3: 3 },
  comodines: { descarte: 2, catalogo: 2, consejoIA: 5 },
  penalizacion: { modo: 'reducir', factor: 0.25, resta: 5 },
  failPolicy: 'continue_with_flag',
  metas: { 1: 60, 2: 50, 3: 55 },
  escala: { 1: 1, 2: 1.5, 3: 2 },
  pesos: {
    1: { interes: 1, presupuesto: 0, contexto: 0 },
    2: { interes: 0.4, presupuesto: 0.6, contexto: 0 },
    3: { interes: 0.3, presupuesto: 0.3, contexto: 0.4 },
  },
  reponerAlDescartar: false,
};

/** Devuelve una copia con overrides parciales; útil para calibración y tests. */
export function conConfig(cambios: Partial<RumboConfig> = {}): RumboConfig {
  return {
    ...RUMBO_CONFIG,
    ...cambios,
    comodines: { ...RUMBO_CONFIG.comodines, ...cambios.comodines },
    penalizacion: { ...RUMBO_CONFIG.penalizacion, ...cambios.penalizacion },
    metas: { ...RUMBO_CONFIG.metas, ...cambios.metas },
    escala: { ...RUMBO_CONFIG.escala, ...cambios.escala },
    topeManoPorRonda: { ...RUMBO_CONFIG.topeManoPorRonda, ...cambios.topeManoPorRonda },
    scoringSlots: { ...RUMBO_CONFIG.scoringSlots, ...cambios.scoringSlots },
    topesEntrada: { ...RUMBO_CONFIG.topesEntrada, ...cambios.topesEntrada },
    pesos: { ...RUMBO_CONFIG.pesos, ...cambios.pesos },
  };
}
