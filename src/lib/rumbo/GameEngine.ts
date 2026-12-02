import type { Carrera, Perfil } from '../types.ts';
import { calcularDesglose } from '../engine/score.ts';
import { mulberry32, nuevaSeed, shuffle } from '../engine/seed.ts';
import { RUMBO_CONFIG } from './rumbo.config.ts';
import type { RumboConfig } from './rumbo.config.ts';
import { SENALES_CONTEXTO } from './types.ts';
import { elegirFinalesPartida } from './finales.ts';
import type {
  CalcularResultado,
  CartaEnMano,
  EventoHistorialRumbo,
  EventoRumbo,
  FaseRumbo,
  PartidaRumbo,
  Ronda,
  ResultadoRonda,
} from './types.ts';

export interface OpcionesEngine {
  carreras: Carrera[];
  /** En Fase 2 se inyecta el motor real de fichas × multiplicador. */
  calcularResultado: CalcularResultado;
  config?: RumboConfig;
}

const FASE_AJUSTE: Record<Ronda, FaseRumbo> = {
  1: 'R1_AJUSTE',
  2: 'R2_AJUSTE',
  3: 'R3_AJUSTE',
};

const FASE_RESULTADO: Record<Ronda, FaseRumbo> = {
  1: 'R1_RESULTADO',
  2: 'R2_RESULTADO',
  3: 'R3_RESULTADO',
};

const FASE_SOLTAR: Partial<Record<Ronda, FaseRumbo>> = {
  1: 'R1_SOLTAR',
  2: 'R2_SOLTAR',
};

const SIGUIENTE_RONDA: Record<1 | 2, { ronda: 2 | 3; fase: FaseRumbo }> = {
  1: { ronda: 2, fase: 'R2_AJUSTE' },
  2: { ronda: 3, fase: 'R3_AJUSTE' },
};

export function esAjuste(fase: FaseRumbo): boolean {
  return fase.endsWith('_AJUSTE');
}

export function esResultado(fase: FaseRumbo): boolean {
  return fase.endsWith('_RESULTADO');
}

export function esSoltar(fase: FaseRumbo): boolean {
  return fase.endsWith('_SOLTAR');
}

/** Un solo conjunto de predicados para los handlers y para la UI (`accionesValidas`). */
export function puedeRobar(partida: PartidaRumbo, config: RumboConfig = RUMBO_CONFIG): boolean {
  return (
    !partida.cerrada &&
    esAjuste(partida.fase) &&
    partida.mazo.length > 0 &&
    partida.mano.length < config.topeManoPorRonda[partida.ronda]
  );
}

export function puedeDescarte(partida: PartidaRumbo): boolean {
  return (
    !partida.cerrada &&
    esAjuste(partida.fase) &&
    partida.comodines.descarte > 0 &&
    partida.mano.length > 0
  );
}

export function puedeCatalogo(partida: PartidaRumbo, config: RumboConfig = RUMBO_CONFIG): boolean {
  return (
    !partida.cerrada &&
    esAjuste(partida.fase) &&
    partida.comodines.catalogo > 0 &&
    partida.mano.length < config.topeManoPorRonda[partida.ronda]
  );
}

export function puedeConsejo(
  partida: PartidaRumbo,
  config: RumboConfig = RUMBO_CONFIG,
): boolean {
  if (partida.cerrada) return false;
  const usados = partida.consejosPorRonda[partida.ronda] ?? 0;
  return usados < config.comodines.consejoIA;
}

/** Hablar con la Carta IA está disponible en cualquier momento de la partida. */
export function puedeChat(partida: PartidaRumbo): boolean {
  return !partida.cerrada;
}

export function puedeConfirmarSenales(partida: PartidaRumbo): boolean {
  return !partida.cerrada && (esAjuste(partida.fase) || esResultado(partida.fase));
}

