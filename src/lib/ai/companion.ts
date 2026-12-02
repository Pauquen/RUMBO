import type { Carrera, Eje, EleccionesEje, Perfil } from '../types.ts';
import { normalizeText } from '../data/normalize.ts';
import { hashString } from '../engine/seed.ts';
import { calcularDesglose } from '../engine/score.ts';
import { senalViabilidad } from '../engine/senales.ts';

export interface CompanionInput {
  perfil: Perfil;
  eje: Eje;
  mano: Carrera[];
  elecciones: EleccionesEje;
  carreras: Carrera[];
  /** Cantidad de mensajes previos: hace determinista la elección de la pista. */
  turno: number;
}

export interface ValidacionCompanion {
  ok: boolean;
  motivos: string[];
}

const PALABRAS_PROHIBIDAS = ['sueldo', 'salario', 'remuneracion', 'ciudad', 'gratis'];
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
const FRASES_RECOMENDACION = ['la mejor es', 'deberias elegir', 'elige esta', 'te recomiendo'];

const FALLBACK: Record<Eje, string> = {
  vocacion:
    'Elige la carta que más curiosidad te dé; las demás siguen ahí para comparar con calma.',
  viabilidad:
    'Mira cuál te deja margen para imprevistos, no solo la que cabe justo en el presupuesto.',
  contexto:
    'Revisa cómo se vería tu semana con cada opción y cuánto tiempo real te pediría.',
};

function interesesIncluyen(perfil: Perfil, palabras: string[]): boolean {
  return perfil.intereses.some((interes) => {
    const valor = normalizeText(interes);
    return palabras.some((palabra) => valor.includes(palabra));
  });
}

function algunaArea(mano: Carrera[], area: string): boolean {
  return mano.some((carrera) => carrera.area_visual === area);
}

function hayRefuerzo(mano: Carrera[], perfil: Perfil): boolean {
  return mano.some((carrera) => calcularDesglose(carrera, perfil).detalle.cursosRefuerzo.length > 0);
}

function algunContextoContradice(mano: Carrera[], perfil: Perfil): boolean {
  return mano.some(
    (carrera) => calcularDesglose(carrera, perfil).detalle.preferenciaTipo === 'contradice',
  );
}

/**
 * Validador específico del companion: sin cifras, sin datos inventados,
 * sin instituciones y sin nombrar una carrera concreta (nada de recomendaciones).
 */
export function validateCompanionText(texto: string, carreras: Carrera[]): ValidacionCompanion {
  const motivos: string[] = [];
  if (/\d/.test(texto)) motivos.push('Incluye una cifra que no puedo respaldar.');

  const normalizado = normalizeText(texto);
  for (const palabra of PALABRAS_PROHIBIDAS) {
    if (normalizado.includes(palabra)) motivos.push(`Menciona "${palabra}".`);
  }
  for (const institucion of INSTITUCIONES_PROHIBIDAS) {
    if (normalizado.includes(institucion)) motivos.push(`Menciona la institución "${institucion}".`);
  }
  for (const frase of FRASES_RECOMENDACION) {
    if (normalizado.includes(frase)) motivos.push('Da una recomendación directa.');
  }
  for (const carrera of carreras) {
    if (normalizado.includes(normalizeText(carrera.nombre))) {
      motivos.push(`Nombra la carrera "${carrera.nombre}".`);
    }
  }
  return { ok: motivos.length === 0, motivos: [...new Set(motivos)] };
}

