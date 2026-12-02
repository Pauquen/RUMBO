import type {
  Carrera,
  Eje,
  EventoPartida,
  Fase,
  MensajeCompanion,
  MicroRespuesta,
  Partida,
  Perfil,
} from '../types.ts';
import { mulberry32, nuevaSeed } from './seed.ts';
import { calcularDesglose } from './score.ts';
import { ETIQUETA_EJE, esViable } from './senales.ts';

export const MAX_MANO = 5;
export const MIN_CARTAS = 3;
export const COMODINES_CATALOGO_INICIAL = 2;
export const COMODINES_IA_INICIAL = 3;

const FASES_RUTA: Fase[] = ['VOCACION', 'VIABILIDAD', 'CONTEXTO'];
const EJES: Eje[] = ['vocacion', 'viabilidad', 'contexto'];

const FASE_DE_EJE: Record<Eje, Fase> = {
  vocacion: 'VOCACION',
  viabilidad: 'VIABILIDAD',
  contexto: 'CONTEXTO',
};

export function getCarrera(carreras: Carrera[], id: string): Carrera {
  const carrera = carreras.find((item) => item.id === id);
  if (!carrera) throw new Error(`No existe la carrera ${id} en el catálogo.`);
  return carrera;
}

function evento(tipo: EventoPartida['tipo'], detalle: string): EventoPartida {
  return { tipo, detalle, ts: Date.now() };
}

function touch(partida: Partida, event: EventoPartida): Partida {
  return {
    ...partida,
    actualizadaEn: Date.now(),
    historial: [...partida.historial, event],
  };
}

function asignadoA(partida: Partida, carreraId: string): Eje | null {
  return EJES.find((eje) => partida.elecciones[eje] === carreraId) ?? null;
}

/** Recalcula `elegidas` solo cuando los 3 ejes tienen cartas distintas. */
export function recalcularElegidas(partida: Partida): string[] {
  const { vocacion, viabilidad, contexto } = partida.elecciones;
  if (!vocacion || !viabilidad || !contexto) return [];
  if (new Set([vocacion, viabilidad, contexto]).size !== 3) return [];
  return [vocacion, viabilidad, contexto];
}

export interface MazoSwipe {
  /** Orden de todo el catálogo: primero lo que mejor encaja, al final los retos. */
  ids: string[];
  /** Cartas fuera de presupuesto o que contradicen la preferencia del perfil. */
  retos: string[];
}

/**
 * Lectura previa del perfil antes del swipe. No puntúa ni muestra cifras:
 * solo ordena la baraja para que el jugador empiece por lo que mejor encaja.
 *
 * 1. Afines: primero lo que el perfil prefiere y mejor encaja (gancho).
 * 2. Afines: sigue lo que encaja aunque no sea su preferencia directa.
 * 3. Una sorpresa: de vez en cuando una carta que no encaja, para ampliar
 *    la mirada sin presionar.
 * 4. Retos: fuera de presupuesto o contra la preferencia, al final y
 *    marcados para que el jugador pueda descartarlos con calma.
 */
export function ordenarMazoSwipe(
  carreras: Carrera[],
  perfil: Perfil,
  random: () => number = Math.random,
): MazoSwipe {
  const evaluadas = carreras.map((carrera) => ({
    carrera,
    desglose: calcularDesglose(carrera, perfil),
  }));
  type Evaluada = (typeof evaluadas)[number];

  const esReto = (item: Evaluada): boolean =>
    !esViable(item.carrera, perfil, item.desglose) ||
    item.desglose.detalle.preferenciaTipo === 'contradice';

  const ordenar = (a: Evaluada, b: Evaluada): number => {
    const prefiereA = a.desglose.detalle.preferenciaTipo === 'directa' ? 1 : 0;
    const prefiereB = b.desglose.detalle.preferenciaTipo === 'directa' ? 1 : 0;
    if (prefiereB !== prefiereA) return prefiereB - prefiereA;
    if (b.desglose.total !== a.desglose.total) return b.desglose.total - a.desglose.total;
    return a.carrera.id.localeCompare(b.carrera.id);
  };

  const afines = evaluadas.filter((item) => !esReto(item)).sort(ordenar);
  const retos = evaluadas.filter(esReto).sort(ordenar);

  // La sorpresa sale del orden con semilla, así el reparto sigue siendo
  // reproducible en la API y nunca se repite una carta del catálogo.
  const sorpresa = retos.length > 1 ? retos.splice(Math.floor(random() * retos.length), 1) : [];
  // Las primeras cinco caben en la mano: así el jugador puede conservar solo
  // cartas que encajan y la sorpresa aparece después de ese gancho.
  const corte = Math.min(5, afines.length);

  return {
    ids: [
      ...afines.slice(0, corte).map((item) => item.carrera.id),
      ...sorpresa.map((item) => item.carrera.id),
      ...afines.slice(corte).map((item) => item.carrera.id),
      ...retos.map((item) => item.carrera.id),
    ],
    retos: [...sorpresa, ...retos].map((item) => item.carrera.id),
  };
}

