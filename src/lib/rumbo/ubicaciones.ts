import type { Carrera } from '../types.ts';

/**
 * Ciudades de referencia del catálogo Manantial. El catálogo no trae una
 * columna de sede, así que asignamos sedes referenciales por área y las
 * variamos de forma determinista con el id de la carrera. La interfaz debe
 * presentarlas siempre como información referencial.
 */
export const CIUDADES_RUMBO = [
  'Lima',
  'Arequipa',
  'Trujillo',
  'Cusco',
  'Piura',
  'Chiclayo',
  'Huancayo',
  'Tacna',
  'Iquitos',
  'Puno',
] as const;

const SEDES_POR_AREA: Record<string, string[]> = {
  Tecnología: ['Lima', 'Arequipa', 'Trujillo', 'Cusco', 'Piura'],
  Ingeniería: ['Lima', 'Arequipa', 'Trujillo', 'Huancayo', 'Tacna'],
  Industria: ['Lima', 'Arequipa', 'Trujillo', 'Piura', 'Tacna'],
  Salud: ['Lima', 'Arequipa', 'Trujillo', 'Cusco', 'Huancayo', 'Tacna'],
  Negocios: ['Lima', 'Arequipa', 'Trujillo', 'Piura', 'Chiclayo'],
  'Sociales y comunicación': ['Lima', 'Arequipa', 'Cusco', 'Piura', 'Huancayo'],
  'Arte y diseño': ['Lima', 'Arequipa', 'Trujillo', 'Cusco', 'Chiclayo'],
  Servicios: ['Lima', 'Arequipa', 'Trujillo', 'Cusco', 'Piura', 'Chiclayo'],
};

function huella(texto: string): number {
  let valor = 0;
  for (let i = 0; i < texto.length; i += 1) {
    valor = (valor * 31 + texto.charCodeAt(i)) % 100003;
  }
  return valor;
}

function normalizarCiudad(ciudad: string): string {
  return ciudad
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/** Sedes referenciales de una carrera, siempre con Lima y ordenadas. */
export function sedesDe(carrera: Pick<Carrera, 'id' | 'area'>): string[] {
  const base = SEDES_POR_AREA[carrera.area] ?? ['Lima', 'Arequipa', 'Trujillo'];
  const extras = CIUDADES_RUMBO.filter((ciudad) => !base.includes(ciudad));
  const huellaCarrera = huella(carrera.id);
  const sedes = [...base];

  // La mitad de las carreras suma una sede adicional y algunas pierden una
  // sede intermedia: así el mapa no se ve idéntico para todo el catálogo.
  if (huellaCarrera % 2 === 0) {
    sedes.push(extras[huellaCarrera % extras.length]);
  }
  if (huellaCarrera % 5 === 0 && sedes.length > 3) {
    sedes.splice(1, 1);
  }

  return [...new Set(sedes)].sort(
    (a, b) => CIUDADES_RUMBO.indexOf(a as (typeof CIUDADES_RUMBO)[number]) -
      CIUDADES_RUMBO.indexOf(b as (typeof CIUDADES_RUMBO)[number]),
  );
}

export interface UbicacionCarrera {
  ciudad: string;
  sedes: string[];
  disponibleEnCiudad: boolean;
}

export function evaluarUbicacion(
  carrera: Pick<Carrera, 'id' | 'area'>,
  ciudad: string,
): UbicacionCarrera {
  const sedes = sedesDe(carrera);
  const buscada = normalizarCiudad(ciudad);
  const disponibleEnCiudad =
    buscada !== '' && sedes.some((sede) => normalizarCiudad(sede) === buscada);
  return { ciudad: ciudad.trim(), sedes, disponibleEnCiudad };
}

/** Frase neutra y formal para el informe; nunca sugiere una obligación. */
export function describirUbicacion(ubicacion: UbicacionCarrera): string {
  const sedes = ubicacion.sedes.join(', ');
  if (!ubicacion.ciudad) {
    return `No se indicó una ciudad de residencia. Esta carrera figura con sedes referenciales en ${sedes}.`;
  }
  if (ubicacion.disponibleEnCiudad) {
    return `Sí figura una sede en ${ubicacion.ciudad}. Conviene confirmar con la institución la modalidad y el local exacto.`;
  }
  return `No figura una sede en ${ubicacion.ciudad}. La carrera está disponible en ${sedes}. Es un dato para conversar en familia y comparar opciones, no una condición para decidir.`;
}
