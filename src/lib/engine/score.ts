import type {
  Alerta,
  AreaVisual,
  Carrera,
  CursoEvaluado,
  Desglose,
  DesgloseDetalle,
  Nota,
  Perfil,
} from '../types.ts';
import { normalizeText, tokenize } from '../data/normalize.ts';
import { formatSoles } from '../utils/format.ts';
import { evaluarPreferencia } from './preferencias.ts';

const NOTA_PUNTAJE: Record<Nota, number> = {
  AD: 3,
  A: 2.25,
  B: 1.5,
  C: 0.5,
};

const AREA_KEYWORDS: Record<AreaVisual, string[]> = {
  tecnologia: [
    'tecnologia',
    'programar',
    'programacion',
    'videojuegos',
    'datos',
    'investigar',
    'computacion',
    'software',
    'redes',
    'seguridad digital',
    'aplicaciones',
    'web',
    'inteligencia artificial',
    'sistemas',
  ],
  ingenieria: [
    'ingenieria',
    'maquinas',
    'reparar equipos',
    'autos',
    'circuitos',
    'robotica',
    'armar cosas',
    'construccion',
    'trabajo de campo',
    'instalaciones',
    'energia',
    'industria',
    'mecanica',
    'electronica',
    'minas',
    'ambiental',
  ],
  salud: [
    'salud',
    'ayudar a personas',
    'deporte',
    'alimentacion',
    'medicina',
    'cuidar',
    'bienestar',
    'enfermeria',
    'nutricion',
    'odontologia',
    'psicologia',
  ],
  negocios: [
    'negocios',
    'emprender',
    'liderar',
    'organizar',
    'numeros',
    'orden',
    'analizar',
    'ventas',
    'administrar',
    'economia',
    'contabilidad',
    'marketing',
    'logistica',
  ],
  sociales: [
    'sociedad',
    'social',
    'sociales',
    'debatir',
    'leer',
    'justicia',
    'comunidad',
    'ensenar',
    'historia',
    'politica',
    'comunicacion',
    'derecho',
    'educacion',
    'trabajo social',
  ],
  diseno: [
    'dibujar',
    'diseno',
    'creatividad',
    'redes sociales',
    'arte',
    'ilustrar',
    'moda',
    'arquitectura',
    'grafico',
    'publicidad',
  ],
  servicios: [
    'atender personas',
    'viajar',
    'cocinar',
    'idiomas',
    'turismo',
    'hoteleria',
    'gastronomia',
    'servicio',
    'hospitalidad',
  ],
};

const AREA_LABELS: Record<AreaVisual, string[]> = {
  tecnologia: ['tecnologia'],
  ingenieria: ['ingenieria', 'industria'],
  salud: ['salud'],
  negocios: ['negocios'],
  sociales: ['sociales', 'social', 'comunicacion', 'sociedad'],
  diseno: ['diseno', 'arte', 'creatividad'],
  servicios: ['servicios', 'servicio', 'turismo'],
};

/**
 * Puentes entre intereses escritos en lenguaje de estudiante y etiquetas del
 * catálogo. Sin esto, perfiles como "música; videos" o "debatir; sociedad"
 * quedaban en cero aunque eligieran bien: el catálogo no usa esas palabras.
 * Es determinista y solo suma coincidencias, nunca inventa carreras.
 */
const INTERESES_RELACIONADOS: Record<string, string[]> = {
  musica: ['medios', 'contar historias', 'creatividad'],
  videos: ['medios', 'contar historias', 'redes sociales'],
  fotografia: ['medios', 'creatividad'],
  cine: ['medios', 'contar historias', 'creatividad'],
  sociedad: ['justicia', 'comunidad', 'sociedad'],
  personas: ['ayudar a personas', 'escuchar', 'comunidad'],
  numeros: ['analizar', 'datos'],
  maquinas: ['armar cosas', 'reparar equipos', 'instalaciones'],
  ambiente: ['medio ambiente', 'naturaleza'],
  tecnologia: ['crear aplicaciones', 'programar', 'seguridad digital'],
  dibujar: ['creatividad', 'diseño'],
  emprender: ['negocios', 'liderar'],
};

function interestMatches(profileInterest: string, tag: string): boolean {
  const a = normalizeText(profileInterest);
  const b = normalizeText(tag);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const tokensA = new Set(tokenize(a));
  const tokensB = tokenize(b);
  if (tokensB.some((token) => tokensA.has(token))) return true;
  return (INTERESES_RELACIONADOS[a] ?? []).some((relacionado) => {
    const c = normalizeText(relacionado);
    return c === b || b.includes(c) || c.includes(b);
  });
}

function matchInterestTags(carrera: Carrera, perfil: Perfil): string[] {
  return carrera.intereses_afines.filter((tag) =>
    perfil.intereses.some((interest) => interestMatches(interest, tag)),
  );
}

