import type { Carrera, Perfil } from '../types.ts';
import type { RumboConfig } from './rumbo.config.ts';

export type Ronda = 1 | 2 | 3;

export type FaseRumbo =
  | 'SETUP'
  | 'R1_AJUSTE'
  | 'R1_RESULTADO'
  | 'R1_SOLTAR'
  | 'R2_AJUSTE'
  | 'R2_RESULTADO'
  | 'R2_SOLTAR'
  | 'R3_AJUSTE'
  | 'R3_RESULTADO'
  | 'REPORTE';

export type EstadoCarta = 'activa' | 'banca' | 'lastre';
export type OrigenCarta = 'inicial' | 'robo' | 'comodin_catalogo';

export interface CartaEnMano {
  carreraId: string;
  estado: EstadoCarta;
  origen: OrigenCarta;
}

export interface ComodinesRumbo {
  /** Descarte/cambio: la carta vuelve al mazo. 2 por partida. */
  descarte: number;
  /** Elección libre desde el catálogo de 40. 2 por partida. */
  catalogo: number;
  /** Consejos de la Carta IA: 5 por ronda. */
  consejoIA: number;
}

/** Enum cerrado: la IA propone, el jugador confirma. Nunca puntúa directamente. */
export type SenalContexto =
  | 'decision_propia'
  | 'presion_familiar'
  | 'estereotipo_de_genero'
  | 'estereotipo_de_prestigio'
  | 'miedo_economico'
  | 'sin_informacion';

export const SENALES_CONTEXTO: readonly SenalContexto[] = [
  'decision_propia',
  'presion_familiar',
  'estereotipo_de_genero',
  'estereotipo_de_prestigio',
  'miedo_economico',
  'sin_informacion',
];

export type NivelPresion = 'baja' | 'media' | 'alta';

/**
 * Lectura contextual de la IA sobre las presiones que el jugador confirmó.
 * No es un puntaje de ronda: nunca cambia las fichas del juego.
 */
export interface EvaluacionPresiones {
  /** 0–100: más alto = más autonomía y menos presiones confirmadas. */
  puntajeAutonomia: number;
  nivelPresion: NivelPresion;
  lectura: string;
  recomendaciones: string[];
  origen: 'agente' | 'plantilla';
}

export interface ComboDetectado {
  id: string;
  nombre: string;
  bonoPlano?: number;
  multiplicador?: number;
  cartas: string[];
}

/** La explicación estructurada alimenta la animación de fichas y el reporte. */
export interface ExplicacionCarta {
  carreraId: string;
  fichas: number;
  detalle: string;
  combos: string[];
  /** Multiplicador tipo Balatro que se aplica a esta carta (1 = sin combos). */
  multiplicador?: number;
  /** Bono plano de combos que cae solo en esta carta, ya escalado por ronda. */
  bonoPlano?: number;
}

export interface ResultadoRonda {
  ronda: Ronda;
  meta: number;
  score: number;
  alcanzo: boolean;
  combos: ComboDetectado[];
  porCarta: ExplicacionCarta[];
  sugerenciaSoltar: string;
}

export interface MensajeIA {
  id: string;
  ronda: Ronda;
  texto: string;
  ts: number;
  autor: 'jugador' | 'ia';
}

export interface EventoHistorialRumbo {
  tipo: string;
  detalle: string;
  ts: number;
}

export interface PartidaRumbo {
  schemaVersion: 3;
  id: string;
  seed: number;
  perfil: Perfil;
  fase: FaseRumbo;
  ronda: Ronda;
  mano: CartaEnMano[];
  mazo: string[];
  comodines: ComodinesRumbo;
  resultados: ResultadoRonda[];
  /** Propuestas de la IA (sin efecto en el score hasta ser confirmadas). */
  senalesContexto: SenalContexto[];
  /** Únicas señales que el motor puede usar: siempre confirmadas por el jugador. */
  senalesConfirmadas: SenalContexto[];
  /** Evaluación contextual de presiones/prejuicios; informativa, no puntúa rondas. */
  evaluacionPresiones?: EvaluacionPresiones;
  /** Exactamente 3 carreras al cerrar la partida. */
  finales: string[];
  /** Consejos IA pedidos en cada ronda (máximo 5 por ronda). */
  consejosPorRonda: Partial<Record<Ronda, number>>;
  mensajesChat: MensajeIA[];
  /** Cartas que el jugador conservó a pesar de la sugerencia de soltarlas. */
  conservadas: string[];
  /** Evita avanzar de ronda sin haber soltado o conservado la carta sugerida. */
  resueltaSoltar: Partial<Record<Ronda, boolean>>;
  /** Rondas en que no se alcanzó la meta; la partida continúa y el reporte lo dice. */
  metasNoAlcanzadas: Ronda[];
  /** Estado del PRNG: solo avanza con operaciones aleatorias (robo/reparto). */
  rngEstado: number;
  cerrada: boolean;
  creadaEn: number;
  actualizadaEn: number;
  historial: EventoHistorialRumbo[];
}

export type EventoRumbo =
  | { tipo: 'ROBAR' }
  | { tipo: 'USAR_COMODIN_DESCARTE'; cartaId: string; reponer?: boolean }
  | { tipo: 'USAR_COMODIN_CATALOGO'; carreraId: string }
  | { tipo: 'REORDENAR'; cartaId: string; indiceDestino: number }
  | { tipo: 'JUGAR_RONDA' }
  | { tipo: 'SOLTAR'; cartaId: string }
  | { tipo: 'CONSERVAR'; cartaId: string }
  | { tipo: 'PEDIR_CONSEJO' }
  | { tipo: 'ENVIAR_CHAT'; mensaje: string }
  | { tipo: 'CONFIRMAR_SENALES'; ids: SenalContexto[] }
  | { tipo: 'SIGUIENTE' }
  | { tipo: 'CERRAR' };

export interface ContextoResultado {
  ronda: Ronda;
  partida: PartidaRumbo;
  carreras: Carrera[];
  config: RumboConfig;
}

/** La Fase 2 sustituye el calculador inyectado por el motor de fichas × multiplicador. */
export type CalcularResultado = (contexto: ContextoResultado) => ResultadoRonda;
