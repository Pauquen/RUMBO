import type { Alerta, Carrera, Perfil, PreferenciaTipo } from '../types.ts';
import { normalizeText } from '../data/normalize.ts';

export interface PreferenciaResultado {
  puntaje: number;
  tipo: PreferenciaTipo;
  regla: string;
  alertas: Alerta[];
}

type ReglaPreferencia =
  | 'corta'
  | 'tecnico'
  | 'universidad'
  | 'publica'
  | 'creativo'
  | 'cerca'
  | 'trabajar_estudiar'
  | 'abierta';

function detectarRegla(preferencia: string): ReglaPreferencia {
  const value = normalizeText(preferencia);
  if (!value || value.includes('no sabe') || value.includes('todavia')) return 'abierta';
  if (value.includes('corta') || value.includes('trabajar pronto') || value.includes('rapido'))
    return 'corta';
  if (value.includes('publica') || value.includes('beca')) return 'publica';
  if (value.includes('tecnic') || value.includes('programa tecnico')) return 'tecnico';
  if (value.includes('universidad')) return 'universidad';
  if (value.includes('creativ')) return 'creativo';
  if (value.includes('cerca') || value.includes('casa') || value.includes('ciudad')) return 'cerca';
  if (value.includes('trabajar') || value.includes('estudiar')) return 'trabajar_estudiar';
  return 'abierta';
}

function esCreativa(carrera: Carrera): boolean {
  if (carrera.area_visual === 'diseno') return true;
  const tags = carrera.intereses_afines.map((tag) => normalizeText(tag));
  return tags.some((tag) =>
    ['creatividad', 'diseno', 'dibujar', 'redes sociales', 'arte'].some((needle) =>
      tag.includes(needle),
    ),
  );
}

function contradiccion(texto: string): Alerta {
  return {
    codigo: 'PREFERENCIA_CONTRADICE',
    texto,
    severidad: 'ambar',
  };
}

function aviso(texto: string): Alerta {
  return {
    codigo: 'PREFERENCIA_CONTRADICE',
    texto,
    severidad: 'info',
  };
}

/** Reglas deterministas de preferencia. Máximo 2 puntos. */
export function evaluarPreferencia(carrera: Carrera, perfil: Perfil): PreferenciaResultado {
  const regla = detectarRegla(perfil.preferencia);
  const anios = carrera.duracion_anios;

  switch (regla) {
    case 'corta': {
      if (carrera.tipo === 'Programa técnico' || anios <= 3) {
        return {
          puntaje: 2,
          tipo: 'directa',
          regla: 'Coincide: es una opción corta para empezar a trabajar antes.',
          alertas: [],
        };
      }
      if (anios <= 5) {
        return {
          puntaje: 1,
          tipo: 'parcial',
          regla: `Se acerca: dura ${anios} años, más de lo que buscabas.`,
          alertas: [],
        };
      }
      return {
        puntaje: 0,
        tipo: 'contradice',
        regla: `No coincide: buscabas algo corto y esta carrera dura ${anios} años.`,
        alertas: [contradiccion(`Buscabas una carrera corta; esta dura ${anios} años.`)],
      };
    }
    case 'tecnico': {
      if (carrera.tipo === 'Programa técnico') {
        return {
          puntaje: 2,
          tipo: 'directa',
          regla: 'Coincide: es un programa técnico.',
          alertas: [],
        };
      }
      return {
        puntaje: 0,
        tipo: 'contradice',
        regla: `No coincide: buscabas un programa técnico y esta es una carrera universitaria de ${anios} años.`,
        alertas: [
          contradiccion(
            `Buscabas un programa técnico; esta es una carrera universitaria de ${anios} años.`,
          ),
        ],
      };
    }
    case 'universidad': {
      if (carrera.tipo === 'Carrera universitaria') {
        return {
          puntaje: 2,
          tipo: 'directa',
          regla: 'Coincide: es una carrera universitaria.',
          alertas: [],
        };
      }
      return {
        puntaje: 0,
        tipo: 'contradice',
        regla: `No coincide: buscabas una carrera universitaria y esta es una opción técnica de ${anios} años.`,
        alertas: [
          contradiccion(
            `Buscabas una carrera universitaria; esta es una opción técnica de ${anios} años.`,
          ),
        ],
      };
    }
    case 'publica': {
      if (carrera.pension_min === 0) {
        return {
          puntaje: 2,
          tipo: 'directa',
          regla: 'Coincide: hay oferta pública sin pensión (requiere examen de admisión).',
          alertas: [],
        };
      }
      if (carrera.pension_min <= perfil.presupuesto) {
        return {
          puntaje: 1,
          tipo: 'parcial',
          regla: 'Se acerca: la pensión mínima entra en tu presupuesto.',
          alertas: [],
        };
      }
      return {
        puntaje: 0,
        tipo: 'contradice',
        regla: 'No coincide: buscabas opción pública o beca y la pensión mínima supera tu presupuesto.',
        alertas: [
          contradiccion(
            'Buscabas una opción pública o con beca; la pensión mínima supera tu presupuesto.',
          ),
        ],
      };
    }
    case 'creativo': {
      if (esCreativa(carrera)) {
        return {
          puntaje: 2,
          tipo: 'directa',
          regla: 'Coincide: es una opción creativa con salidas laborales.',
          alertas: [],
        };
      }
      if (['sociales', 'servicios', 'negocios'].includes(carrera.area_visual)) {
        return {
          puntaje: 1,
          tipo: 'parcial',
          regla: 'Se acerca: tiene componentes creativos o de comunicación.',
          alertas: [],
        };
      }
      return {
        puntaje: 0,
        tipo: 'contradice',
        regla: 'No coincide del todo: buscabas algo creativo y esta opción es más técnica.',
        alertas: [aviso('Buscabas algo creativo; esta opción es más técnica.')],
      };
    }
    case 'cerca': {
      return {
        puntaje: 1,
        tipo: 'abierta',
        regla:
          'Preferencia abierta en distancia: no tenemos datos de sede; revisa si puedes estudiar cerca de casa.',
        alertas: [],
      };
    }
    case 'trabajar_estudiar': {
      return {
        puntaje: 1,
        tipo: 'parcial',
        regla:
          'Puedes combinar trabajo y estudio; revisa horarios y carga académica antes de decidir.',
        alertas: [],
      };
    }
    case 'abierta':
    default: {
      return {
        puntaje: 1,
        tipo: 'abierta',
        regla: 'Todavía estás explorando; esta opción suma información para decidir.',
        alertas: [],
      };
    }
  }
}
