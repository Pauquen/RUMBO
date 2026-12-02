import { normalizeHeader, stripBom } from './normalize.ts';

export interface CsvHeader {
  key: string;
  label: string;
}

export interface CsvTable {
  headers: CsvHeader[];
  rows: Record<string, string>[];
}

function countOutsideQuotes(line: string, char: string): number {
  let count = 0;
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const current = line[index];
    if (current === '"') {
      inQuotes = !inQuotes;
    } else if (current === char && !inQuotes) {
      count += 1;
    }
  }
  return count;
}

function detectDelimiter(text: string): ',' | ';' {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  return countOutsideQuotes(firstLine, ';') > countOutsideQuotes(firstLine, ',') ? ';' : ',';
}

/** Parser CSV mínimo y tolerante (comillas, saltos CRLF y BOM). */
export function parseCsv(text: string, delimiter?: ',' | ';'): string[][] {
  const sep = delimiter ?? detectDelimiter(stripBom(text));
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const source = stripBom(text);

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === sep) {
      row.push(field.trim());
      field = '';
    } else if (char === '\n') {
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
    } else if (char !== '\r') {
      field += char;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

export function parseCsvTable(text: string): CsvTable {
  const matrix = parseCsv(text);
  if (matrix.length === 0) {
    throw new Error('El CSV está vacío.');
  }

  const [headerRow, ...dataRows] = matrix;
  const usedKeys = new Map<string, number>();
  const headers: CsvHeader[] = headerRow.map((label) => {
    let key = normalizeHeader(label);
    if (!key) key = 'columna';
    const count = usedKeys.get(key) ?? 0;
    usedKeys.set(key, count + 1);
    return { key: count === 0 ? key : `${key}_${count + 1}`, label: label.trim() };
  });

  const rows = dataRows.map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header.key] = (cells[index] ?? '').trim();
    });
    return record;
  });

  return { headers, rows };
}