function candidatos(input: CompanionInput): string[] {
  const { perfil, eje, mano, carreras } = input;
  const lista: string[] = [];

  if (eje === 'vocacion') {
    const areas = new Set(mano.map((carrera) => carrera.area_visual));
    if (mano.length > 1 && areas.size === 1) {
      lista.push(
        'Tus cartas se parecen bastante entre sí. ¿Te gustaría dejar un espacio para algo que no habías considerado?',
      );
    }
    if (
      interesesIncluyen(perfil, ['salud', 'cuidar', 'ayudar', 'medicina', 'bienestar']) &&
      !algunaArea(mano, 'salud')
    ) {
      lista.push(
        'Veo que te importa ayudar a otras personas, pero en tu mano no hay opciones de salud. ¿Fue a propósito o quieres explorar?',
      );
    }
    if (hayRefuerzo(mano, perfil)) {
      lista.push(
        'Una de tus cartas te pediría reforzar un curso. No es un muro: es una pista de qué practicar si te atrae.',
      );
    }
    lista.push('Piensa en cuál te daría curiosidad por aprender más, aunque no sea la más obvia.');
    lista.push(
      'No hace falta que la primera te convenza del todo; a veces una carta te llama por una razón que aún no nombras.',
    );
  } else if (eje === 'viabilidad') {
    const viables = mano.filter((carrera) => senalViabilidad(carrera, perfil).viable);
    const ajustan = mano.filter(
      (carrera) => senalViabilidad(carrera, perfil).banda === 'ajustar',
    );
    const publicas = mano.filter((carrera) => carrera.pension_min === 0);

    if (publicas.length === 0 && perfil.presupuesto <= 1000) {
      lista.push(
        'Hay caminos con oferta pública en el catálogo. Si el presupuesto te preocupa, puede valer una mirada.',
      );
    }
    if (viables.length >= 2) {
      lista.push(
        'Varias de tus cartas parecen sostenibles. Aun así, compara cuál te dejaría margen para un imprevisto.',
      );
    }
    if (ajustan.length > 0) {
      lista.push(
        'Alguna carta pide ajustar un poco el presupuesto. Vale preguntar por becas y horarios antes de descartarla.',
      );
    }
    if (viables.length === 0) {
      lista.push(
        'Ahora mismo ninguna carta entra claramente en tu presupuesto. Puedes usar el Rescate para mirar opciones con oferta pública.',
      );
    }
    lista.push('No hace falta resolver el dinero hoy; sí saber cuál te dejaría dormir tranquilo.');
    lista.push('Piensa en lo que puedes sostener varios años, no solo el primer mes.');
  } else {
    if (algunContextoContradice(mano, perfil)) {
      lista.push(
        'Hay una carta que se aleja de lo que buscas. ¿La mantienes por curiosidad o la cambias?',
      );
    }
    if (interesesIncluyen(perfil, ['presion', 'familia', 'decepcionar', 'miedo'])) {
      lista.push(
        'Lo que te preocupa también es información. Puedes llevar esa duda a la conversación en casa.',
      );
    }
    lista.push(
      'Revisa horarios, requisitos y cuánto tiempo real te pediría. La vida cotidiana también cuenta.',
    );
    lista.push('Piensa si te ves estudiando esto un martes cualquiera, no solo en el día ideal.');
  }

  // Validación temprana: la función solo devuelve pistas seguras.
  return lista.filter((texto) => validateCompanionText(texto, carreras).ok);
}

/**
 * Pista determinista del companion IA. No recomienda una carrera concreta y
 * siempre pasa el validador; si no, cae a una frase segura.
 */
export function generarPistaCompanion(input: CompanionInput): string {
  const lista = candidatos(input);
  if (lista.length === 0) return FALLBACK[input.eje];

  const clave = `${input.perfil.id}|${input.eje}|${input.turno}`;
  const indice = hashString(clave) % lista.length;
  const elegida = lista[indice];
  return validateCompanionText(elegida, input.carreras).ok ? elegida : FALLBACK[input.eje];
}

export const MENSAJE_INICIAL_COMPANION =
  'Soy tu comodín. Te doy pistas sueltas para pensar, no una respuesta hecha.';

export { FALLBACK as FALLBACK_COMPANION };

/** Reservado para futuras llamadas a un proveedor real (Google ADK). */
export interface CompanionProvider {
  mode: 'template' | 'live';
  sugerir(input: CompanionInput): Promise<string>;
}
