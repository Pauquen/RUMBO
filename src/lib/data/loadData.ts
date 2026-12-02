import type { AreaVisual, Carrera, CarreraTipo, Nota, Perfil } from '../types.ts';
import { parseCsvTable } from './parseCsv.ts';
import type { CsvTable } from './parseCsv.ts';
import {
  normalizeHeader,
  normalizeText,
  parseEdad,
  parseNumber,
  splitList,
  uniqueNormalized,
} from './normalize.ts';

export interface CareerIndexEntry {
  id: string;
  nombre: string;
  tipo: string;
  area_visual: string;
  color: string;
  asset: string;
}

export interface RumboData {
  carreras: Carrera[];
  perfiles: Perfil[];
  warnings: string[];
}

export type DataResult =
  | { ok: true; data: RumboData }
  | { ok: false; error: string };

const REQUIRED_CARRERA_COLUMNS = [
  'id',
  'nombre',
  'tipo',
  'area',
  'duracion_anios',
  'pension_min',
  'pension_max',
  'requisitos',
  'cursos_relacionados',
  'intereses_afines',
  'salidas_laborales',
] as const;

const CARRERA_ALIASES: Record<(typeof REQUIRED_CARRERA_COLUMNS)[number], string[]> = {
  id: ['id', 'codigo'],
  nombre: ['nombre', 'carrera', 'programa'],
  tipo: ['tipo'],
  area: ['area', 'area_academica', 'familia'],
  duracion_anios: ['duracion_anios', 'duracion', 'anios', 'anos'],
  pension_min: ['pension_mensual_min_soles_ref', 'pension_min', 'pension_minima', 'costo_min'],
  pension_max: ['pension_mensual_max_soles_ref', 'pension_max', 'pension_maxima', 'costo_max'],
  requisitos: ['requisitos'],
  cursos_relacionados: ['cursos_relacionados', 'cursos'],
  intereses_afines: ['intereses_afines', 'intereses'],
  salidas_laborales: ['salidas_laborales', 'salidas'],
};

const NOTE_KEY_BY_HEADER: Record<string, string> = {
  matematica: 'matematica',
  comunicacion: 'comunicacion',
  ciencia_y_tecnologia: 'ciencia_tecnologia',
  ciencias_sociales: 'ciencias_sociales',
  ingles: 'ingles',
  arte_y_cultura: 'arte_cultura',
  educacion_para_el_trabajo: 'educacion_trabajo',
  educacion_fisica: 'educacion_fisica',
};

const AREA_COLORS: Record<AreaVisual, string> = {
  tecnologia: '#1FA8C9',
  ingenieria: '#E8A33D',
  salud: '#E2625B',
  negocios: '#4E9F6B',
  sociales: '#8C6BD1',
  diseno: '#E26FA3',
  servicios: '#D9803F',
};

const VALID_AREAS: AreaVisual[] = [
  'tecnologia',
  'ingenieria',
  'salud',
  'negocios',
  'sociales',
  'diseno',
  'servicios',
];

