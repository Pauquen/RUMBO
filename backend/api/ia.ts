import { z } from 'zod';
import {
  consejoSchema,
  evaluacionLlmSchema,
  evaluacionSchema,
  respuestaChatSchema,
} from './contratos.ts';
import type { Carrera } from '../../src/lib/types.ts';
import type {
  EvaluacionPresiones,
  PartidaRumbo,
  Ronda,
  SenalContexto,
} from '../../src/lib/rumbo/types.ts';
import { calcularDesglose } from '../../src/lib/engine/score.ts';
import { RUMBO_CONFIG } from '../../src/lib/rumbo/rumbo.config.ts';
import type { EntornoIa } from './entorno.ts';
import { iaEnVivoLista } from './entorno.ts';
import { configAdk, consultarAgente } from './adk.ts';
import type { OpcionesLlm } from './llm.ts';
import { consultarLlm } from './llm.ts';

export type ConsejoIA = z.infer<typeof consejoSchema>;
export type RespuestaIA = z.infer<typeof respuestaChatSchema>;

/**
 * Costura de la Carta IA. El modo mock es determinista y funciona sin red;
 * el modo `live` usa Google ADK (`RUMBO_IA_PROVIDER=adk`, por defecto) o un
 * endpoint compatible con OpenAI, siempre desde `.env` del servidor, y cae al
 * mock ante cualquier fallo.
 */
export interface ProveedorIA {
  /** `indice` va de 0 a 4: cada ronda tiene cinco consejos distintos. */
  consejo(partida: PartidaRumbo, carreras: Carrera[], indice?: number): Promise<ConsejoIA>;
  responder(partida: PartidaRumbo, mensaje: string, carreras: Carrera[]): Promise<RespuestaIA>;
  /** Evalúa presiones/prejuicios confirmados; no modifica el score de rondas. */
  evaluarPresiones(partida: PartidaRumbo, carreras: Carrera[]): Promise<EvaluacionPresiones>;
  /** Chat del informe final: conoce finales, resultados y evaluación. */
  responderInforme(
    partida: PartidaRumbo,
    mensaje: string,
    carreras: Carrera[],
  ): Promise<RespuestaIA>;
}

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function nombreDe(id: string, carreras: Carrera[]): string {
  return carreras.find((carrera) => carrera.id === id)?.nombre ?? id;
}

function soles(valor: number): string {
  return `S/ ${Math.round(valor).toLocaleString('es-PE')}`;
}

function recortar(texto: string, maximo: number): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length <= maximo ? limpio : `${limpio.slice(0, maximo - 1).trimEnd()}…`;
}

function cartasActivas(partida: PartidaRumbo): string[] {
  return partida.mano
    .filter((carta) => carta.estado === 'activa')
    .map((carta) => carta.carreraId);
}

