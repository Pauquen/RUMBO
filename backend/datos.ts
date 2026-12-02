import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRumboData } from '../src/lib/data/loadData.ts';
import type { CareerIndexEntry } from '../src/lib/data/loadData.ts';
import type { Carrera, Perfil } from '../src/lib/types.ts';

/** Los datos de la API son exactamente los CSV del repo, sin carreras inventadas. */
export interface DatosRumbo {
  carreras: Carrera[];
  perfiles: Perfil[];
}

export function cargarDatosRumbo(root = process.cwd()): DatosRumbo {
  const carrerasCsv = readFileSync(join(root, 'src/data/manantial-carreras.csv'), 'utf8');
  const perfilesCsv = readFileSync(join(root, 'src/data/manantial-perfiles.csv'), 'utf8');
  const index = JSON.parse(
    readFileSync(join(root, 'src/careers-index.json'), 'utf8'),
  ) as CareerIndexEntry[];
  const cargado = loadRumboData(carrerasCsv, perfilesCsv, index);
  if (!cargado.ok) throw new Error(`No se pudieron cargar los datos: ${cargado.error}`);
  return { carreras: cargado.data.carreras, perfiles: cargado.data.perfiles };
}