export function crearPartida(
  perfil: Perfil,
  carreras: Carrera[],
  seedInput?: string | number,
): Partida {
  if (carreras.length === 0) throw new Error('No hay carreras para crear la partida.');
  const seed = nuevaSeed(seedInput ?? `${perfil.id}-${Date.now()}`);
  const random = mulberry32(seed);
  const { ids: mazo, retos } = ordenarMazoSwipe(carreras, perfil, random);
  const now = Date.now();

  return {
    id: `${perfil.id}-${seed.toString(36)}`,
    schemaVersion: 2,
    perfil,
    seed,
    fase: 'SWIPE',
    mazo,
    mano: [],
    descarte: [],
    elecciones: { vocacion: null, viabilidad: null, contexto: null },
    microRespuestas: {},
    comodines: { catalogo: COMODINES_CATALOGO_INICIAL, ia: COMODINES_IA_INICIAL },
    mensajesIa: [],
    avisoSeguridad: null,
    elegidas: [],
    retos,
    creadaEn: now,
    actualizadaEn: now,
    historial: [{ tipo: 'INICIO', detalle: `Partida Rumbo creada con semilla ${seed}.`, ts: now }],
  };
}

export function cartaActual(partida: Partida): string | null {
  return partida.mazo[0] ?? null;
}

export function cartasEnMano(partida: Partida, carreras: Carrera[]): Carrera[] {
  return partida.mano.map((id) => getCarrera(carreras, id));
}

/**
 * Garantiza que la mano tenga al menos una salida viable. Si no la hay,
 * reemplaza la última carta por la primera opción viable del catálogo.
 */
export function asegurarViabilidad(partida: Partida, carreras: Carrera[]): Partida {
  const hayViable = partida.mano.some((id) =>
    esViable(getCarrera(carreras, id), partida.perfil),
  );
  if (hayViable) return partida;

  const enMano = new Set(partida.mano);
  const candidata = carreras.find(
    (carrera) => !enMano.has(carrera.id) && esViable(carrera, partida.perfil),
  );

  if (!candidata) {
    return {
      ...partida,
      avisoSeguridad:
        'Con los datos actuales no encontramos una opción que entre en tu presupuesto. Puedes seguir y revisarlo con calma en el reporte.',
    };
  }

  const saliente = partida.mano[partida.mano.length - 1];
  const mano = partida.mano.map((id, index) =>
    index === partida.mano.length - 1 ? candidata.id : id,
  );
  const descarte = [
    ...partida.descarte.filter((id) => id !== candidata.id),
    saliente,
  ];
  const mazo = partida.mazo.filter((id) => id !== candidata.id);

  return {
    ...partida,
    mano,
    descarte,
    mazo,
    retos: (partida.retos ?? []).filter((id) => id !== saliente),
    actualizadaEn: Date.now(),
    avisoSeguridad:
      'Añadimos una opción que entra en tu presupuesto para que tengas al menos una salida viable.',
  };
}

function iniciarRuta(partida: Partida, carreras: Carrera[]): Partida {
  const conAviso = asegurarViabilidad({ ...partida, fase: 'VOCACION' }, carreras);
  return touch(conAviso, evento('TERMINAR_SWIPE', 'Comenzó a armar la ruta de 3 ejes.'));
}

