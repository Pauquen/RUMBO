import type { CarreraTipo } from '../types.ts';
import type { ComboDetectado, EstadoCarta, Ronda, SenalContexto } from './types.ts';

export interface CartaEvaluada {
  carreraId: string;
  area: string;
  tipo: CarreraTipo;
  pInt: number;
  pPres: number;
  ctx: number;
  estado: EstadoCarta;
}

export interface ContextoCombos {
  ronda: Ronda;
  cartas: CartaEvaluada[];
  senalesConfirmadas: readonly SenalContexto[];
}

export interface ComboCatalogo {
  id: string;
  nombre: string;
  ronda: Ronda;
  icono: string;
  condicion: string;
  efecto: string;
}

/** Catálogo público de combos: lo usa la portada y el reporte final. */
export const CATALOGO_COMBOS: readonly ComboCatalogo[] = [
  {
    id: 'misma-pasion',
    nombre: 'Misma pasión',
    ronda: 1,
    icono: '✦',
    condicion: 'Dos o más cartas activas del mismo área con afinidad vocacional alta.',
    efecto: '+25 % de fichas',
  },
  {
    id: 'puente',
    nombre: 'Puente',
    ronda: 1,
    icono: '⇄',
    condicion: 'Una carta técnica y una universitaria activas, ambas con afinidad vocacional alta.',
    efecto: '+15 % de fichas',
  },
  {
    id: 'trio-vocacional',
    nombre: 'Trío vocacional',
    ronda: 1,
    icono: '✸',
    condicion: 'Tres cartas activas con afinidad vocacional alta en la misma ronda.',
    efecto: '+50 % de fichas',
  },
  {
    id: 'doble-cumplimiento',
    nombre: 'Doble cumplimiento',
    ronda: 2,
    icono: '◎',
    condicion: 'Una carta activa cumple afinidad vocacional y un presupuesto holgado.',
    efecto: '+5 fichas planas',
  },
  {
    id: 'mano-viable',
    nombre: 'Mano viable',
    ronda: 2,
    icono: '✓',
    condicion: 'Toda la mano activa entra en el presupuesto del perfil.',
    efecto: '+30 % de fichas',
  },
  {
    id: 'triple-cumplimiento',
    nombre: 'Triple cumplimiento',
    ronda: 3,
    icono: '◈',
    condicion: 'Una carta activa cumple vocación, presupuesto y contexto confirmado.',
    efecto: '+8 fichas planas',
  },
  {
    id: 'decision-propia',
    nombre: 'Decisión propia',
    ronda: 3,
    icono: '✋',
    condicion: 'Confirmaste la señal «decisión propia» antes de cerrar la partida.',
    efecto: '+20 % de fichas',
  },
  {
    id: 'mano-equilibrada',
    nombre: 'Mano equilibrada',
    ronda: 3,
    icono: '⚖',
    condicion: 'La mano activa cubre dos áreas distintas o mezcla formación técnica y universitaria.',
    efecto: '+20 % de fichas',
  },
];

const UMBRAL_VOCACION = 2.5;
const UMBRAL_PRESUPUESTO_ALTO = 2.5;
const UMBRAL_PRESUPUESTO = 2;
const UMBRAL_CONTEXTO = 0.7;

function universitaria(carta: CartaEvaluada): boolean {
  return carta.tipo === 'Carrera universitaria';
}

function tecnica(carta: CartaEvaluada): boolean {
  return carta.tipo === 'Programa técnico';
}

/**
 * Detecta combos solo sobre cartas activas: banca y lastre no activan combos.
 * Todas las reglas son puras y deterministas; la IA no intervene en la detección.
 */
export function detectarCombos(contexto: ContextoCombos): ComboDetectado[] {
  const activas = contexto.cartas.filter((carta) => carta.estado === 'activa');
  if (activas.length === 0) return [];
  const ids = activas.map((carta) => carta.carreraId);

  if (contexto.ronda === 1) {
    const combos: ComboDetectado[] = [];
    const porArea = new Map<string, CartaEvaluada[]>();
    for (const carta of activas.filter((item) => item.pInt >= UMBRAL_VOCACION)) {
      const grupo = porArea.get(carta.area) ?? [];
      grupo.push(carta);
      porArea.set(carta.area, grupo);
    }
    const areasQueCalifican = [...porArea.entries()]
      .filter(([, grupo]) => grupo.length >= 2)
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    if (areasQueCalifican.length > 0) {
      combos.push({
        id: 'misma-pasion',
        nombre: 'Misma pasión',
        multiplicador: 0.25,
        cartas: areasQueCalifican[0][1].map((carta) => carta.carreraId),
      });
    }

    const tecnicaAfina = activas.find((carta) => tecnica(carta) && carta.pInt >= UMBRAL_VOCACION);
    const universitariaAfina = activas.find(
      (carta) => universitaria(carta) && carta.pInt >= UMBRAL_VOCACION,
    );
    if (tecnicaAfina && universitariaAfina) {
      combos.push({
        id: 'puente',
        nombre: 'Puente',
        multiplicador: 0.15,
        cartas: [tecnicaAfina.carreraId, universitariaAfina.carreraId],
      });
    }

    const trio = activas.filter((carta) => carta.pInt >= UMBRAL_VOCACION);
    if (trio.length >= 3) {
      combos.push({
        id: 'trio-vocacional',
        nombre: 'Trío vocacional',
        multiplicador: 0.5,
        cartas: trio.map((carta) => carta.carreraId),
      });
    }
    return combos;
  }

  if (contexto.ronda === 2) {
    const combos: ComboDetectado[] = [];
    for (const carta of activas) {
      if (carta.pInt >= UMBRAL_VOCACION && carta.pPres >= UMBRAL_PRESUPUESTO_ALTO) {
        combos.push({
          id: `doble-cumplimiento-${carta.carreraId}`,
          nombre: 'Doble cumplimiento',
          bonoPlano: 5,
          cartas: [carta.carreraId],
        });
      }
    }
    if (activas.every((carta) => carta.pPres >= UMBRAL_PRESUPUESTO)) {
      combos.push({
        id: 'mano-viable',
        nombre: 'Mano viable',
        multiplicador: 0.3,
        cartas: ids,
      });
    }
    return combos;
  }

  const combos: ComboDetectado[] = [];
  for (const carta of activas) {
    if (
      carta.pInt >= UMBRAL_VOCACION &&
      carta.pPres >= UMBRAL_PRESUPUESTO &&
      carta.ctx >= UMBRAL_CONTEXTO
    ) {
      combos.push({
        id: `triple-cumplimiento-${carta.carreraId}`,
        nombre: 'Triple cumplimiento',
        bonoPlano: 8,
        cartas: [carta.carreraId],
      });
    }
  }
  if (contexto.senalesConfirmadas.includes('decision_propia')) {
    combos.push({
      id: 'decision-propia',
      nombre: 'Decisión propia',
      multiplicador: 0.2,
      cartas: ids,
    });
  }
  const areas = new Set(activas.map((carta) => carta.area));
  if (
    areas.size >= 2 ||
    (activas.some(tecnica) && activas.some(universitaria))
  ) {
    combos.push({
      id: 'mano-equilibrada',
      nombre: 'Mano equilibrada',
      multiplicador: 0.2,
      cartas: ids,
    });
  }
  return combos;
}
