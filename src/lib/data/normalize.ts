const STOPWORDS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'y',
  'o',
  'u',
  'con',
  'para',
  'por',
  'en',
  'un',
  'una',
  'unos',
  'unas',
  'al',
  'que',
  'como',
  'mas',
  'muy',
  'cosas',
  'varias',
  'varios',
  'algo',
  'sobre',
  'sus',
  'mi',
  'mis',
  'tu',
  'tus',
]);

export function stripBom(value: string): string {
  return value.replace(/^\uFEFF/, '');
}

export function normalizeText(value: string): string {
  return stripBom(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeHeader(value: string): string {
  return normalizeText(value).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9ñ]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

export function splitList(value: string): string[] {
  const clean = stripBom(value ?? '').trim();
  if (!clean) return [];
  const separator = clean.includes(';') ? /;/ : /,/;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of clean.split(separator)) {
    const item = part.trim();
    if (!item) continue;
    const key = normalizeText(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function parseNumber(value: string): number {
  const clean = stripBom(String(value ?? ''))
    .replace(/s\/\.?/gi, '')
    .replace(/\s/g, '')
    .replace(/,/g, '');
  if (!clean) return 0;
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseEdad(value: string): number {
  return Math.round(parseNumber(value));
}

export function includesNormalized(haystack: string, needle: string): boolean {
  const a = normalizeText(haystack);
  const b = normalizeText(needle);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

export function uniqueNormalized(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = normalizeText(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}
