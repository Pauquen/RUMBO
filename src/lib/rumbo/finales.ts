import type { Carrera, Desglose, Perfil } from '../types.ts';
import { calcularDesglose } from '../engine/score.ts';
import { esViable } from '../engine/senales.ts';
import type { CartaEnMano, PartidaRumbo } from './types.ts';

/**
 * Un camino final con el porqué de su elección. El motor guarda solo los ids
 * (`PartidaRumbo.finales`); el reporte vuelve a calcular el detalle con la
 * misma función para poder explicarlo sin ampliar el esquema persistido.
 */
export interface FinalElegido {
  carreraId: string;
  compatibilidad: number;
  desglose: Desglose;
  motivo: string;
  fichas: number;
}

interface Candidata {
  carta: CartaEnMano;
  carrera: Carrera;
  desglose: Desglose;
  fichas: number;
}

function candidatasDe(partida: PartidaRumbo, carreras: Carrera[]): Candidata[] {
  const porId = new Map(carreras.map((carrera) => [carrera.id, carrera]));
  const ultimo = partida.resultados.at(-1);
  const fichas = new Map(ultimo?.porCarta.map((item) => [item.carreraId, item.fichas]) ?? []);
  return partida.mano.flatMap((carta) => {
    const carrera = porId.get(carta.carreraId);
    if (!carrera) return [];
    return [
      {
        carta,
        carrera,
        desglose: calcularDesglose(carrera, partida.perfil),
        fichas: fichas.get(carta.carreraId) ?? 0,
      },
    ];
  });
}

/**
 * La compatibilidad manda; el resto solo desempata. Las cartas conservadas
 * como lastre se evitan salvo que la mano no alcance para tres caminos.
 */
function valor(
  candidata: Candidata,
  elegidos: Candidata[],
  primerPaso: boolean,
  perfil: Perfil,
): number {
  const areas = new Set(elegidos.map((item) => item.carrera.area));
  const tipos = new Set(elegidos.map((item) => item.carrera.tipo));
  const nuevaArea = !primerPaso && !areas.has(candidata.carrera.area) ? 0.9 : 0;
  const nuevoTipo = !primerPaso && !tipos.has(candidata.carrera.tipo) ? 0.35 : 0;
  const bonoFichas = Math.min(1, candidata.fichas / 60);
  const castigoLastre = candidata.carta.estado === 'lastre' ? 6 : 0;
  // Una carta que contradice la preferencia o no entra en el presupuesto
  // cede ante cualquier alternativa que sí encaje, aunque sume fichas.
  const castigoAjuste =
    candidata.desglose.detalle.preferenciaTipo === 'contradice' ||
    !esViable(candidata.carrera, perfil, candidata.desglose)
      ? 3
      : 0;
  return (
    candidata.desglose.total +
    nuevaArea +
    nuevoTipo +
    bonoFichas -
    castigoLastre -
    castigoAjuste
  );
}

function motivoDe(candidata: Candidata, elegidos: Candidata[]): string {
  const areas = new Set(elegidos.map((item) => item.carrera.area));
  const tipos = new Set(elegidos.map((item) => item.carrera.tipo));
  let motivo: string;
  if (elegidos.length === 0) {
    motivo = 'Mejor compatibilidad con tu perfil';
  } else if (!areas.has(candidata.carrera.area)) {
    motivo = 'Suma un área distinta para comparar';
  } else if (!tipos.has(candidata.carrera.tipo)) {
    motivo = 'Suma otro tipo de formación';
  } else {
    motivo = 'Complementa tus otros caminos';
  }
  if (candidata.carta.estado === 'lastre') {
    motivo += ' · la conservaste como lastre';
  }
  if (candidata.desglose.detalle.preferenciaTipo === 'contradice') {
    motivo += ' · revisar con calma: choca con tu preferencia';
  }
  return motivo;
}

/**
 * Elige los 3 caminos finales de la mano por compatibilidad con el perfil.
 * Mientras haya opciones, da prioridad a las cartas activas y a cubrir áreas
 * o tipos distintos; así los tres caminos no son tres variantes de lo mismo.
 */
export function elegirFinalesPartida(
  partida: PartidaRumbo,
  carreras: Carrera[],
): FinalElegido[] {
  const candidatas = candidatasDe(partida, carreras);
  const elegidas: Candidata[] = [];
  const objetivo = Math.min(3, candidatas.length);

  while (elegidas.length < objetivo) {
    const restantes = candidatas.filter(
      (item) => !elegidas.some((elegida) => elegida.carrera.id === item.carrera.id),
    );
    restantes.sort((a, b) => {
      const diferencia =
        valor(b, elegidas, elegidas.length === 0, partida.perfil) -
        valor(a, elegidas, elegidas.length === 0, partida.perfil);
      if (Math.abs(diferencia) > 1e-9) return diferencia;
      return a.carrera.id.localeCompare(b.carrera.id);
    });
    const siguiente = restantes[0];
    if (!siguiente) break;
    elegidas.push(siguiente);
  }

  return elegidas.map((elegida, indice) => ({
    carreraId: elegida.carrera.id,
    compatibilidad: elegida.desglose.total,
    desglose: elegida.desglose,
    motivo: motivoDe(elegida, elegidas.slice(0, indice)),
    fichas: elegida.fichas,
  }));
}
