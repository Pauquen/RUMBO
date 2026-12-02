import type { Carrera, Desglose, Eje, Partida, Perfil } from '../types.ts';
import { calcularDesglose } from './score.ts';
import { ETIQUETA_EJE } from './senales.ts';
import {
  PREGUNTAS_FAMILIA,
  TRANSPARENCIA_DATOS,
  cartaParaFamilia,
  explicarCarrera,
  primerPaso,
  resumenPerfil,
} from './explanations.ts';
import { formatDuration, formatScore, formatSoles } from '../utils/format.ts';

export interface ReporteCamino {
  carrera: Carrera;
  eje: Eje;
  desglose: Desglose;
  explicacion: string[];
  primerPaso: string;
  queEncaja: string[];
  queNoEncaja: string[];
}

export interface ReporteFamiliar {
  perfil: Perfil;
  caminos: ReporteCamino[];
  preguntas: string[];
  cartaFamilia: string;
  transparencia: string;
  resumen: string;
  textoWhatsApp: string;
}

function textosQueEncajan(carrera: Carrera, desglose: Desglose): string[] {
  const items: string[] = [];
  if (desglose.etiquetas.length > 0) {
    items.push(`Coincide con tus intereses: ${desglose.etiquetas.slice(0, 4).join(', ')}.`);
  } else if (desglose.detalle.areaCoincide) {
    items.push(`Está en un área que te interesa: ${carrera.area}.`);
  }
  if (desglose.academico >= 2) {
    const cursos = desglose.detalle.cursos
      .filter((curso) => curso.nota === 'AD' || curso.nota === 'A')
      .map((curso) => curso.curso);
    if (cursos.length > 0) items.push(`Tus notas acompañan en ${cursos.join(', ')}.`);
  }
  if (desglose.presupuesto >= 2.5) {
    items.push('Entra en tu presupuesto actual.');
  }
  if (desglose.detalle.preferenciaTipo === 'directa') {
    items.push('Coincide con la preferencia que declaraste.');
  }
  if (desglose.detalle.esPublica) {
    items.push('Hay opción pública sin pensión; requiere preparar el examen de admisión.');
  }
  if (items.length === 0) items.push('Es una opción para explorar y comparar con calma.');
  return items;
}

function textosQueNoEncajan(desglose: Desglose): string[] {
  const items: string[] = [];
  for (const alerta of desglose.alertas) {
    if (alerta.severidad === 'ambar' || alerta.severidad === 'rojo') {
      items.push(alerta.texto);
    }
  }
  if (desglose.detalle.brecha > 0 && !items.some((item) => item.includes('presupuesto'))) {
    items.push(`La pensión mínima supera tu presupuesto por ${formatSoles(desglose.detalle.brecha)}.`);
  }
  if (desglose.detalle.preferenciaTipo === 'contradice') {
    items.push(desglose.detalle.preferenciaRegla);
  }
  if (items.length === 0) {
    items.push('No encontramos una alerta fuerte; revisa horarios, sedes y requisitos antes de decidir.');
  }
  return items;
}

function lineasAlerta(desglose: Desglose): string {
  const alertas = desglose.alertas
    .filter((alerta) => alerta.severidad !== 'info')
    .map((alerta) => alerta.texto);
  return alertas.length > 0 ? alertas.join(' ') : 'Sin alertas fuertes.';
}

function construirTextoWhatsApp(
  perfil: Perfil,
  caminos: ReporteCamino[],
  carta: string,
): string {
  const lineas: string[] = [
    'Rumbo — 3 caminos para conversar',
    resumenPerfil(perfil),
    `Preocupación: "${perfil.preocupacion}"`,
    '',
  ];

  caminos.forEach((camino, index) => {
    const { carrera, desglose, explicacion, eje } = camino;
    lineas.push(
      `${index + 1}) ${carrera.nombre} · ${carrera.tipo} · ${carrera.area}`,
      `   Eje: ${ETIQUETA_EJE[eje]}`,
      `   Duración: ${formatDuration(carrera.duracion_anios)} · Afinidad: ${formatScore(desglose.total)}/12`,
      `   Pensión referencial: ${formatSoles(carrera.pension_min)} – ${formatSoles(carrera.pension_max)} al mes`,
      `   Requisitos: ${carrera.requisitos.join('; ')}`,
      `   Salidas: ${carrera.salidas_laborales.join('; ')}`,
      `   Por qué: ${explicacion.join(' ')}`,
      `   Alertas: ${lineasAlerta(desglose)}`,
      '',
    );
  });

  lineas.push('Para conversar en casa:');
  PREGUNTAS_FAMILIA.forEach((pregunta, index) => {
    lineas.push(`${index + 1}. ${pregunta}`);
  });
  lineas.push('', 'Carta para mi familia:', carta, '', TRANSPARENCIA_DATOS);
  return lineas.join('\n');
}

export function generarReporte(partida: Partida, carreras: Carrera[]): ReporteFamiliar {
  if (partida.elegidas.length !== 3) {
    throw new Error('El reporte necesita exactamente 3 caminos elegidos.');
  }
  const elegidas = partida.elegidas.map((id) => {
    const carrera = carreras.find((item) => item.id === id);
    if (!carrera) throw new Error(`No existe la carrera ${id}.`);
    return carrera;
  });

  const caminos: ReporteCamino[] = elegidas.map((carrera) => {
    const desglose = calcularDesglose(carrera, partida.perfil);
    const eje =
      (['vocacion', 'viabilidad', 'contexto'] as Eje[]).find(
        (candidato) => partida.elecciones[candidato] === carrera.id,
      ) ?? 'vocacion';
    return {
      carrera,
      eje,
      desglose,
      explicacion: explicarCarrera(carrera, partida.perfil, desglose),
      primerPaso: primerPaso(carrera),
      queEncaja: textosQueEncajan(carrera, desglose),
      queNoEncaja: textosQueNoEncajan(desglose),
    };
  });

  const carta = cartaParaFamilia(partida.perfil, elegidas);

  return {
    perfil: partida.perfil,
    caminos,
    preguntas: PREGUNTAS_FAMILIA,
    cartaFamilia: carta,
    transparencia: TRANSPARENCIA_DATOS,
    resumen: resumenPerfil(partida.perfil),
    textoWhatsApp: construirTextoWhatsApp(partida.perfil, caminos, carta),
  };
}