export function puedeSoltar(partida: PartidaRumbo): boolean {
  return (
    esSoltar(partida.fase) &&
    !partida.resueltaSoltar[partida.ronda] &&
    partida.mano.length > 1
  );
}

export function puedeConservar(partida: PartidaRumbo): boolean {
  return esSoltar(partida.fase) && !partida.resueltaSoltar[partida.ronda];
}

export function puedeSiguiente(partida: PartidaRumbo): boolean {
  return (
    esResultado(partida.fase) ||
    (esSoltar(partida.fase) && Boolean(partida.resueltaSoltar[partida.ronda]))
  );
}

function registrar(
  partida: PartidaRumbo,
  tipo: string,
  detalle: string,
  cambios: Partial<PartidaRumbo> = {},
): PartidaRumbo {
  const ts = Date.now();
  const evento: EventoHistorialRumbo = { tipo, detalle, ts };
  return {
    ...partida,
    ...cambios,
    actualizadaEn: ts,
    historial: [...partida.historial, evento],
  };
}

/** Avanza un PRNG sin guardar la función: solo dos números por extracción. */
function avanzarAzar(estado: number): { valor: number; estado: number } {
  const random = mulberry32(estado);
  const valor = random();
  return { valor, estado: Math.floor(random() * 0x1_0000_0000) >>> 0 };
}

/**
 * Banca en R1 (por encima de las 5 cartas que puntúan); lastre en R2/R3
 * (por encima del tope, o conservadas contra la sugerencia). Las conservadas
 * se excluyen del conteo para que reordenar no recupere un slot activo.
 * Solo marca estado: la penalización numérica se aplica en la Fase 2.
 */
export function marcarEstados(
  partida: PartidaRumbo,
  ronda: Ronda,
  config: RumboConfig = RUMBO_CONFIG,
): CartaEnMano[] {
  const tope = ronda === 1 ? config.scoringSlots[1] : config.topesEntrada[ronda];
  const conservadas = new Set(partida.conservadas);
  let slots = tope;
  return partida.mano.map((carta, indice) => {
    if (ronda === 1) {
      return { ...carta, estado: indice < slots ? 'activa' : 'banca' };
    }
    if (conservadas.has(carta.carreraId) || slots <= 0) {
      return { ...carta, estado: 'lastre' };
    }
    slots -= 1;
    return { ...carta, estado: 'activa' };
  });
}

/** La carta de menor aporte; desempate por desglose /12 y luego por id. */
export function sugerirCarta(
  resultado: ResultadoRonda,
  partida: PartidaRumbo,
  carreras: Carrera[],
): string {
  const activas = partida.mano.filter((carta) => carta.estado === 'activa');
  const candidatas = activas.length > 0 ? activas : partida.mano;
  if (candidatas.length === 0) return '';

  const fichasPorCarta = new Map(resultado.porCarta.map((item) => [item.carreraId, item.fichas]));
  let mejor = candidatas[0];
  let mejorFichas = fichasPorCarta.get(mejor.carreraId) ?? 0;
  let mejorDesglose = desgloseDe(mejor.carreraId, carreras, partida.perfil);

  for (const candidata of candidatas.slice(1)) {
    const fichas = fichasPorCarta.get(candidata.carreraId) ?? 0;
    const desglose = desgloseDe(candidata.carreraId, carreras, partida.perfil);
    if (
      fichas < mejorFichas ||
      (fichas === mejorFichas && desglose < mejorDesglose) ||
      (fichas === mejorFichas &&
        desglose === mejorDesglose &&
        candidata.carreraId < mejor.carreraId)
    ) {
      mejor = candidata;
      mejorFichas = fichas;
      mejorDesglose = desglose;
    }
  }
  return mejor.carreraId;
}

function desgloseDe(carreraId: string, carreras: Carrera[], perfil: Perfil): number {
  const carrera = carreras.find((item) => item.id === carreraId);
  return carrera ? calcularDesglose(carrera, perfil).total : 0;
}

