import type { Carrera, Perfil } from '../types.ts';
import { normalizeText } from '../data/normalize.ts';

export interface ValidacionIa {
  ok: boolean;
  motivos: string[];
}

const PALABRAS_PROHIBIDAS = ['sueldo', 'salario', 'remuneracion', 'ciudad', 'gratis'];

// Nombres de instituciones concretas: la IA no debe inventar dónde se estudia.
const INSTITUCIONES_PROHIBIDAS = [
  'unsa',
  'san agustin',
  'catolica',
  'pucp',
  'upc',
  'senati',
  'tecsup',
  'san pablo',
  'cientifica del sur',
];

const AVISOS_GENERICOS = ['revisa', 'consulta', 'verifica', 'confirma', 'averigua', 'pregunta'];

function extraerNumeros(texto: string): number[] {
  const matches = texto.match(/\d[\d.,]*/g) ?? [];
  return matches
    .map((value) => Number(value.replace(/\./g, '').replace(/,/g, '')))
    .filter((value) => Number.isFinite(value));
}

function incluyeFrase(textoNormalizado: string, frase: string): boolean {
  return textoNormalizado.includes(normalizeText(frase));
}

/**
 * Validador anti-alucinación para textos de IA.
 * Exige que las cifras existan en la fila del CSV/perfil y bloquea datos externos.
 */
export function validateAiText(
  texto: string,
  carrera: Carrera,
  perfil: Perfil,
): ValidacionIa {
  const motivos: string[] = [];
  const normalizado = normalizeText(texto);

  for (const palabra of PALABRAS_PROHIBIDAS) {
    if (normalizado.includes(palabra)) {
      motivos.push(`Menciona "${palabra}", un dato que no debe inventar la IA.`);
    }
  }

  for (const institucion of INSTITUCIONES_PROHIBIDAS) {
    if (normalizado.includes(institucion)) {
      motivos.push(`Menciona la institución "${institucion}", que no está en el catálogo.`);
    }
  }

  const permitidos = new Set<number>([
    carrera.pension_min,
    carrera.pension_max,
    carrera.duracion_anios,
    perfil.presupuesto,
    0,
  ]);
  for (const numero of extraerNumeros(texto)) {
    if (!permitidos.has(numero)) {
      motivos.push(`La cifra ${numero} no está en la fila del catálogo ni en el perfil.`);
    }
  }

  const oraciones = texto.split(/[.!?\n]+/).map((oracion) => normalizeText(oracion));
  for (const oracion of oraciones) {
    if (!oracion) continue;
    const esAvisoGenerico = AVISOS_GENERICOS.some((verbo) => oracion.includes(verbo));
    if (oracion.includes('requisito') && !esAvisoGenerico) {
      const existe = carrera.requisitos.some((requisito) =>
        incluyeFrase(oracion, requisito),
      );
      if (!existe) motivos.push('Habla de requisitos sin citar un requisito literal del CSV.');
    }
    if (oracion.includes('salida') && !esAvisoGenerico) {
      const existe = carrera.salidas_laborales.some((salida) => incluyeFrase(oracion, salida));
      if (!existe) motivos.push('Habla de salidas sin citar una salida literal del CSV.');
    }
  }

  return { ok: motivos.length === 0, motivos: [...new Set(motivos)] };
}
