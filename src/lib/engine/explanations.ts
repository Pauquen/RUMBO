import type { Carrera, Desglose, Perfil } from '../types.ts';
import { normalizeText } from '../data/normalize.ts';
import { formatDuration, formatSoles } from '../utils/format.ts';

export const PREGUNTAS_FAMILIA = [
  '¿Cuál de las tres te da más tranquilidad, y por qué?',
  '¿Qué camino podríamos sostener sin endeudarnos?',
  '¿Con quién más podríamos hablar antes de decidir?',
];

export const TRANSPARENCIA_DATOS =
  'Datos del catálogo Rumbo. Costos referenciales. Una pensión de S/ 0 indica oferta pública sin pensión y requiere examen de admisión. Perfil ficticio. Esta es una orientación, no una decisión.';

function unir(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

function lineaIntereses(carrera: Carrera, desglose: Desglose): string {
  if (desglose.etiquetas.length > 0) {
    return `Coincide con tus intereses: ${unir(desglose.etiquetas.slice(0, 3))}.`;
  }
  if (desglose.detalle.areaCoincide) {
    return `Está en un área que te interesa: ${carrera.area}.`;
  }
  return 'Todavía no hay una etiqueta de interés que coincida; puedes explorarla para ampliar tu panorama.';
}

function lineaAcademica(carrera: Carrera, desglose: Desglose): string {
  const evaluados = desglose.detalle.cursos.filter((curso) => curso.nota !== null);
  if (evaluados.length === 0) {
    return `No hay notas comparables en tu perfil para los cursos de ${carrera.nombre}; el componente académico queda neutro.`;
  }
  const cursos = evaluados.map((curso) => `${curso.curso} (${curso.nota})`).join(', ');
  if (desglose.detalle.cursosRefuerzo.length > 0) {
    return `Tus notas en ${cursos} suman ${desglose.academico.toFixed(1)} de 3. Necesitas reforzar ${unir(desglose.detalle.cursosRefuerzo)}.`;
  }
  return `Tus notas en ${cursos} suman ${desglose.academico.toFixed(1)} de 3.`;
}

function lineaCostoYPreferencia(carrera: Carrera, perfil: Perfil, desglose: Desglose): string {
  const presupuesto = formatSoles(perfil.presupuesto);
  let costo: string;
  if (desglose.detalle.esPublica) {
    costo = `Hay oferta pública sin pensión (requiere examen de admisión); la pensión referencial va de S/ 0 a ${formatSoles(carrera.pension_max)}.`;
  } else if (desglose.detalle.brecha > 250) {
    costo = `La pensión mínima es ${formatSoles(carrera.pension_min)} y supera tu presupuesto de ${presupuesto} por ${formatSoles(desglose.detalle.brecha)}.`;
  } else if (desglose.detalle.brecha > 0) {
    costo = `La pensión mínima es ${formatSoles(carrera.pension_min)} y queda ${formatSoles(desglose.detalle.brecha)} por encima de tu presupuesto: requiere beca parcial o esfuerzo adicional.`;
  } else if (perfil.presupuesto >= carrera.pension_max) {
    costo = `La pensión va de ${formatSoles(carrera.pension_min)} a ${formatSoles(carrera.pension_max)} y entra completa en tu presupuesto de ${presupuesto}.`;
  } else {
    costo = `La pensión va de ${formatSoles(carrera.pension_min)} a ${formatSoles(carrera.pension_max)}; con tu presupuesto de ${presupuesto}, la opción mínima sí entra.`;
  }
  return `${costo} ${desglose.detalle.preferenciaRegla}`;
}

/** Explicación determinista de 3 líneas. Solo usa datos del perfil y de la fila CSV. */
export function explicarCarrera(carrera: Carrera, perfil: Perfil, desglose: Desglose): string[] {
  return [
    lineaIntereses(carrera, desglose),
    lineaAcademica(carrera, desglose),
    lineaCostoYPreferencia(carrera, perfil, desglose),
  ];
}

export function primerPaso(carrera: Carrera): string {
  if (carrera.tipo === 'Programa técnico') {
    return `Visita un instituto que ofrezca ${carrera.nombre} y pregunta por la duración real, las prácticas y los horarios.`;
  }
  return `Revisa el plan de estudios de ${carrera.nombre} en dos universidades y conversa con alguien que ya esté estudiando.`;
}

export function cartaParaFamilia(perfil: Perfil, elegidas: Carrera[]): string {
  const nombres = elegidas.map((carrera) => carrera.nombre);
  const min = Math.min(...elegidas.map((carrera) => carrera.pension_min));
  const max = Math.max(...elegidas.map((carrera) => carrera.pension_max));
  const publicas = elegidas.filter((carrera) => carrera.pension_min === 0);
  const duraciones = elegidas.map(
    (carrera) => `${carrera.nombre}: ${formatDuration(carrera.duracion_anios)}`,
  );
  const preocupacion = normalizeText(perfil.preocupacion);

  const lineas: string[] = [
    `Sobre mi preocupación ("${perfil.preocupacion}"): quiero conversar esto con ustedes, no cerrarlo solo.`,
  ];

  if (
    preocupacion.includes('pagar') ||
    preocupacion.includes('costo') ||
    preocupacion.includes('pension') ||
    preocupacion.includes('dinero') ||
    preocupacion.includes('plata') ||
    preocupacion.includes('beca')
  ) {
    lineas.push(
      `Las 3 opciones tienen pensiones referenciales entre ${formatSoles(min)} y ${formatSoles(max)} al mes; mi presupuesto es ${formatSoles(perfil.presupuesto)}.`,
    );
  }

  if (
    preocupacion.includes('presion') ||
    preocupacion.includes('familia') ||
    preocupacion.includes('medicina')
  ) {
    lineas.push(
      'Estas 3 opciones son hipótesis para conversar, no un veredicto: la decisión final quiero tomarla con información y con ustedes.',
    );
  }

  if (
    preocupacion.includes('ciudad') ||
    preocupacion.includes('mudar') ||
    preocupacion.includes('cerca')
  ) {
    lineas.push(
      'El catálogo no trae datos de sede o distancia; eso tendríamos que revisarlo juntos antes de decidir.',
    );
  }

  if (
    preocupacion.includes('aguantar') ||
    preocupacion.includes('larga') ||
    preocupacion.includes('tiempo')
  ) {
    lineas.push(`Las duraciones son: ${unir(duraciones)}.`);
  }

  if (publicas.length > 0) {
    lineas.push(
      `${publicas.length} de las 3 opciones ${publicas.length === 1 ? 'tiene' : 'tienen'} oferta pública sin pensión; eso sí requiere preparar el examen de admisión.`,
    );
  }

  lineas.push(`Los 3 caminos son: ${unir(nombres)}.`);
  lineas.push(TRANSPARENCIA_DATOS);

  return lineas.join('\n');
}

export function resumenPerfil(perfil: Perfil): string {
  return `${perfil.id} · ${perfil.edad} años · ${perfil.ciudad || 'ciudad no indicada'} · Presupuesto ${formatSoles(perfil.presupuesto)} al mes`;
}

export function carrerasPorIds(carreras: Carrera[], ids: string[]): Carrera[] {
  return ids.map((id) => {
    const carrera = carreras.find((item) => item.id === id);
    if (!carrera) throw new Error(`No existe la carrera ${id}.`);
    return carrera;
  });
}