/** Siempre existe al menos una acción válida mientras la partida esté abierta. */
export function accionesValidas(
  partida: PartidaRumbo,
  config: RumboConfig = RUMBO_CONFIG,
): EventoRumbo['tipo'][] {
  if (partida.cerrada) return [];
  if (esAjuste(partida.fase)) {
    const acciones: EventoRumbo['tipo'][] = ['JUGAR_RONDA'];
    if (puedeRobar(partida, config)) acciones.push('ROBAR');
    if (puedeDescarte(partida)) acciones.push('USAR_COMODIN_DESCARTE');
    if (puedeCatalogo(partida, config)) acciones.push('USAR_COMODIN_CATALOGO');
    if (partida.mano.length > 0) acciones.push('REORDENAR');
    if (puedeConsejo(partida, config)) acciones.push('PEDIR_CONSEJO');
    if (puedeChat(partida)) acciones.push('ENVIAR_CHAT');
    if (puedeConfirmarSenales(partida)) acciones.push('CONFIRMAR_SENALES');
    return acciones;
  }
  const conversacion: EventoRumbo['tipo'][] = [];
  if (puedeConsejo(partida, config)) conversacion.push('PEDIR_CONSEJO');
  if (puedeChat(partida)) conversacion.push('ENVIAR_CHAT');
  if (esResultado(partida.fase)) {
    const acciones: EventoRumbo['tipo'][] = ['SIGUIENTE', ...conversacion];
    if (puedeConfirmarSenales(partida)) acciones.push('CONFIRMAR_SENALES');
    return acciones;
  }
  if (esSoltar(partida.fase)) {
    const acciones: EventoRumbo['tipo'][] = [...conversacion];
    if (puedeSiguiente(partida)) return ['SIGUIENTE', ...acciones];
    acciones.push('CONSERVAR');
    if (puedeSoltar(partida)) acciones.push('SOLTAR');
    return acciones;
  }
  return ['CERRAR'];
}

export class GameEngine {
  private readonly carreras: Carrera[];
  private readonly config: RumboConfig;
  private readonly calcularResultado: CalcularResultado;

  constructor(opciones: OpcionesEngine) {
    if (opciones.carreras.length === 0) throw new Error('No hay carreras para crear la partida.');
    this.carreras = opciones.carreras;
    this.config = opciones.config ?? RUMBO_CONFIG;
    this.calcularResultado = opciones.calcularResultado;
  }

