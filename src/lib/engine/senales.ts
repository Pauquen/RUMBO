import type { Carrera, Desglose, Eje, Perfil } from '../types.ts';
import { calcularDesglose } from './score.ts';

/**
 * Señales cualitativas que se muestran durante el juego.
 * Nunca exponen el puntaje /12 ni un ranking: eso vive solo en el reporte.
 */
export type Tono = 'ok' | 'aqua' | 'ambar' | 'rojo' | 'neutro';

export interface Senal {
  texto: string;
  tono: Tono;
  detalle: string;
}

export type BandaViabilidad = 'publica' | 'entra' | 'ajustar' | 'arriba';

export interface SenalViabilidad extends Senal {
  banda: BandaViabilidad;
  viable: boolean;
}

/** Una ruta es viable si la pensión entra en el presupuesto o hay oferta pública. */
export function esViable(
  carrera: Carrera,
  perfil: Perfil,
  desglose: Desglose = calcularDesglose(carrera, perfil),
): boolean {
  return desglose.detalle.esPublica || desglose.presupuesto >= 2;
}

export function senalVocacion(desglose: Desglose): Senal {
  const refuerzo = desglose.detalle.cursosRefuerzo;
  const nota = refuerzo.length > 0 ? ` Ojo: pide reforzar ${refuerzo[0]}.` : '';

  if (desglose.intereses >= 4) {
    return {
      texto: 'Conecta',
      tono: 'ok',
      detalle:
        (desglose.etiquetas.length > 0
          ? `Aparecen tus intereses: ${desglose.etiquetas.slice(0, 3).join(', ')}.`
          : 'Es un área que te interesa.') + nota,
    };
  }
  if (desglose.intereses >= 2.5) {
    return {
      texto: 'Cercana',
      tono: 'aqua',
      detalle:
        (desglose.etiquetas.length > 0
          ? `Se cruza con ${desglose.etiquetas.slice(0, 2).join(' y ')}.`
          : 'Tiene puntos en común contigo.') + nota,
    };
  }
  if (desglose.intereses >= 1) {
    return {
      texto: 'Te puede interesar',
      tono: 'aqua',
      detalle: 'Está en un área que aparece en tu perfil.' + nota,
    };
  }
  return {
    texto: 'Por explorar',
    tono: 'neutro',
    detalle:
      'No encontramos una conexión directa con tus intereses; puede ayudarte a ampliar el panorama.' +
      nota,
  };
}

export function senalViabilidad(
  carrera: Carrera,
  perfil: Perfil,
  desglose: Desglose = calcularDesglose(carrera, perfil),
): SenalViabilidad {
  const { brecha, esPublica } = desglose.detalle;

  if (esPublica) {
    return {
      banda: 'publica',
      viable: true,
      texto: 'Oferta pública · examen',
      tono: 'aqua',
      detalle: 'No tiene pensión, pero requiere preparar el examen de admisión.',
    };
  }
  if (perfil.presupuesto >= carrera.pension_max) {
    return {
      banda: 'entra',
      viable: true,
      texto: 'Entra en tu presupuesto',
      tono: 'ok',
      detalle: 'La pensión máxima no supera tu presupuesto actual.',
    };
  }
  if (perfil.presupuesto >= carrera.pension_min) {
    return {
      banda: 'entra',
      viable: true,
      texto: 'Entra con la pensión mínima',
      tono: 'ok',
      detalle: 'Con tu presupuesto actual, la opción de menor pensión sí entra.',
    };
  }
  if (brecha > 0 && brecha <= 250) {
    return {
      banda: 'ajustar',
      viable: false,
      texto: 'Requiere ajustar presupuesto',
      tono: 'ambar',
      detalle: 'Por poco: revisa becas o un esfuerzo adicional antes de decidir.',
    };
  }
  return {
    banda: 'arriba',
    viable: false,
    texto: 'Supera tu presupuesto',
    tono: 'rojo',
    detalle: 'La pensión mínima queda por encima de lo que puedes sostener hoy.',
  };
}

export function senalContexto(carrera: Carrera, desglose: Desglose): Senal {
  const requisitos =
    carrera.requisitos.length > 0
      ? `Revisa: ${carrera.requisitos.slice(0, 2).join(', ')}.`
      : 'Revisa los requisitos en la fuente oficial.';

  switch (desglose.detalle.preferenciaTipo) {
    case 'directa':
      return { texto: 'Encaja con lo que buscas', tono: 'ok', detalle: requisitos };
    case 'parcial':
      return {
        texto: 'Se acerca a lo que buscas',
        tono: 'aqua',
        detalle: `${desglose.detalle.preferenciaRegla} ${requisitos}`,
      };
    case 'contradice':
      return {
        texto: 'Puede chocar con tu preferencia',
        tono: 'ambar',
        detalle: `${desglose.detalle.preferenciaRegla} ${requisitos}`,
      };
    default:
      return {
        texto: 'Revisa cómo encaja',
        tono: 'neutro',
        detalle: `Todavía estás explorando; revisa horarios, modalidad y tiempo. ${requisitos}`,
      };
  }
}

export function senalDeEje(
  eje: Eje,
  carrera: Carrera,
  perfil: Perfil,
  desglose: Desglose = calcularDesglose(carrera, perfil),
): Senal {
  if (eje === 'vocacion') return senalVocacion(desglose);
  if (eje === 'viabilidad') return senalViabilidad(carrera, perfil, desglose);
  return senalContexto(carrera, desglose);
}

export const ETIQUETA_EJE: Record<Eje, string> = {
  vocacion: 'Vocación',
  viabilidad: 'Viabilidad',
  contexto: 'Contexto',
};

export const PREGUNTA_EJE: Record<Eje, string> = {
  vocacion: '¿Me llama?',
  viabilidad: '¿Lo puedo sostener?',
  contexto: '¿Funciona para mi vida?',
};