function rankingMano(partida: PartidaRumbo, carreras: Carrera[]) {
  return partida.mano
    .map((carta) => {
      const carrera = carreras.find((item) => item.id === carta.carreraId);
      return carrera
        ? {
            carrera,
            desglose: calcularDesglose(carrera, partida.perfil),
            estado: carta.estado,
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((a, b) => b.desglose.total - a.desglose.total);
}

function rankingInforme(partida: PartidaRumbo, carreras: Carrera[]) {
  return partida.finales
    .map((id) => {
      const carrera = carreras.find((item) => item.id === id);
      return carrera
        ? { carrera, desglose: calcularDesglose(carrera, partida.perfil) }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((a, b) => b.desglose.total - a.desglose.total);
}

function ultimoResultado(partida: PartidaRumbo) {
  return partida.resultados.at(-1);
}

function consejoParaIndice(partida: PartidaRumbo, carreras: Carrera[], indice: number): string {
  const ranking = rankingMano(partida, carreras);
  const mejor = ranking[0];
  const activas = cartasActivas(partida);
  const ronda = partida.ronda;
  const meta = RUMBO_CONFIG.metas[ronda];
  const ultimo = ultimoResultado(partida);

  switch (indice % 5) {
    case 0: {
      if (!mejor) return 'Tu mano está vacía. Reparte cartas antes de jugar la ronda.';
      return `Tu carta más alineada con tu perfil es ${mejor.carrera.nombre} (${mejor.desglose.total.toFixed(1)}/12). Si vas a puntuar por interés, intenta que quede activa.`;
    }
    case 1: {
      if (!mejor) return 'Sin cartas no puedo revisar tu presupuesto. Reparte una del mazo.';
      const carrera = mejor.carrera;
      if (carrera.pension_min === 0) {
        return `${carrera.nombre} es de costo público: entra sin pensión mensual, aunque pide examen de admisión. Tu presupuesto es ${soles(partida.perfil.presupuesto)}.`;
      }
      if (carrera.pension_min <= partida.perfil.presupuesto) {
        return `${carrera.nombre} arranca en ${soles(carrera.pension_min)} y tu presupuesto es ${soles(partida.perfil.presupuesto)}: el costo no debería frenarte.`;
      }
      const brecha = carrera.pension_min - partida.perfil.presupuesto;
      return `${carrera.nombre} pide al menos ${soles(carrera.pension_min)} y tu presupuesto es ${soles(partida.perfil.presupuesto)}: hay una brecha de ${soles(brecha)} que conviene conversar (beca o apoyo familiar).`;
    }
    case 2: {
      if (!activas.length) return 'Con la mano vacía no se activan combos. Roba al menos una carta y vuelve a revisar.';
      if (ronda === 1) {
        return `En la Ronda 1 los combos premian intereses altos: dos cartas de la misma área encienden «Misma pasión» ×1.25, y tres afines suman «Trío vocacional».`;
      }
      if (ronda === 2) {
        return 'En la Ronda 2 el presupuesto pesa 60 %. Si todas tus cartas activas entran en tu presupuesto, se enciende «Mano viable» ×1.3.';
      }
      return 'En la Ronda 3 los combos piden interés, presupuesto y contexto a la vez. «Mano equilibrada» se activa si mezclas áreas o programas técnicos y universitarios.';
    }
    case 3: {
      if (ultimo && ultimo.ronda === ronda) {
        const falta = meta - ultimo.score;
        if (ultimo.alcanzo) {
          return `Ya cerraste la Ronda ${ronda} con ${ultimo.score.toFixed(1)}/${meta}. Revisa qué combo te funcionó y repítelo en la siguiente.`;
        }
        return `Te faltaron ${falta.toFixed(1)} puntos para la meta de ${meta}. No es un castigo: revisa tus cartas activas y decide qué cambiar.`;
      }
      return `La meta de la Ronda ${ronda} es ${meta} puntos. Con ${RUMBO_CONFIG.scoringSlots[ronda]} cartas que puntúan, cada una debería aportar alrededor de ${(meta / RUMBO_CONFIG.scoringSlots[ronda]).toFixed(1)}.`;
    }
    default: {
      if (!ultimo || ultimo.ronda !== ronda) {
        return 'Si dudas qué soltar, mira qué carta tiene menos afinidad con tu perfil y qué exigencia de presupuesto te deja más ajustado. Tú decides.';
      }
      const sugerida = ultimo.sugerenciaSoltar;
      return `En la ronda pasada la carta de menor aporte fue ${nombreDe(sugerida, carreras)}. Soltarla o conservarla como lastre es tu decisión; el juego solo calcula las fichas.`;
    }
  }
}

const PALABRAS_SENAL: { senal: SenalContexto; patron: RegExp }[] = [
  { senal: 'presion_familiar', patron: /familia|papa|mama|padre|madre|casa/ },
  { senal: 'miedo_economico', patron: /dinero|plata|pagar|pension|costo|econom|presupuesto/ },
  { senal: 'estereotipo_de_genero', patron: /genero|mujer|hombre|varon|nina|nino/ },
  { senal: 'estereotipo_de_prestigio', patron: /prestigio|prestigiosa|reconocid|estatus/ },
  { senal: 'sin_informacion', patron: /no se|no conozco|duda|informacion|insegur/ },
  { senal: 'decision_propia', patron: /quiero|decidi|me gusta|me interesa|sueno/ },
];

function senalesDelMensaje(mensaje: string, ronda: Ronda): SenalContexto[] {
  if (ronda !== 3) return [];
  const limpio = normalizar(mensaje);
  const senales = PALABRAS_SENAL.filter(({ patron }) => patron.test(limpio)).map(
    ({ senal }) => senal,
  );
  return [...new Set(senales)].slice(0, 3);
}

const NOMBRE_SENAL: Record<SenalContexto, string> = {
  decision_propia: 'decisión propia',
  presion_familiar: 'presión familiar',
  estereotipo_de_genero: 'estereotipo de género',
  estereotipo_de_prestigio: 'estereotipo de prestigio',
  miedo_economico: 'miedo económico',
  sin_informacion: 'falta de información',
};

/** Cuánto resta cada señal al índice de autonomía (100 = sin presiones). */
const PESO_SENAL: Record<SenalContexto, number> = {
  decision_propia: 0,
  presion_familiar: 20,
  estereotipo_de_genero: 25,
  estereotipo_de_prestigio: 18,
  miedo_economico: 15,
  sin_informacion: 15,
};

function nivelSegunPuntaje(puntaje: number): EvaluacionPresiones['nivelPresion'] {
  if (puntaje >= 85) return 'baja';
  if (puntaje >= 55) return 'media';
  return 'alta';
}

function recomendacionesDeSenales(senales: SenalContexto[]): string[] {
  const recomendaciones: string[] = [];
  if (senales.includes('presion_familiar')) {
    recomendaciones.push(
      'Lleva al diálogo familiar dos datos concretos de cada ruta (costo y duración) en lugar de defender la elección solo con gusto personal.',
    );
  }
  if (senales.includes('estereotipo_de_genero')) {
    recomendaciones.push(
      'Si alguien cuestiona tu elección por tu género, pide ejemplos de personas que ya trabajan en ese campo y vuelve a los datos del catálogo.',
    );
  }
  if (senales.includes('estereotipo_de_prestigio')) {
    recomendaciones.push(
      'El prestigio no mide cuánto encaja contigo: compara materias, costo y salidas antes de descartar una opción por lo que dirán.',
    );
  }
  if (senales.includes('miedo_economico')) {
    recomendaciones.push(
      'Revisa opciones públicas, becas y apoyos; el presupuesto es un dato para planificar, no una sentencia sobre lo que puedes estudiar.',
    );
  }
  if (senales.includes('sin_informacion')) {
    recomendaciones.push(
      'Anota las dudas que quedaron y consúltalas en una feria vocacional o con un orientador antes de cerrar la decisión.',
    );
  }
  if (recomendaciones.length === 0) {
    recomendaciones.push(
      'Conversa el informe con alguien de confianza y vuelve a leerlo en unos días: la decisión no tiene que tomarse hoy.',
    );
  }
  return recomendaciones.slice(0, 4);
}

/** Evaluación determinista: sirve sin red y es el respaldo del agente. */
export function evaluarPresionesPlantilla(partida: PartidaRumbo): EvaluacionPresiones {
  const senales = partida.senalesConfirmadas;
  const descuento = senales.reduce((total, senal) => total + PESO_SENAL[senal], 0);
  const puntajeAutonomia = Math.max(0, Math.min(100, 100 - descuento));
  const nivelPresion = nivelSegunPuntaje(puntajeAutonomia);
  const lista = senales.map((senal) => NOMBRE_SENAL[senal]).join(', ');
  const lectura = senales.length
    ? `Confirmaste ${lista}. Con eso, el índice de autonomía queda en ${puntajeAutonomia}/100 y la presión se lee como ${nivelPresion}. Son factores de contexto: no restan puntos ni definen tu elección.`
    : 'No confirmaste presiones externas. El índice queda en 100/100 como punto de partida, sin conclusiones sobre tu situación.';
  return evaluacionSchema.parse({
    puntajeAutonomia,
    nivelPresion,
    lectura,
    recomendaciones: recomendacionesDeSenales(senales),
    origen: 'plantilla',
  });
}

/**
 * Chat determinista y contextual: usa el perfil, la mano, la ronda y los
 * resultados del motor. No inventa carreras ni puntajes: las fichas siempre
 * salen de `calcularDesglose` y del último resultado calculado por el juego.
 */
export const proveedorIAMock: ProveedorIA = {
  async consejo(partida, carreras, indice = 0) {
    const ranking = rankingMano(partida, carreras);
    const sugerencia =
      ultimoResultado(partida)?.sugerenciaSoltar || ranking.at(-1)?.carrera.id || '';
    return consejoSchema.parse({
      ronda: partida.ronda,
      texto: consejoParaIndice(partida, carreras, indice),
      sugerenciaSoltar: sugerencia,
    });
  },

  async responder(partida, mensaje, carreras) {
    const texto = normalizar(mensaje);
    const ranking = rankingMano(partida, carreras);
    const mejor = ranking[0];
    const peor = ranking.at(-1);
    const activas = cartasActivas(partida);
    const ultimo = ultimoResultado(partida);
    const senalesPropuestas = senalesDelMensaje(mensaje, partida.ronda);
    const cierre = ' Tú decides; yo no puntúo, el juego calcula con tus cartas.';

    let respuesta: string;

    if (/dinero|plata|pagar|pension|costo|econom|presupuesto|beca/.test(texto)) {
      const dentro = ranking.filter((item) => item.carrera.pension_min <= partida.perfil.presupuesto);
      respuesta = dentro.length
        ? `Con tu presupuesto de ${soles(partida.perfil.presupuesto)}, ${dentro
            .slice(0, 3)
            .map((item) => item.carrera.nombre)
            .join(', ')} entran sin brecha. La más afín es ${dentro[0].carrera.nombre} (${dentro[0].desglose.total.toFixed(1)}/12).`
        : `Ninguna carta de tu mano entra con ${soles(partida.perfil.presupuesto)} de presupuesto. Puedes usar Catálogo para buscar una opción pública o revisar becas con tu familia.`;
    } else if (/familia|papa|mama|padre|madre|presion|dicen/.test(texto)) {
      respuesta = `Entiendo que lo familiar pesa. No tienes que defender tu elección con números: puedes mostrarle a tu familia la carta ${mejor ? mejor.carrera.nombre : 'que más te interesa'}, su costo y su salida laboral. Si esa presión te describe, confírmala en «Señales» y el reporte la tratará como contexto, no como error.`;
    } else if (/combo|multiplicador|multipl/.test(texto)) {
      respuesta = partida.ronda === 1
        ? 'En la Ronda 1 busca dos o tres cartas con interés alto en la misma área: «Misma pasión» multiplica ×1.25 y «Trío vocacional» suma ×1.5 a la ronda.'
        : partida.ronda === 2
          ? 'En la Ronda 2 el presupuesto pesa 60 %. Si tus cartas activas entran en tu presupuesto, «Mano viable» multiplica ×1.3.'
          : 'En la Ronda 3 necesitas interés, presupuesto y contexto. «Triple cumplimiento» suma fichas y «Mano equilibrada» multiplica si mezclas áreas o tipos de programa.';
    } else if (/mejor|carta|conviene|elegir|mano/.test(texto)) {
      respuesta = mejor
        ? `Mirando tus datos, ${mejor.carrera.nombre} es la que más encaja (${mejor.desglose.total.toFixed(1)}/12) y ${peor?.carrera.nombre ?? 'otra'} la que menos (${peor?.desglose.total.toFixed(1)}/12). Ahora mismo puntúan ${activas.length} cartas.`
        : 'Tu mano está vacía; roba una carta del mazo para que pueda compararla con tu perfil.';
    } else if (/meta|puntaje|score|perdi|ronda|falta/.test(texto)) {
      const meta = RUMBO_CONFIG.metas[partida.ronda];
      if (ultimo && ultimo.ronda === partida.ronda) {
        respuesta = ultimo.alcanzo
          ? `La Ronda ${partida.ronda} cerró en ${ultimo.score.toFixed(1)}/${meta}: meta alcanzada. Para la siguiente, fíjate en las cartas que más fichas aportaron y conserva ese patrón.`
          : `La Ronda ${partida.ronda} cerró en ${ultimo.score.toFixed(1)}/${meta}; faltaron ${(meta - ultimo.score).toFixed(1)} puntos. Revisa las cartas con fichas más bajas antes de decidir.`;
      } else {
        respuesta = `Estás en la Ronda ${partida.ronda} y la meta es ${meta} puntos. Puntúan ${RUMBO_CONFIG.scoringSlots[partida.ronda]} cartas; el resto queda en banca o lastre según la ronda.`;
      }
    } else if (/soltar|lastre|conservar|descartar/.test(texto)) {
      respuesta = peor
        ? `La carta con menos afinidad de tu mano es ${peor.carrera.nombre} (${peor.desglose.total.toFixed(1)}/12). Si la conservas contra la sugerencia, aporta solo el 25 % de sus fichas como lastre.`
        : 'No hay cartas en tu mano para comparar todavía.';
    } else if (/perfil|interes|vocacion|gusta|sueño|sueno/.test(texto)) {
      respuesta = `Tu perfil apunta a ${partida.perfil.intereses.slice(0, 3).join(', ') || 'intereses por definir'}, con presupuesto de ${soles(partida.perfil.presupuesto)}. En la mano, ${mejor?.carrera.nombre ?? 'todavía no hay una carta'} es la que mejor conversa con eso.`;
    } else {
      const ronda = `Ronda ${partida.ronda} · meta ${RUMBO_CONFIG.metas[partida.ronda]}`;
      respuesta = `${ronda}. Tienes ${partida.mano.length} cartas (${activas.length} activas). ${mejor ? `La más afín es ${mejor.carrera.nombre}; la menos afín, ${peor?.carrera.nombre ?? 'sin datos'}.` : ''} ¿Te preocupa el costo, los combos o qué soltar?`;
    }

    if (partida.senalesConfirmadas.includes('miedo_economico') && /dinero|presupuesto/.test(texto)) {
      respuesta += ' Ya confirmaste el miedo económico: el reporte lo tendrá en cuenta sin restarte puntos.';
    }

    return respuestaChatSchema.parse({
      texto: `${respuesta}${cierre}`,
      senalesPropuestas,
    });
  },

  async evaluarPresiones(partida) {
    return evaluarPresionesPlantilla(partida);
  },

  async responderInforme(partida, mensaje, carreras) {
    const texto = normalizar(mensaje);
    const ranking = rankingInforme(partida, carreras);
    const mejor = ranking[0];
    const evaluacion = partida.evaluacionPresiones;
    const cierre = ' Esta conversación no cambia los resultados: el informe ya quedó calculado.';

    let respuesta: string;

    if (/familia|papa|mama|padre|madre|presion|dicen/.test(texto)) {
      respuesta = `Para hablarlo en familia, empieza por lo que sí te interesa de ${mejor?.carrera.nombre ?? 'tu primera ruta'} y luego muestra sus datos concretos: costo, duración y requisitos. No tienes que ganar una discusión; puedes proponer revisar juntos el informe.${evaluacion && evaluacion.nivelPresion !== 'baja' ? ` El índice de autonomía marca presión ${evaluacion.nivelPresion} (${evaluacion.puntajeAutonomia}/100), así que ese peso es real y merece hablarse con calma.` : ''}`;
    } else if (/dinero|plata|pagar|pension|beca|presupuesto/.test(texto)) {
      const dentro = ranking.filter((item) => item.carrera.pension_min <= partida.perfil.presupuesto);
      respuesta = dentro.length
        ? `Con ${soles(partida.perfil.presupuesto)} al mes, ${dentro.map((item) => item.carrera.nombre).join(', ')} entran sin brecha según el catálogo. Compara también el costo de materiales y transporte antes de decidir.`
        : `Ninguna de tus tres rutas entra completa con ${soles(partida.perfil.presupuesto)}. Vale la pena buscar becas, opciones públicas o apoyo familiar antes de descartarlas.`;
    } else if (/autonomia|presion|prejuicio|estereotipo|miedo|insegur/.test(texto)) {
      respuesta = evaluacion
        ? `La IA leyó ${partida.senalesConfirmadas.length > 0 ? `las señales que confirmaste (${partida.senalesConfirmadas.map((senal) => NOMBRE_SENAL[senal]).join(', ')})` : 'tu partida sin señales confirmadas'} y obtuvo ${evaluacion.puntajeAutonomia}/100 de autonomía, con presión ${evaluacion.nivelPresion}. ${evaluacion.lectura}`
        : 'No hay una evaluación de presiones todavía. Puedes abrir la Carta IA durante la Ronda 3, confirmar las señales que sientas y volver al informe.';
    } else if (/resultado|ronda|puntaje|score|meta|gano|perdi/.test(texto)) {
      const resumen = partida.resultados
        .map(
          (resultado) =>
            `Ronda ${resultado.ronda}: ${resultado.score.toFixed(1)}/${resultado.meta}${resultado.alcanzo ? ' (meta alcanzada)' : ' (meta no alcanzada)'}`,
        )
        .join('; ');
      respuesta = `${resumen || 'Todavía no hay rondas cerradas'}. Ninguna meta perdida invalida el informe: las rutas salen de tu perfil y de la mano que conservaste.`;
    } else {
      const rutas = ranking
        .map(
          (item, indice) =>
            `${indice + 1}. ${item.carrera.nombre} (${item.desglose.total.toFixed(1)}/12)`,
        )
        .join(' · ');
      respuesta = `Tu informe propone ${rutas || 'tres rutas por confirmar'}. Se priorizan por compatibilidad con tu perfil, no por el orden en que quedaron en la mano. Puedo explicarte una ruta, el puntaje de las rondas o la lectura de presiones.`;
    }

    return respuestaChatSchema.parse({ texto: `${respuesta}${cierre}`, senalesPropuestas: [] });
  },
};

const SISTEMA_ORIENTADOR = `Eres la Carta GUÍA de Rumbo, un orientador vocacional empático para estudiantes de secundaria en Perú.
Usa solo los datos del JSON recibido. No inventes carreras, instituciones, ciudades, sueldos ni cifras.
No elijas por el estudiante ni digas cuál opción es "la mejor": explica y devuelve la decisión al jugador.
Responde en español neutro, en 2 a 4 frases, sin markdown, sin viñetas y sin saludos largos.`;

function contextoPartida(partida: PartidaRumbo, carreras: Carrera[]): Record<string, unknown> {
  return {
    fase: partida.fase,
    ronda: partida.ronda,
    perfil: {
      intereses: partida.perfil.intereses,
      fortalezas: partida.perfil.fortalezas,
      preferencia: partida.perfil.preferencia,
      presupuesto: partida.perfil.presupuesto,
    },
    mano: partida.mano.map((carta) => {
      const carrera = carreras.find((item) => item.id === carta.carreraId);
      return {
        carreraId: carta.carreraId,
        nombre: carrera?.nombre ?? carta.carreraId,
        estado: carta.estado,
        afinidad: carrera ? calcularDesglose(carrera, partida.perfil).total : null,
      };
    }),
    resultados: partida.resultados.map((resultado) => ({
      ronda: resultado.ronda,
      score: resultado.score,
      meta: resultado.meta,
      alcanzo: resultado.alcanzo,
    })),
    finales: partida.finales.map((id) => {
      const carrera = carreras.find((item) => item.id === id);
      return {
        carreraId: id,
        nombre: carrera?.nombre ?? id,
        afinidad: carrera ? calcularDesglose(carrera, partida.perfil).total : null,
        pension: carrera ? { min: carrera.pension_min, max: carrera.pension_max } : null,
        duracion: carrera?.duracion_anios ?? null,
      };
    }),
    senalesConfirmadas: partida.senalesConfirmadas,
    evaluacionPresiones: partida.evaluacionPresiones ?? null,
  };
}

/** Envuelve la plantilla con el proveedor real y conserva el mock como respaldo. */
export function crearProveedorIA(entorno: EntornoIa): ProveedorIA {
  if (!iaEnVivoLista(entorno)) return proveedorIAMock;
  const base = proveedorIAMock;
  const adk = entorno.proveedor === 'adk' ? configAdk(entorno) : null;

  /** El transporte cambia; los prompts y la validación son los mismos. */
  const consultar = (opciones: OpcionesLlm): Promise<string | null> =>
    adk ? consultarAgente(adk, opciones) : consultarLlm(entorno, opciones);

  return {
    async consejo(partida, carreras, indice = 0) {
      const plantilla = await base.consejo(partida, carreras, indice);
      const texto = await consultar({
        sistema: SISTEMA_ORIENTADOR,
        usuario: `Contexto de la partida:\n${JSON.stringify(contextoPartida(partida, carreras))}\n\nPide un consejo corto para la Ronda ${partida.ronda}, mirando la mano y el último resultado.`,
      });
      if (!texto) return plantilla;
      return consejoSchema.parse({ ...plantilla, texto: recortar(texto, 700) });
    },

    async responder(partida, mensaje, carreras) {
      const plantilla = await base.responder(partida, mensaje, carreras);
      const texto = await consultar({
        sistema: SISTEMA_ORIENTADOR,
        usuario: `Contexto de la partida:\n${JSON.stringify(contextoPartida(partida, carreras))}\n\nMensaje del estudiante: ${mensaje}`,
      });
      if (!texto) return plantilla;
      return respuestaChatSchema.parse({
        texto: recortar(texto, 900),
        senalesPropuestas: plantilla.senalesPropuestas,
      });
    },

    async evaluarPresiones(partida, carreras) {
      const plantilla = await base.evaluarPresiones(partida, carreras);
      const texto = await consultar({
        sistema: `${SISTEMA_ORIENTADOR}
Cuando se te pide una evaluación, devuelve SOLO un JSON válido con esta forma exacta:
{"puntajeAutonomia": 0-100, "nivelPresion": "baja"|"media"|"alta", "lectura": "2 frases", "recomendaciones": ["máximo 4 acciones concretas"]}
El puntaje mide autonomía: 100 = sin presiones confirmadas. No uses el puntaje para juzgar al estudiante ni para cambiar resultados del juego.`,
        usuario: `Evalúa el contexto de presiones/prejuicios de esta partida:\n${JSON.stringify(contextoPartida(partida, carreras))}`,
        json: true,
        temperatura: 0.2,
      });
      if (!texto) return plantilla;
      try {
        const crudo = JSON.parse(texto) as unknown;
        const valor = evaluacionLlmSchema.parse(crudo);
        const puntaje = Math.max(0, Math.min(100, valor.puntajeAutonomia));
        return evaluacionSchema.parse({
          ...valor,
          puntajeAutonomia: puntaje,
          nivelPresion: nivelSegunPuntaje(puntaje),
          origen: 'agente',
        });
      } catch {
        return plantilla;
      }
    },

    async responderInforme(partida, mensaje, carreras) {
      const plantilla = await base.responderInforme(partida, mensaje, carreras);
      const texto = await consultar({
        sistema: `${SISTEMA_ORIENTADOR}
Estás en el informe final. Conoces las tres rutas, los resultados de las rondas y la evaluación de presiones: habla de la decisión final del estudiante, de por qué esas rutas le encajan y de cómo conversarlo con su familia.
Ayuda al estudiante a entender lo que obtuvo; no prometas becas ni resultados.`,
        usuario: `Contexto del informe:\n${JSON.stringify(contextoPartida(partida, carreras))}\n\nPregunta del estudiante: ${mensaje}`,
      });
      if (!texto) return plantilla;
      return respuestaChatSchema.parse({ texto: recortar(texto, 900), senalesPropuestas: [] });
    },
  };
}