export function swipe(
  partida: Partida,
  carreras: Carrera[],
  carreraId: string,
  accion: 'conservar' | 'descartar',
): Partida {
  if (partida.fase !== 'SWIPE') throw new Error('La selección inicial ya terminó.');
  const actual = cartaActual(partida);
  if (!actual) throw new Error('No quedan cartas en el mazo.');
  if (actual !== carreraId) throw new Error('La carta indicada no es la carta actual.');
  if (accion === 'conservar' && partida.mano.length >= MAX_MANO) {
    throw new Error('Tu mano ya tiene 5 cartas.');
  }
  if (accion === 'descartar' && partida.mano.length + partida.mazo.length - 1 < MIN_CARTAS) {
    throw new Error('Necesitas al menos 3 cartas. Conserva esta para no quedarte sin opciones.');
  }

  const mazo = partida.mazo.slice(1);
  const mano = accion === 'conservar' ? [...partida.mano, carreraId] : partida.mano;
  const descarte = accion === 'descartar' ? [...partida.descarte, carreraId] : partida.descarte;
  const carrera = getCarrera(carreras, carreraId);

  let next: Partida = {
    ...partida,
    mazo,
    mano,
    descarte,
    actualizadaEn: Date.now(),
    historial: [
      ...partida.historial,
      evento(
        accion === 'conservar' ? 'SWIPE_CONSERVAR' : 'SWIPE_DESCARTAR',
        `${accion === 'conservar' ? 'Conservó' : 'Descartó'} ${carrera.nombre}.`,
      ),
    ],
  };

  if (mano.length >= MAX_MANO || mazo.length === 0) {
    if (next.mano.length < MIN_CARTAS) {
      throw new Error('Necesitas al menos 3 cartas para armar tu ruta.');
    }
    next = iniciarRuta(next, carreras);
  }

  return next;
}

export function terminarSwipe(partida: Partida, carreras: Carrera[]): Partida {
  if (partida.fase !== 'SWIPE') throw new Error('La selección inicial ya terminó.');
  if (partida.mano.length < MIN_CARTAS) {
    throw new Error('Necesitas al menos 3 cartas para armar tu ruta.');
  }
  return iniciarRuta(partida, carreras);
}

export function elegirParaEje(
  partida: Partida,
  carreras: Carrera[],
  eje: Eje,
  carreraId: string,
): Partida {
  if (!FASES_RUTA.includes(partida.fase)) {
    throw new Error('Ahora no estás armando tu ruta.');
  }
  if (!partida.mano.includes(carreraId)) {
    throw new Error('Esa carta no está en tu mano.');
  }
  const otro = asignadoA(partida, carreraId);
  if (otro && otro !== eje) {
    throw new Error(`Esa carta ya está en ${ETIQUETA_EJE[otro]}. Cambia ese eje primero.`);
  }

  const elecciones = { ...partida.elecciones, [eje]: carreraId };
  const next: Partida = { ...partida, elecciones };
  next.elegidas = recalcularElegidas(next);
  const carrera = getCarrera(carreras, carreraId);
  return touch(
    next,
    evento('EJE', `Asignó ${carrera.nombre} a ${ETIQUETA_EJE[eje]}.`),
  );
}

export function avanzarEje(partida: Partida): Partida {
  if (partida.fase === 'VOCACION') {
    if (!partida.elecciones.vocacion) {
      throw new Error('Elige una carta para Vocación antes de continuar.');
    }
    return touch({ ...partida, fase: 'VIABILIDAD' }, evento('EJE', 'Pasó a Viabilidad.'));
  }
  if (partida.fase === 'VIABILIDAD') {
    if (!partida.elecciones.viabilidad) {
      throw new Error('Elige una carta para Viabilidad antes de continuar.');
    }
    return touch({ ...partida, fase: 'CONTEXTO' }, evento('EJE', 'Pasó a Contexto.'));
  }
  throw new Error('Ya estás en el último eje: cierra tus 3 caminos.');
}

export function irAEje(partida: Partida, eje: Eje): Partida {
  if (!FASES_RUTA.includes(partida.fase)) {
    throw new Error('Ahora no estás armando tu ruta.');
  }
  return touch(
    { ...partida, fase: FASE_DE_EJE[eje] },
    evento('EJE', `Volvió a ${ETIQUETA_EJE[eje]}.`),
  );
}

export function responderMicro(
  partida: Partida,
  carreraId: string,
  respuesta: MicroRespuesta,
): Partida {
  if (!partida.mano.includes(carreraId)) {
    throw new Error('Esa carta no está en tu mano.');
  }
  return touch(
    {
      ...partida,
      microRespuestas: { ...partida.microRespuestas, [carreraId]: respuesta },
    },
    evento('MICRO', `Respondió "${respuesta}" sobre ${carreraId}.`),
  );
}

export function puedeUsarIa(partida: Partida): boolean {
  return FASES_RUTA.includes(partida.fase) && partida.comodines.ia > 0;
}

export function puedeUsarCatalogo(partida: Partida): boolean {
  return FASES_RUTA.includes(partida.fase) && partida.comodines.catalogo > 0;
}

