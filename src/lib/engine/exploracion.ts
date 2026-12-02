import type { Carrera } from '../types.ts';

const NOMBRES = [
  'Diseño Gráfico',
  'Ciencias de la Comunicación',
  'Marketing Digital y Publicidad',
  'Gastronomía',
  'Turismo y Hotelería',
];

/** Tres opciones cercanas para intereses que no existen en el catálogo. Nunca se presentan como ranking. */
export function carrerasDeExploracion(carreras: Carrera[]): Carrera[] {
  const elegidas: Carrera[] = [];
  for (const nombre of NOMBRES) {
    const encontrada = carreras.find((carrera) => carrera.nombre === nombre);
    if (encontrada && !elegidas.includes(encontrada)) elegidas.push(encontrada);
    if (elegidas.length === 3) return elegidas;
  }
  for (const area of ['diseno', 'sociales', 'servicios'] as const) {
    for (const carrera of carreras) {
      if (carrera.area_visual === area && !elegidas.includes(carrera)) elegidas.push(carrera);
      if (elegidas.length === 3) return elegidas;
    }
  }
  for (const carrera of carreras) {
    if (!elegidas.includes(carrera)) elegidas.push(carrera);
    if (elegidas.length === 3) return elegidas;
  }
  return elegidas;
}