function areaMatches(carrera: Carrera, perfil: Perfil): boolean {
  const labels = [
    ...AREA_LABELS[carrera.area_visual],
    normalizeText(carrera.area),
    ...AREA_KEYWORDS[carrera.area_visual],
  ];
  return perfil.intereses.some((interest) =>
    labels.some((label) => interestMatches(interest, label)),
  );
}

function macroAreaMatches(carrera: Carrera, perfil: Perfil): boolean {
  return perfil.intereses.some((interest) =>
    AREA_KEYWORDS[carrera.area_visual].some((keyword) => interestMatches(interest, keyword)),
  );
}

export function evaluarIntereses(carrera: Carrera, perfil: Perfil): {
  puntaje: number;
  etiquetas: string[];
  areaCoincide: boolean;
  macroAreaCoincide: boolean;
} {
  const etiquetas = matchInterestTags(carrera, perfil);
  const areaCoincide = areaMatches(carrera, perfil);
  const macroAreaCoincide = macroAreaMatches(carrera, perfil);

  let puntaje = 0;
  if (etiquetas.length >= 2) puntaje = 4;
  else if (etiquetas.length === 1 && areaCoincide) puntaje = 4;
  else if (etiquetas.length === 1) puntaje = 2.5;
  // Elegir por área también es elegir bien: antes valía 1 punto y hundía a
  // perfiles cuyos intereses el catálogo escribe de otra forma.
  else if (areaCoincide) puntaje = 3;
  else if (macroAreaCoincide) puntaje = 1.5;
  else puntaje = 0;

  return { puntaje, etiquetas, areaCoincide, macroAreaCoincide };
}

export function courseToNoteKey(curso: string): string | null {
  const value = normalizeText(curso);
  if (value.includes('matematica')) return 'matematica';
  if (value.includes('comunicacion')) return 'comunicacion';
  if (value.includes('ciencia') && value.includes('tecnologia')) return 'ciencia_tecnologia';
  if (value.includes('ciencias sociales') || value.includes('sociales')) return 'ciencias_sociales';
  if (value.includes('ingles')) return 'ingles';
  if (value.includes('educacion fisica')) return 'educacion_fisica';
  if (value.includes('educacion') && value.includes('trabajo')) return 'educacion_trabajo';
  if (value.includes('arte')) return 'arte_cultura';
  if (value.includes('fisica')) return 'fisica';
  if (value.includes('quimica')) return 'quimica';
  if (value.includes('biologia')) return 'biologia';
  return null;
}

export function evaluarAcademico(carrera: Carrera, perfil: Perfil): {
  puntaje: number;
  cursos: CursoEvaluado[];
  cursosRefuerzo: string[];
  cursosIgnorados: string[];
  alertas: Alerta[];
} {
  const cursos: CursoEvaluado[] = [];
  const cursosRefuerzo: string[] = [];
  const cursosIgnorados: string[] = [];
  const alertas: Alerta[] = [];

  for (const curso of carrera.cursos_relacionados) {
    const key = courseToNoteKey(curso);
    const nota = key ? perfil.notas[key] : undefined;
    if (!key || !nota) {
      cursosIgnorados.push(curso);
      cursos.push({ curso, nota: null, puntaje: null });
      continue;
    }
    const puntaje = NOTA_PUNTAJE[nota];
    cursos.push({ curso, nota, puntaje });
    if (nota === 'C') {
      cursosRefuerzo.push(curso);
      alertas.push({
        codigo: 'REFORZAR_CURSO',
        texto: `Requiere reforzar ${curso}`,
        severidad: 'ambar',
      });
    }
  }

  const evaluados = cursos.filter(
    (curso): curso is CursoEvaluado & { nota: Nota; puntaje: number } =>
      curso.nota !== null && curso.puntaje !== null,
  );

  if (evaluados.length === 0) {
    return { puntaje: 1.5, cursos, cursosRefuerzo, cursosIgnorados, alertas };
  }

  const suma = evaluados.reduce((total, curso) => total + curso.puntaje, 0);
  return {
    puntaje: suma / evaluados.length,
    cursos,
    cursosRefuerzo,
    cursosIgnorados,
    alertas,
  };
}

