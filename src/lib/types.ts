export type Nota = 'AD' | 'A' | 'B' | 'C';

export type AreaVisual =
  | 'tecnologia'
  | 'ingenieria'
  | 'salud'
  | 'negocios'
  | 'sociales'
  | 'diseno'
  | 'servicios';

export type CarreraTipo = 'Carrera universitaria' | 'Programa técnico';

export interface Carrera {
  id: string;
  nombre: string;
  tipo: CarreraTipo;
  area: string;
  duracion_anios: number;
  pension_min: number;
  pension_max: number;
  requisitos: string[];
  cursos_relacionados: string[];
  intereses_afines: string[];
  salidas_laborales: string[];
  /** Datos visuales cruzados desde careers-index.json */
  area_visual: AreaVisual;
  asset: string;
  color: string;
}

export interface Perfil {
  id: string;
  nombre: string;
  edad: number;
  grado: string;
  ciudad: string;
  notas: Record<string, Nota>;
  intereses: string[];
  fortalezas: string[];
  preferencia: string;
  presupuesto: number;
  preocupacion: string;
}

export type AlertaCodigo =
  | 'REFORZAR_CURSO'
  | 'FUERA_PRESUPUESTO'
  | 'BRECHA_MODERADA'
  | 'PUBLICA_EXAMEN'
  | 'PREFERENCIA_CONTRADICE';

export type AlertaSeveridad = 'info' | 'ambar' | 'rojo';

export interface Alerta {
  codigo: AlertaCodigo;
  texto: string;
  severidad: AlertaSeveridad;
}

export interface CursoEvaluado {
  curso: string;
  nota: Nota | null;
  puntaje: number | null;
}

export type PreferenciaTipo = 'directa' | 'parcial' | 'contradice' | 'abierta';

export interface DesgloseDetalle {
  interesesCoincidentes: string[];
  areaCoincide: boolean;
  macroAreaCoincide: boolean;
  cursos: CursoEvaluado[];
  cursosRefuerzo: string[];
  cursosIgnorados: string[];
  brecha: number;
  esPublica: boolean;
  preferenciaRegla: string;
  preferenciaTipo: PreferenciaTipo;
}

export interface Desglose {
  intereses: number;
  academico: number;
  presupuesto: number;
  preferencia: number;
  total: number;
  alertas: Alerta[];
  etiquetas: string[];
  detalle: DesgloseDetalle;
}

export type Fase = 'SWIPE' | 'VOCACION' | 'VIABILIDAD' | 'CONTEXTO' | 'REPORTE';

export type Eje = 'vocacion' | 'viabilidad' | 'contexto';

export interface EleccionesEje {
  vocacion: string | null;
  viabilidad: string | null;
  contexto: string | null;
}

export type MicroRespuesta = 'si' | 'no' | 'no_se';

export interface Comodines {
  catalogo: number;
  ia: number;
}

export interface MensajeCompanion {
  id: string;
  eje: Eje | 'general';
  texto: string;
  ts: number;
}

export type EventoPartidaTipo =
  | 'INICIO'
  | 'SWIPE_CONSERVAR'
  | 'SWIPE_DESCARTAR'
  | 'TERMINAR_SWIPE'
  | 'EJE'
  | 'DESCARTAR'
  | 'CATALOGO'
  | 'MICRO'
  | 'IA'
  | 'ELEGIR';

export interface EventoPartida {
  tipo: EventoPartidaTipo;
  detalle: string;
  ts: number;
}

export interface Partida {
  id: string;
  schemaVersion: 2;
  perfil: Perfil;
  seed: number;
  fase: Fase;
  mazo: string[];
  mano: string[];
  descarte: string[];
  elecciones: EleccionesEje;
  microRespuestas: Record<string, MicroRespuesta>;
  comodines: Comodines;
  mensajesIa: MensajeCompanion[];
  avisoSeguridad: string | null;
  elegidas: string[];
  /** Cartas del swipe marcadas como reto: se pueden descartar sin presión. */
  retos?: string[];
  creadaEn: number;
  actualizadaEn: number;
  historial: EventoPartida[];
}

export interface CarreraConDesglose {
  carrera: Carrera;
  desglose: Desglose;
}
