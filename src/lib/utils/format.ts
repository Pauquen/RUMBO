export function formatSoles(value: number): string {
  const rounded = Math.round(value);
  return `S/ ${new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 }).format(rounded)}`;
}

export function formatNumber(value: number, digits = 1): string {
  return value.toFixed(digits);
}

export function formatScore(value: number): string {
  return value.toFixed(1);
}

export function formatDuration(value: number): string {
  return `${value} ${value === 1 ? 'año' : 'años'}`;
}

export function formatPensionRange(min: number, max: number): string {
  return `${formatSoles(min)} – ${formatSoles(max)}`;
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function shortText(value: string, max = 90): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}