export function registrarPistaIa(partida: Partida, eje: Eje, texto: string): Partida {
  if (partida.comodines.ia <= 0) throw new Error('No te quedan usos del comodín IA.');
  const mensaje: MensajeCompanion = {
    id: `ia-${Date.now().toString(36)}-${partida.mensajesIa.length}`,
    eje,
    texto,
    ts: Date.now(),
  };
  return touch(
    {
      ...partida,
      comodines: { ...partida.comodines, ia: partida.comodines.ia - 1 },
      mensajesIa: [...partida.mensajesIa, mensaje],
    },
    evento('IA', `Usó el comodín IA en ${ETIQUETA_EJE[eje]}.`),
  );
}

/**
 * Rescate/Explorar: consume 1 de los 2 usos. Permite sumar una carta del
 * catálogo o recuperar una descartada, reemplazando una carta de la mano.
 */
export function usarRescate(
  partida: Partida,
  carreras: Carrera[],
  carreraId: string,
  reemplazarId?: string,
): Partida {
  if (!FASES_RUTA.includes(partida.fase)) {
    throw new Error('El catálogo se abre mientras armas tu ruta.');
  }
  if (partida.comodines.catalogo <= 0) {
    throw new Error('Ya usaste los 2 rescates de esta partida.');
  }
  if (partida.mano.includes(carreraId)) {
    throw new Error('Esa carta ya está en tu mano.');
  }

  const carrera = getCarrera(carreras, carreraId);
  let mano = [...partida.mano];

  if (reemplazarId) {
    if (!mano.includes(reemplazarId)) {
      throw new Error('La carta a reemplazar no está en tu mano.');
    }
    mano = mano.filter((id) => id !== reemplazarId);
  } else if (mano.length >= MAX_MANO) {
    throw new Error('Tu mano está llena. Elige una carta para cambiar.');
  }

  mano.push(carreraId);

  const mazo = partida.mazo.filter((id) => id !== carreraId);
  const descarte = partida.descarte.filter((id) => id !== carreraId);
  if (reemplazarId) descarte.push(reemplazarId);

  const elecciones = { ...partida.elecciones };
  if (reemplazarId) {
    for (const eje of EJES) {
      if (elecciones[eje] === reemplazarId) elecciones[eje] = null;
    }
  }

  const next: Partida = {
    ...partida,
    mano,
    mazo,
    descarte,
    elecciones,
    comodines: { ...partida.comodines, catalogo: partida.comodines.catalogo - 1 },
  };
  next.elegidas = recalcularElegidas(next);

  return touch(
    next,
    evento(
      'CATALOGO',
      `Usó Rescate para traer ${carrera.nombre}${reemplazarId ? ` y soltar ${reemplazarId}` : ''}.`,
    ),
  );
}

export interface EvaluacionRuta {
  total: number;
  viables: number;
  tieneViable: boolean;
  diversa: boolean;
}

export function evaluarRuta(partida: Partida, carreras: Carrera[]): EvaluacionRuta {
  const ids = recalcularElegidas(partida);
  const caminos = ids.map((id) => getCarrera(carreras, id));
  const viables = caminos.filter((carrera) => esViable(carrera, partida.perfil)).length;
  const areas = new Set(caminos.map((carrera) => carrera.area_visual));
  const tipos = new Set(caminos.map((carrera) => carrera.tipo));

  return {
    total: caminos.length,
    viables,
    tieneViable: viables >= 1,
    diversa: areas.size >= 2 || tipos.size >= 2,
  };
}

export function cerrarRuta(partida: Partida, carreras: Carrera[]): Partida {
  if (!FASES_RUTA.includes(partida.fase)) {
    throw new Error('Ahora no estás armando tu ruta.');
  }
  const elegidas = recalcularElegidas(partida);
  if (elegidas.length !== 3) {
    throw new Error('Asigna una carta a cada eje antes de cerrar.');
  }
  const conElegidas: Partida = { ...partida, elegidas };
  const ruta = evaluarRuta(conElegidas, carreras);
  if (!ruta.tieneViable) {
    throw new Error(
      'Al menos uno de tus 3 caminos debería entrar en tu presupuesto o ser oferta pública. Cambia una carta o usa Rescate.',
    );
  }
  return touch(
    { ...conElegidas, fase: 'REPORTE' },
    evento('ELEGIR', `Cerró su ruta de 3 ejes: ${elegidas.join(', ')}.`),
  );
}

export function ejeDeFase(fase: Fase): Eje | null {
  if (fase === 'VOCACION') return 'vocacion';
  if (fase === 'VIABILIDAD') return 'viabilidad';
  if (fase === 'CONTEXTO') return 'contexto';
  return null;
}

export function ejesCompletos(partida: Partida): number {
  return EJES.filter((eje) => Boolean(partida.elecciones[eje])).length;
}