  /**
   * `cartasIniciales` son las cartas que el jugador conservó en el swipe.
   * Se respetan primero y el reparto determinista solo rellena los huecos
   * hasta `manoInicial`. Así la ruta del jugador empieza con su elección.
   */
  crearPartida(
    perfil: Perfil,
    semilla?: string | number,
    cartasIniciales?: string[],
  ): PartidaRumbo {
    const seed = nuevaSeed(semilla ?? `${perfil.id}-${Date.now()}`);
    const random = mulberry32(seed);
    const puntuados = this.carreras.map((carrera) => ({
      carrera,
      desglose: calcularDesglose(carrera, perfil),
    }));

    const porId = new Map(this.carreras.map((carrera) => [carrera.id, carrera]));
    const provistas: Carrera[] = [];
    for (const id of cartasIniciales ?? []) {
      const carrera = porId.get(id);
      if (!carrera || provistas.some((item) => item.id === id)) continue;
      provistas.push(carrera);
      if (provistas.length >= this.config.manoInicial) break;
    }

    // Reparto determinista: 3 afines (top P_int) + 2 de exploración.
    const afines = [...puntuados]
      .sort(
        (a, b) =>
          b.desglose.intereses - a.desglose.intereses ||
          a.carrera.id.localeCompare(b.carrera.id),
      )
      .slice(0, 3)
      .map((item) => item.carrera);
    const idsAfines = new Set(afines.map((carrera) => carrera.id));
    const exploracion = puntuados.filter(
      (item) =>
        !idsAfines.has(item.carrera.id) &&
        !item.desglose.detalle.areaCoincide &&
        !item.desglose.detalle.macroAreaCoincide,
    );

    const elegidas: Carrera[] = [...provistas];
    const añadir = (carrera: Carrera) => {
      if (elegidas.length >= this.config.manoInicial) return;
      if (!elegidas.some((item) => item.id === carrera.id)) elegidas.push(carrera);
    };
    afines.forEach(añadir);
    shuffle(exploracion, random).slice(0, 2).forEach((item) => añadir(item.carrera));
    for (const item of shuffle(puntuados, random)) {
      if (elegidas.length >= this.config.manoInicial) break;
      añadir(item.carrera);
    }

    const iniciales = elegidas.slice(0, this.config.manoInicial);
    const idsEnMano = new Set(iniciales.map((carrera) => carrera.id));
    const mano: CartaEnMano[] = iniciales.map((carrera) => ({
      carreraId: carrera.id,
      estado: 'activa',
      origen: 'inicial',
    }));
    const mazo = shuffle(
      this.carreras.filter((carrera) => !idsEnMano.has(carrera.id)).map((carrera) => carrera.id),
      random,
    );
    const ahora = Date.now();
    const seedTexto = seed.toString(36);

    return {
      schemaVersion: 3,
      id: `${perfil.id}-${seedTexto}-${ahora.toString(36)}`,
      seed,
      perfil,
      fase: FASE_AJUSTE[1],
      ronda: 1,
      mano,
      mazo,
      comodines: { ...this.config.comodines },
      resultados: [],
      senalesContexto: [],
      senalesConfirmadas: [],
      finales: [],
      consejosPorRonda: {},
      mensajesChat: [],
      conservadas: [],
      resueltaSoltar: {},
      metasNoAlcanzadas: [],
      rngEstado: avanzarAzar(seed ^ 0x9e3779b9).estado,
      cerrada: false,
      creadaEn: ahora,
      actualizadaEn: ahora,
      historial: [
        {
          tipo: 'INICIO',
          detalle:
            provistas.length > 0
              ? `Partida Rumbo creada con semilla ${seed}. Mano inicial: ${provistas.length} cartas conservadas en el swipe y ${this.config.manoInicial - provistas.length} de reparto.`
              : `Partida Rumbo creada con semilla ${seed}. Reparto: 3 afines + 2 de exploración.`,
          ts: ahora,
        },
      ],
    };
  }

  dispatch(partida: PartidaRumbo, evento: EventoRumbo): PartidaRumbo {
    if (partida.cerrada) throw new Error('La partida ya está cerrada.');
    switch (evento.tipo) {
      case 'ROBAR':
        return this.robar(partida);
      case 'USAR_COMODIN_DESCARTE':
        return this.usarDescarte(partida, evento.cartaId, evento.reponer);
      case 'USAR_COMODIN_CATALOGO':
        return this.usarCatalogo(partida, evento.carreraId);
      case 'REORDENAR':
        return this.reordenar(partida, evento.cartaId, evento.indiceDestino);
      case 'JUGAR_RONDA':
        return this.jugar(partida);
      case 'SOLTAR':
        return this.soltar(partida, evento.cartaId);
      case 'CONSERVAR':
        return this.conservar(partida, evento.cartaId);
      case 'PEDIR_CONSEJO':
        return this.pedirConsejo(partida);
      case 'ENVIAR_CHAT':
        return this.enviarChat(partida, evento.mensaje);
      case 'CONFIRMAR_SENALES':
        return this.confirmarSenales(partida, evento.ids);
      case 'SIGUIENTE':
        return this.siguiente(partida);
      case 'CERRAR':
        if (partida.fase !== 'REPORTE') {
          throw new Error('La partida solo se cierra desde el reporte.');
        }
        return registrar(partida, 'CERRAR', 'Cerró la partida.', { cerrada: true });
    }
  }

