import { z } from 'zod';
import { SENALES_CONTEXTO } from '../../src/lib/rumbo/types.ts';
import type { SenalContexto } from '../../src/lib/rumbo/types.ts';

/**
 * JSON cerrado: las rutas rechazan campos desconocidos (`strictObject`).
 * Las señales vienen de un enum cerrado; la IA solo propone, nunca puntúa.
 */
export function esSenal(valor: string): valor is SenalContexto {
  return SENALES_CONTEXTO.some((senal) => senal === valor);
}

export const senalSchema = z.string().refine(esSenal, {
  message: 'Señal fuera del catálogo cerrado.',
});

export const vacioSchema = z.strictObject({});

/** Perfil creado en el navegador (mismos campos que el CSV), para el formulario propio. */
export const perfilSchema = z.strictObject({
  id: z.string().min(1).max(64),
  nombre: z.string().max(80),
  edad: z.number().int().min(10).max(30),
  grado: z.string().max(80),
  ciudad: z.string().max(80),
  notas: z.record(z.string().max(60), z.enum(['AD', 'A', 'B', 'C'])),
  intereses: z.array(z.string().max(60)).max(40),
  fortalezas: z.array(z.string().max(60)).max(40),
  preferencia: z.string().max(120),
  presupuesto: z.number().min(0).max(100_000),
  preocupacion: z.string().max(500),
});

export const crearPartidaSchema = z
  .strictObject({
    /** Perfil del CSV (P01–P10) o perfil propio enviado completo. */
    perfilId: z.string().min(1).max(64).optional(),
    perfil: perfilSchema.optional(),
    semilla: z.union([z.string().min(1), z.number().int()]).optional(),
    /** Cartas conservadas en el swipe; el motor rellena hasta 5. */
    cartasIniciales: z.array(z.string().min(1).max(64)).max(5).optional(),
  })
  .refine((valor) => Boolean(valor.perfilId) !== Boolean(valor.perfil), {
    message: 'Envía perfilId o perfil, pero no ambos.',
  });

export const descarteSchema = z.strictObject({
  cartaId: z.string().min(1),
  reponer: z.boolean().optional(),
});

export const catalogoSchema = z.strictObject({
  carreraId: z.string().min(1),
});

export const soltarSchema = z.strictObject({
  accion: z.enum(['soltar', 'conservar']),
  cartaId: z.string().min(1),
});

export const reordenarSchema = z.strictObject({
  cartaId: z.string().min(1),
  indiceDestino: z.number().int().min(0),
});

export const chatSchema = z.strictObject({
  mensaje: z.string().min(1).max(500),
});

export const senalesSchema = z.strictObject({
  ids: z.array(senalSchema).max(SENALES_CONTEXTO.length),
});

/** Salida de la Carta IA: se valida antes de responder (anti-alucinación en Fase 6). */
export const consejoSchema = z.strictObject({
  ronda: z.number().int().min(1).max(3),
  texto: z.string().min(1),
  sugerenciaSoltar: z.string(),
});

export const respuestaChatSchema = z.strictObject({
  texto: z.string().min(1),
  senalesPropuestas: z.array(senalSchema),
});

/** Salida estructurada que debe devolver el agente al evaluar presiones. */
export const evaluacionLlmSchema = z.strictObject({
  puntajeAutonomia: z.number().int().min(0).max(100),
  nivelPresion: z.enum(['baja', 'media', 'alta']),
  lectura: z.string().min(1).max(700),
  recomendaciones: z.array(z.string().min(1).max(240)).max(4),
});

/** Evaluación que se guarda en la partida y se muestra en el informe. */
export const evaluacionSchema = evaluacionLlmSchema.extend({
  origen: z.enum(['agente', 'plantilla']),
});
