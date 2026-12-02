import carrerasCsv from '../../data/manantial-carreras.csv?raw';
import perfilesCsv from '../../data/manantial-perfiles.csv?raw';
import careersIndexRaw from '../../careers-index.json?raw';
import { loadRumboData } from './loadData.ts';
import type { CareerIndexEntry, DataResult } from './loadData.ts';

function load(): DataResult {
  try {
    const index = JSON.parse(careersIndexRaw) as CareerIndexEntry[];
    if (!Array.isArray(index)) {
      throw new Error('careers-index.json debe ser una lista de carreras.');
    }
    return loadRumboData(carrerasCsv, perfilesCsv, index);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? `No se pudo leer careers-index.json: ${error.message}`
          : 'No se pudo leer careers-index.json.',
    };
  }
}

export const dataResult: DataResult = load();