function keyForName(value: string): string {
  return normalizeText(value)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findColumn(table: CsvTable, aliases: string[]): string | null {
  const keys = table.headers.map((header) => header.key);
  for (const alias of aliases) {
    const normalized = normalizeHeader(alias);
    const found = keys.find((key) => key === normalized);
    if (found) return found;
  }
  return null;
}

function requireColumn(table: CsvTable, aliases: string[], label: string): string {
  const found = findColumn(table, aliases);
  if (found) return found;
  const headers = table.headers.map((header) => header.label).join(', ');
  throw new Error(
    `Falta la columna "${label}" en el CSV. Columnas encontradas: ${headers || '(ninguna)'}.`,
  );
}

function parseTipo(value: string): CarreraTipo {
  const normalized = normalizeText(value);
  if (normalized.includes('tecnic')) return 'Programa técnico';
  if (normalized.includes('universitar')) return 'Carrera universitaria';
  throw new Error(
    `Tipo de carrera no reconocido: "${value}". Usa "Carrera universitaria" o "Programa técnico".`,
  );
}

function deriveAreaVisual(value: string): AreaVisual {
  const normalized = normalizeText(value);
  if (normalized.includes('tecno')) return 'tecnologia';
  if (normalized.includes('ingenier') || normalized.includes('industria')) return 'ingenieria';
  if (normalized.includes('salud')) return 'salud';
  if (normalized.includes('negocio') || normalized.includes('admin')) return 'negocios';
  if (normalized.includes('social') || normalized.includes('comunic')) return 'sociales';
  if (normalized.includes('arte') || normalized.includes('diseno') || normalized.includes('diseño'))
    return 'diseno';
  return 'servicios';
}

function parseAreaVisual(value: string | undefined, fallback: string): AreaVisual {
  if (!value) return deriveAreaVisual(fallback);
  const normalized = normalizeText(value);
  return (VALID_AREAS as string[]).includes(normalized)
    ? (normalized as AreaVisual)
    : deriveAreaVisual(fallback);
}

function parseNota(value: string): Nota | null {
  const normalized = value.trim().toUpperCase();
  return normalized === 'AD' || normalized === 'A' || normalized === 'B' || normalized === 'C'
    ? (normalized as Nota)
    : null;
}

function parseCareers(table: CsvTable, index: CareerIndexEntry[], warnings: string[]): Carrera[] {
  const columns = {} as Record<(typeof REQUIRED_CARRERA_COLUMNS)[number], string>;
  for (const column of REQUIRED_CARRERA_COLUMNS) {
    columns[column] = requireColumn(table, CARRERA_ALIASES[column], column);
  }

  const indexByName = new Map<string, CareerIndexEntry>();
  const indexById = new Map<string, CareerIndexEntry>();
  for (const entry of index) {
    indexByName.set(keyForName(entry.nombre), entry);
    indexById.set(entry.id, entry);
  }

  const seenIds = new Set<string>();
  const careers: Carrera[] = table.rows.map((row) => {
    const id = row[columns.id]?.trim();
    const nombre = row[columns.nombre]?.trim();
    if (!id) throw new Error('Hay una fila de carrera sin id.');
    if (!nombre) throw new Error(`La carrera ${id} no tiene nombre.`);
    if (seenIds.has(id)) throw new Error(`El id de carrera "${id}" está duplicado.`);
    seenIds.add(id);

    const indexed = indexByName.get(keyForName(nombre)) ?? indexById.get(id);
    if (!indexed) {
      warnings.push(`La carrera "${nombre}" (${id}) no aparece en careers-index.json.`);
    }

    const area = row[columns.area]?.trim() || 'Sin área';
    const areaVisual = parseAreaVisual(indexed?.area_visual, area);
    const color = indexed?.color || AREA_COLORS[areaVisual];

    return {
      id,
      nombre,
      tipo: parseTipo(row[columns.tipo] ?? ''),
      area,
      duracion_anios: parseNumber(row[columns.duracion_anios] ?? '0'),
      pension_min: parseNumber(row[columns.pension_min] ?? '0'),
      pension_max: parseNumber(row[columns.pension_max] ?? '0'),
      requisitos: splitList(row[columns.requisitos] ?? ''),
      cursos_relacionados: splitList(row[columns.cursos_relacionados] ?? ''),
      intereses_afines: splitList(row[columns.intereses_afines] ?? ''),
      salidas_laborales: splitList(row[columns.salidas_laborales] ?? ''),
      area_visual: areaVisual,
      asset: indexed?.asset ?? `assets/cards/${id}.svg`,
      color,
    };
  });

  const csvNames = new Set(careers.map((career) => keyForName(career.nombre)));
  for (const entry of index) {
    if (!csvNames.has(keyForName(entry.nombre))) {
      warnings.push(`"${entry.nombre}" está en careers-index.json pero no en el CSV.`);
    }
  }

  return careers;
}

function noteSubjectFromHeader(headerKey: string): string | null {
  if (!headerKey.startsWith('nota_')) return null;
  const raw = headerKey.slice('nota_'.length);
  return raw;
}

function noteKeyFromHeader(headerKey: string): string {
  const raw = headerKey.replace(/^nota_/, '');
  return NOTE_KEY_BY_HEADER[raw] ?? raw;
}

function parseProfiles(table: CsvTable, warnings: string[]): Perfil[] {
  const idCol = requireColumn(table, ['id', 'perfil_id'], 'id');
  const edadCol = requireColumn(table, ['edad'], 'edad');
  const presupuestoCol = requireColumn(
    table,
    ['presupuesto_mensual_soles', 'presupuesto', 'presupuesto_mensual'],
    'presupuesto_mensual_soles',
  );
  const preferenciaCol = requireColumn(table, ['preferencia'], 'preferencia');
  const preocupacionCol = requireColumn(table, ['preocupacion', 'preocupación'], 'preocupacion');
  const nombreCol = findColumn(table, ['nombre']);
  const gradoCol = findColumn(table, ['grado']);
  const ciudadCol = findColumn(table, ['ciudad']);
  const interesesCol = findColumn(table, ['intereses']);
  const fortalezasCol = findColumn(table, ['fortalezas']);

  const noteColumns = table.headers
    .map((header) => ({ header, subject: noteSubjectFromHeader(header.key) }))
    .filter((entry): entry is { header: { key: string; label: string }; subject: string } =>
      Boolean(entry.subject),
    );

  const profiles: Perfil[] = table.rows.map((row) => {
    const id = row[idCol]?.trim();
    if (!id) throw new Error('Hay un perfil sin id.');

    const notas: Record<string, Nota> = {};
    for (const { header, subject } of noteColumns) {
      const label = header.label.replace(/^nota_/i, '').trim() || subject;
      const nota = parseNota(row[header.key] ?? '');
      if (nota) {
        notas[noteKeyFromHeader(header.key)] = nota;
      } else {
        notas[noteKeyFromHeader(header.key)] = 'B';
        warnings.push(`Nota inválida en ${id} para "${label}"; se usó B.`);
      }
    }

    return {
      id,
      nombre: (nombreCol ? row[nombreCol] : '')?.trim() || `Perfil ${id}`,
      edad: parseEdad(row[edadCol] ?? '16'),
      grado: (gradoCol ? row[gradoCol] : '')?.trim() || '',
      ciudad: (ciudadCol ? row[ciudadCol] : '')?.trim() || '',
      notas,
      intereses: uniqueNormalized((interesesCol ? splitList(row[interesesCol] ?? '') : [])),
      fortalezas: uniqueNormalized((fortalezasCol ? splitList(row[fortalezasCol] ?? '') : [])),
      preferencia: row[preferenciaCol]?.trim() || 'todavía no sabe',
      presupuesto: parseNumber(row[presupuestoCol] ?? '0'),
      preocupacion: row[preocupacionCol]?.trim() || 'No especificada',
    };
  });

  return profiles;
}

export function loadRumboData(
  carrerasCsv: string,
  perfilesCsv: string,
  index: CareerIndexEntry[],
): DataResult {
  try {
    const warnings: string[] = [];
    const carrerasTable = parseCsvTable(carrerasCsv);
    const perfilesTable = parseCsvTable(perfilesCsv);
    const carreras = parseCareers(carrerasTable, index, warnings);
    const perfiles = parseProfiles(perfilesTable, warnings);

    if (carreras.length === 0) throw new Error('El catálogo no contiene carreras.');
    if (perfiles.length === 0) throw new Error('No hay perfiles en el CSV.');

    return { ok: true, data: { carreras, perfiles, warnings } };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'No se pudieron cargar los datos.',
    };
  }
}
