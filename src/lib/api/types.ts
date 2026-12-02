import type {
  Carrera,
  Eje,
  MicroRespuesta,
  Partida,
  Perfil,
} from '../types.ts';
import type { ReporteFamiliar } from '../engine/report.ts';

/**
 * Contrato que debe cumplir el backend cuando se conecte (Fastify + Google ADK).
 * La app usa hoy un adaptador local (motor puro + plantillas), pero los
 * componentes pueden migrar a esta interfaz sin cambiar la UI.
 */
export interface RumboApi {
  getCatalogo(): Promise<Carrera[]>;
  getPerfiles(): Promise<Perfil[]>;
  crearPartida(perfil: Perfil, seed?: number): Promise<Partida>;
  getPartida(id: string): Promise<Partida | null>;
  swipe(partidaId: string, carreraId: string, accion: 'conservar' | 'descartar'): Promise<Partida>;
  terminarSwipe(partidaId: string): Promise<Partida>;
  elegirEje(partidaId: string, eje: Eje, carreraId: string): Promise<Partida>;
  avanzarEje(partidaId: string): Promise<Partida>;
  irAEje(partidaId: string, eje: Eje): Promise<Partida>;
  responderMicro(partidaId: string, carreraId: string, respuesta: MicroRespuesta): Promise<Partida>;
  pistaIa(partidaId: string): Promise<{ partida: Partida; texto: string }>;
  rescatar(partidaId: string, carreraId: string, reemplazarId?: string): Promise<Partida>;
  cerrarRuta(partidaId: string): Promise<Partida>;
  mapearIntereses(texto: string): Promise<string[]>;
  explicar(partidaId: string, carreraId: string): Promise<string>;
  reporte(partidaId: string): Promise<ReporteFamiliar>;
}
