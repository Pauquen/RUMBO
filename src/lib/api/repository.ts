import type { Partida } from '../types.ts';

const STORAGE_KEY = 'rumbo.partida.v2';
const LEGACY_KEY = 'manantial.partida.v1';

export const AVISO_VERSION =
  'Actualizamos Rumbo. La partida anterior de Manantial no se puede continuar, así que empezamos una nueva.';

export interface GameRepository {
  save(partida: Partida): void;
  load(): Partida | null;
  clear(): void;
  /** Aviso generado al descartar una partida de una versión anterior. */
  ultimoAviso(): string | null;
}

function isPartida(value: unknown): value is Partida {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Partida>;
  return (
    candidate.schemaVersion === 2 &&
    typeof candidate.id === 'string' &&
    typeof candidate.seed === 'number' &&
    typeof candidate.fase === 'string' &&
    Array.isArray(candidate.mano) &&
    Array.isArray(candidate.mazo) &&
    Array.isArray(candidate.descarte) &&
    Boolean(candidate.elecciones) &&
    Boolean(candidate.comodines) &&
    Array.isArray(candidate.mensajesIa) &&
    Boolean(candidate.perfil)
  );
}

export class LocalStorageGameRepository implements GameRepository {
  private aviso: string | null = null;

  save(partida: Partida): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(partida));
    } catch {
      // Si el almacenamiento está lleno o bloqueado, la partida sigue en memoria.
    }
  }

  load(): Partida | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      if (localStorage.getItem(LEGACY_KEY)) {
        localStorage.removeItem(LEGACY_KEY);
        this.aviso = AVISO_VERSION;
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!isPartida(parsed)) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  clear(): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(STORAGE_KEY);
  }

  ultimoAviso(): string | null {
    return this.aviso;
  }
}

export class MemoryGameRepository implements GameRepository {
  private partida: Partida | null = null;
  private aviso: string | null = null;

  save(partida: Partida): void {
    this.partida = partida;
  }

  load(): Partida | null {
    return this.partida;
  }

  clear(): void {
    this.partida = null;
  }

  ultimoAviso(): string | null {
    return this.aviso;
  }
}