  private robar(partida: PartidaRumbo): PartidaRumbo {
    if (!puedeRobar(partida, this.config)) {
      throw new Error('No puedes robar: mazo vacío o mano en el tope de esta ronda.');
    }
    const { valor, estado } = avanzarAzar(partida.rngEstado);
    const indice = Math.floor(valor * partida.mazo.length);
    const carreraId = partida.mazo[indice];
    const mazo = [...partida.mazo.slice(0, indice), ...partida.mazo.slice(indice + 1)];
    const mano: CartaEnMano[] = [
      ...partida.mano,
      { carreraId, estado: 'activa', origen: 'robo' },
    ];
    return registrar(partida, 'ROBAR', `Robó ${carreraId} del mazo.`, { mazo, mano, rngEstado: estado });
  }

  private usarDescarte(partida: PartidaRumbo, cartaId: string, reponer?: boolean): PartidaRumbo {
    if (!puedeDescarte(partida)) {
      throw new Error('El descarte se usa durante el ajuste y te quedan 2 usos.');
    }
    if (!partida.mano.some((carta) => carta.carreraId === cartaId)) {
      throw new Error('Esa carta no está en tu mano.');
    }
    const mano = partida.mano.filter((carta) => carta.carreraId !== cartaId);
    const mazo = [...partida.mazo, cartaId];
    const comodines = { ...partida.comodines, descarte: partida.comodines.descarte - 1 };
    const siguiente = registrar(
      partida,
      'USAR_COMODIN_DESCARTE',
      `Descartó ${cartaId}; la carta volvió al mazo.`,
      { mano, mazo, comodines },
    );
    if ((reponer ?? this.config.reponerAlDescartar) && puedeRobar(siguiente, this.config)) {
      return this.robar(siguiente);
    }
    return siguiente;
  }

  private usarCatalogo(partida: PartidaRumbo, carreraId: string): PartidaRumbo {
    if (!puedeCatalogo(partida, this.config)) {
      throw new Error('No puedes incorporar cartas: catálogo agotado o mano en el tope.');
    }
    if (!this.carreras.some((carrera) => carrera.id === carreraId)) {
      throw new Error('Esa carrera no existe en el catálogo.');
    }
    if (partida.mano.some((carta) => carta.carreraId === carreraId)) {
      throw new Error('Esa carrera ya está en tu mano.');
    }
    const mano: CartaEnMano[] = [
      ...partida.mano,
      { carreraId, estado: 'activa', origen: 'comodin_catalogo' },
    ];
    const mazo = partida.mazo.filter((id) => id !== carreraId);
    const comodines = { ...partida.comodines, catalogo: partida.comodines.catalogo - 1 };
    return registrar(
      partida,
      'USAR_COMODIN_CATALOGO',
      `Incorporó ${carreraId} desde el catálogo.`,
      { mano, mazo, comodines },
    );
  }

  private reordenar(partida: PartidaRumbo, cartaId: string, indiceDestino: number): PartidaRumbo {
    if (!esAjuste(partida.fase)) throw new Error('Solo puedes reordenar durante el ajuste.');
    const origen = partida.mano.findIndex((carta) => carta.carreraId === cartaId);
    if (origen < 0) throw new Error('Esa carta no está en tu mano.');
    if (indiceDestino < 0 || indiceDestino >= partida.mano.length) {
      throw new Error('Destino de reordenación fuera de rango.');
    }
    const mano = [...partida.mano];
    const [carta] = mano.splice(origen, 1);
    mano.splice(indiceDestino, 0, carta);
    return registrar(partida, 'REORDENAR', `Movió ${cartaId} a la posición ${indiceDestino + 1}.`, {
      mano,
    });
  }