export function evaluarPresupuesto(carrera: Carrera, perfil: Perfil): {
  puntaje: number;
  brecha: number;
  esPublica: boolean;
  alertas: Alerta[];
} {
  const presupuesto = perfil.presupuesto;
  const minimo = carrera.pension_min;
  const maximo = carrera.pension_max;
  const brecha = Math.max(0, minimo - presupuesto);
  const esPublica = minimo === 0;
  const alertas: Alerta[] = [];

  let puntaje = 0;
  if (presupuesto >= maximo) {
    puntaje = 3;
  } else if (minimo === 0) {
    puntaje = 2;
  } else if (minimo <= presupuesto) {
    puntaje = 2.5;
  } else if (brecha > 0 && brecha <= 250) {
    puntaje = 1;
    alertas.push({
      codigo: 'BRECHA_MODERADA',
      texto: `Requiere beca parcial o esfuerzo adicional: la pensión mínima supera tu presupuesto por ${formatSoles(brecha)}.`,
      severidad: 'ambar',
    });
  } else {
    puntaje = 0;
    alertas.push({
      codigo: 'FUERA_PRESUPUESTO',
      texto: `Supera tu presupuesto actual por ${formatSoles(brecha)}`,
      severidad: 'rojo',
    });
  }

  if (esPublica) {
    alertas.unshift({
      codigo: 'PUBLICA_EXAMEN',
      texto: 'Opción pública disponible · Requiere examen de admisión',
      severidad: 'info',
    });
  }

  return { puntaje, brecha, esPublica, alertas };
}

/** Motor de puntaje puro y determinista. No hace I/O. */
export function calcularDesglose(carrera: Carrera, perfil: Perfil): Desglose {
  const intereses = evaluarIntereses(carrera, perfil);
  const academico = evaluarAcademico(carrera, perfil);
  const presupuesto = evaluarPresupuesto(carrera, perfil);
  const preferencia = evaluarPreferencia(carrera, perfil);

  const total = Math.max(
    0,
    Math.min(
      12,
      intereses.puntaje + academico.puntaje + presupuesto.puntaje + preferencia.puntaje,
    ),
  );

  const detalle: DesgloseDetalle = {
    interesesCoincidentes: intereses.etiquetas,
    areaCoincide: intereses.areaCoincide,
    macroAreaCoincide: intereses.macroAreaCoincide,
    cursos: academico.cursos,
    cursosRefuerzo: academico.cursosRefuerzo,
    cursosIgnorados: academico.cursosIgnorados,
    brecha: presupuesto.brecha,
    esPublica: presupuesto.esPublica,
    preferenciaRegla: preferencia.regla,
    preferenciaTipo: preferencia.tipo,
  };

  const alerts: Alerta[] = [
    ...academico.alertas,
    ...presupuesto.alertas,
    ...preferencia.alertas,
  ];

  return {
    intereses: intereses.puntaje,
    academico: academico.puntaje,
    presupuesto: presupuesto.puntaje,
    preferencia: preferencia.puntaje,
    total,
    alertas: alerts,
    etiquetas: intereses.etiquetas,
    detalle,
  };
}

export function rankingCarreras(carreras: Carrera[], perfil: Perfil) {
  return carreras
    .map((carrera) => ({ carrera, desglose: calcularDesglose(carrera, perfil) }))
    .sort((a, b) => {
      if (b.desglose.total !== a.desglose.total) return b.desglose.total - a.desglose.total;
      if (a.carrera.pension_min !== b.carrera.pension_min)
        return a.carrera.pension_min - b.carrera.pension_min;
      return a.carrera.nombre.localeCompare(b.carrera.nombre, 'es');
    });
}

export type BandaAfinidad = 'alta' | 'media' | 'explorar';

/**
 * Lectura cualitativa del /12. Sirve para que una carta que encaja se lea en
 * verde y una que no encaja se lea como "para explorar", sin tonos de alarma
 * que parezcan indecisión del jugador.
 */
export function bandaAfinidad(total: number): { banda: BandaAfinidad; etiqueta: string } {
  if (total >= 8) return { banda: 'alta', etiqueta: 'Encaja con tu perfil' };
  if (total >= 6) return { banda: 'media', etiqueta: 'Encaja en parte' };
  return { banda: 'explorar', etiqueta: 'Para explorar' };
}

export function contarAlertasFuertes(desglose: Desglose): number {
  return desglose.alertas.filter(
    (alerta) => alerta.severidad === 'rojo' || alerta.severidad === 'ambar',
  ).length;
}

export function notaPuntaje(nota: Nota): number {
  return NOTA_PUNTAJE[nota];
}

export function interesesSinMatch(perfil: Perfil, carreras: Carrera[]): string[] {
  const ignorar = new Set(['varias cosas', 'varios', 'cosas', 'todavia no sabe', 'no sabe']);
  const vocabulario = new Set<string>();
  for (const carrera of carreras) {
    for (const tag of carrera.intereses_afines) {
      vocabulario.add(normalizeText(tag));
      for (const token of tokenize(tag)) vocabulario.add(token);
    }
    vocabulario.add(normalizeText(carrera.area));
    vocabulario.add(normalizeText(carrera.nombre));
    for (const salida of carrera.salidas_laborales) {
      for (const token of tokenize(salida)) vocabulario.add(token);
    }
  }

  return perfil.intereses.filter((interest) => {
    const normalized = normalizeText(interest);
    if (!normalized || ignorar.has(normalized)) return false;
    if (vocabulario.has(normalized)) return false;
    const tokens = tokenize(normalized);
    return tokens.length === 0 || !tokens.every((token) => vocabulario.has(token));
  });
}