  private jugar(partida: PartidaRumbo): PartidaRumbo {
    if (!esAjuste(partida.fase)) throw new Error('La ronda ya está jugada.');
    const ronda = partida.ronda;
    const mano = marcarEstados(partida, ronda, this.config);
    const conManos: PartidaRumbo = { ...partida, mano };
    const calculado = this.calcularResultado({
      ronda,
      partida: conManos,
      carreras: this.carreras,
      config: this.config,
    });
    const meta = this.config.metas[ronda];
    const alcanzo = calculado.score >= meta;
    const resultado: ResultadoRonda = {
      ...calculado,
      ronda,
      meta,
      alcanzo,
      sugerenciaSoltar: sugerirCarta(calculado, conManos, this.carreras),
    };
    const metasNoAlcanzadas = alcanzo
      ? partida.metasNoAlcanzadas
      : [...new Set([...partida.metasNoAlcanzadas, ronda])];
    return registrar(
      partida,
      'JUGAR_RONDA',
      `Ronda ${ronda}: ${resultado.score}/${meta} puntos.`,
      {
        mano,
        fase: FASE_RESULTADO[ronda],
        resultados: [...partida.resultados, resultado],
        metasNoAlcanzadas,
      },
    );
  }

  private soltar(partida: PartidaRumbo, cartaId: string): PartidaRumbo {
    if (!puedeSoltar(partida)) {
      throw new Error('Ahora no estás soltando una carta o ya registraste tu decisión.');
    }
    if (!partida.mano.some((carta) => carta.carreraId === cartaId)) {
      throw new Error('Esa carta no está en tu mano.');
    }
    const mano = partida.mano.filter((carta) => carta.carreraId !== cartaId);
    const mazo = [...partida.mazo, cartaId];
    const conservadas = partida.conservadas.filter((id) => id !== cartaId);
    return registrar(partida, 'SOLTAR', `Soltó ${cartaId}; la carta volvió al mazo.`, {
      mano,
      mazo,
      conservadas,
      resueltaSoltar: { ...partida.resueltaSoltar, [partida.ronda]: true },
    });
  }

  private conservar(partida: PartidaRumbo, cartaId: string): PartidaRumbo {
    if (!puedeConservar(partida)) {
      throw new Error('Ahora no estás decidiendo qué carta soltar.');
    }
    if (!partida.mano.some((carta) => carta.carreraId === cartaId)) {
      throw new Error('Esa carta no está en tu mano.');
    }
    const conservadas = [...new Set([...partida.conservadas, cartaId])];
    const mano = partida.mano.map((carta) =>
      carta.carreraId === cartaId ? { ...carta, estado: 'lastre' as const } : carta,
    );
    return registrar(
      partida,
      'CONSERVAR',
      `Conservó ${cartaId} a pesar de la sugerencia; aportará solo el ${this.config.penalizacion.factor * 100} % de sus fichas.`,
      {
        conservadas,
        mano,
        resueltaSoltar: { ...partida.resueltaSoltar, [partida.ronda]: true },
      },
    );
  }

  private pedirConsejo(partida: PartidaRumbo): PartidaRumbo {
    if (!puedeConsejo(partida, this.config)) {
      throw new Error('Ya usaste los 5 consejos de esta ronda.');
    }
    // La API resuelve el proveedor de IA desde `.env` (mock o live) en
    // `backend/api/ia.ts`; el motor solo registra el uso del consejo.
    const usados = (partida.consejosPorRonda[partida.ronda] ?? 0) + 1;
    const consejosPorRonda = { ...partida.consejosPorRonda, [partida.ronda]: usados };
    return registrar(
      partida,
      'PEDIR_CONSEJO',
      `Solicitó el consejo ${usados}/5 de la Ronda ${partida.ronda}.`,
      { consejosPorRonda },
    );
  }

  private enviarChat(partida: PartidaRumbo, texto: string): PartidaRumbo {
    if (!puedeChat(partida)) {
      throw new Error('La partida está cerrada; no puedes enviar más mensajes.');
    }
    const mensaje = texto.trim();
    if (!mensaje) throw new Error('Escribe un mensaje antes de enviarlo.');
    if (mensaje.length > this.config.maxLongitudMensaje) {
      throw new Error(`El mensaje no puede superar ${this.config.maxLongitudMensaje} caracteres.`);
    }
    // TODO ADK: aquí se enviará el mensaje al agente (Google ADK en TypeScript)
    // con datos mínimos y sin PII; la respuesta se valida con zod + anti-alucinación
    // antes de añadir un mensaje con autor 'ia'.
    const usados = partida.mensajesChat.filter(
      (mensaje) => mensaje.autor === 'jugador' && mensaje.ronda === partida.ronda,
    ).length;
    const nuevo = {
      id: `chat-${partida.ronda}-${usados + 1}-${Date.now().toString(36)}`,
      ronda: partida.ronda,
      texto: mensaje,
      ts: Date.now(),
      autor: 'jugador' as const,
    };
    return registrar(partida, 'ENVIAR_CHAT', 'Envió un mensaje a la Carta IA.', {
      mensajesChat: [...partida.mensajesChat, nuevo],
    });
  }

  private confirmarSenales(partida: PartidaRumbo, ids: unknown): PartidaRumbo {
    if (!puedeConfirmarSenales(partida)) {
      throw new Error('Las señales se confirman durante el ajuste o el resultado.');
    }
    if (
      !Array.isArray(ids) ||
      ids.some((id) => !(SENALES_CONTEXTO as readonly unknown[]).includes(id))
    ) {
      throw new Error('Las señales deben pertenecer al catálogo cerrado.');
    }
    const confirmadas = [...new Set(ids)] as PartidaRumbo['senalesConfirmadas'];
    // Las señales confirmadas nunca restan puntos: solo habilitan combos
    // informativos en la Fase 2 (p. ej. "Decisión propia").
    return registrar(
      partida,
      'CONFIRMAR_SENALES',
      `Confirmó señales de contexto: ${confirmadas.join(', ') || '(ninguna)'}.`,
      { senalesConfirmadas: confirmadas },
    );
  }

  private siguiente(partida: PartidaRumbo): PartidaRumbo {
    if (esResultado(partida.fase)) {
      if (partida.ronda === 3) {
        const finales = this.elegirFinales(partida);
        const aviso = finales.length < 3 ? ' (faltan cartas para 3 caminos)' : '';
        return registrar(partida, 'SIGUIENTE', `Pasó al reporte familiar.${aviso}`, {
          fase: 'REPORTE' as FaseRumbo,
          finales,
        });
      }
      const faseSoltar = FASE_SOLTAR[partida.ronda];
      if (!faseSoltar) throw new Error('No hay una fase de soltar para esta ronda.');
      return registrar(partida, 'SIGUIENTE', `Cerró la Ronda ${partida.ronda}; falta soltar una carta.`, {
        fase: faseSoltar,
      });
    }
    if (esSoltar(partida.fase)) {
      if (!puedeSiguiente(partida)) {
        throw new Error('Decide si soltar o conservar antes de avanzar de ronda.');
      }
      if (partida.ronda === 3) throw new Error('No hay una ronda posterior a la tercera.');
      const destino = SIGUIENTE_RONDA[partida.ronda];
      const avanzada: PartidaRumbo = { ...partida, ronda: destino.ronda, fase: destino.fase };
      return registrar(avanzada, 'SIGUIENTE', `Comenzó la Ronda ${destino.ronda}.`, {
        mano: marcarEstados(avanzada, destino.ronda, this.config),
      });
    }
    throw new Error('Ahora no puedes avanzar de fase.');
  }

  /** Los 3 caminos con mejor compatibilidad, evitando repetir área y tipo. */
  private elegirFinales(partida: PartidaRumbo): string[] {
    return elegirFinalesPartida(partida, this.carreras).map((final) => final.carreraId);
  }
}
