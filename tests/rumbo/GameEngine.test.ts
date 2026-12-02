import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AreaVisual, Carrera, Perfil } from '../../src/lib/types.ts';
import { GameEngine, accionesValidas } from '../../src/lib/rumbo/GameEngine.ts';
import { RUMBO_CONFIG } from '../../src/lib/rumbo/rumbo.config.ts';
import type { CalcularResultado } from '../../src/lib/rumbo/types.ts';

function carrera(id: string, areaVisual: AreaVisual, area: string, tag: string): Carrera {
  return {
    id,
    nombre: `Carrera ${id}`,
    tipo: 'Carrera universitaria',
    area,
    duracion_anios: 4,
    pension_min: 1000,
    pension_max: 2000,
    requisitos: [],
    cursos_relacionados: [],
    intereses_afines: [tag],
    salidas_laborales: [],
    area_visual: areaVisual,
    asset: `${id}.svg`,
    color: '#123456',
  };
}

const CARRERAS: Carrera[] = [
  ...[1, 2, 3, 4].map((n) => carrera(`C0${n}`, 'tecnologia', 'Tecnología', 'programacion')),
  ...[5, 6, 7, 8].map((n) => carrera(`C0${n}`, 'salud', 'Salud', 'cuidar')),
  ...[9, 10, 11, 12].map((n) =>
    carrera(`C${n}`, 'servicios', 'Servicios', 'turismo')),
];

const PERFIL: Perfil = {
  id: 'P01',
  nombre: 'Perfil de prueba',
  edad: 17,
  grado: '5to secundaria',
  ciudad: 'Arequipa',
  notas: {},
  intereses: ['programacion', 'tecnologia', 'datos'],
  fortalezas: [],
  preferencia: 'corta',
  presupuesto: 2000,
  preocupacion: '',
};

/** Calculador ficticio: la Fase 2 lo sustituye por fichas × multiplicador. */
const calcular: CalcularResultado = ({ ronda, partida, config }) => {
  const activas = partida.mano.filter((carta) => carta.estado === 'activa');
  return {
    ronda,
    meta: config.metas[ronda],
    score: config.metas[ronda],
    alcanzo: true,
    combos: [],
    porCarta: activas.map((carta) => ({
      carreraId: carta.carreraId,
      fichas: Number(carta.carreraId.replace('C', '')) * ronda,
      detalle: 'fichas de prueba',
      combos: [],
    })),
    sugerenciaSoltar: '',
  };
};

function motor(calculador: CalcularResultado = calcular): GameEngine {
  return new GameEngine({ carreras: CARRERAS, calcularResultado: calculador });
}

test('reparto determinista: 3 cartas afines + 2 de exploración', () => {
  const partida = motor().crearPartida(PERFIL, 'semilla-fija');
  assert.equal(partida.mano.length, RUMBO_CONFIG.manoInicial);
  assert.deepEqual(
    partida.mano.slice(0, 3).map((carta) => carta.carreraId),
    ['C01', 'C02', 'C03'],
  );
  assert.ok(
    partida.mano
      .slice(3)
      .every((carta) => Number(carta.carreraId.slice(1)) >= 5),
  );
  assert.ok(partida.mano.every((carta) => carta.origen === 'inicial' && carta.estado === 'activa'));
  assert.equal(partida.mazo.length, CARRERAS.length - RUMBO_CONFIG.manoInicial);
  assert.equal(partida.fase, 'R1_AJUSTE');
});

test('las cartas conservadas en el swipe abren la mano y el reparto rellena el resto', () => {
  const engine = motor();
  const conservadas = ['C08', 'C11'];
  const partida = engine.crearPartida(PERFIL, 'semilla-swipe', conservadas);
  assert.deepEqual(
    partida.mano.slice(0, 2).map((carta) => carta.carreraId),
    conservadas,
  );
  assert.equal(partida.mano.length, RUMBO_CONFIG.manoInicial);
  assert.equal(new Set(partida.mano.map((carta) => carta.carreraId)).size, 5);
  assert.ok(conservadas.every((id) => !partida.mazo.includes(id)));

  const llena = engine.crearPartida(
    PERFIL,
    'semilla-swipe',
    ['C01', 'C02', 'C03', 'C04', 'C05', 'C06'],
  );
  assert.deepEqual(
    llena.mano.map((carta) => carta.carreraId),
    ['C01', 'C02', 'C03', 'C04', 'C05'],
  );
});

test('misma semilla produce la misma mano y el mismo mazo', () => {
  const engine = motor();
  const a = engine.crearPartida(PERFIL, 12345);
  const b = engine.crearPartida(PERFIL, 12345);
  assert.deepEqual(a.mano, b.mano);
  assert.deepEqual(a.mazo, b.mazo);
});

test('robar respeta el tope de 7 cartas y es determinista', () => {
  const engine = motor();
  const base = engine.crearPartida(PERFIL, 777);
  let partida = engine.dispatch(base, { tipo: 'ROBAR' });
  const primerRobo = partida.mano.at(-1)?.carreraId;
  partida = engine.dispatch(partida, { tipo: 'ROBAR' });
  assert.equal(partida.mano.length, RUMBO_CONFIG.handBuildMax);
  assert.equal(partida.mazo.length, CARRERAS.length - RUMBO_CONFIG.handBuildMax);
  assert.throws(() => engine.dispatch(partida, { tipo: 'ROBAR' }), /mano en el tope/);

  const repetida = engine.dispatch(engine.dispatch(base, { tipo: 'ROBAR' }), { tipo: 'ROBAR' });
  assert.equal(repetida.mano.at(-2)?.carreraId, primerRobo);
});

test('comodín de descarte devuelve la carta al mazo y puede reponer', () => {
  const engine = motor();
  const base = engine.crearPartida(PERFIL, 99);
  const id = base.mano[0].carreraId;
  const siguiente = engine.dispatch(base, { tipo: 'USAR_COMODIN_DESCARTE', cartaId: id });
  assert.equal(siguiente.mano.length, base.mano.length - 1);
  assert.equal(siguiente.mazo.length, base.mazo.length + 1);
  assert.equal(siguiente.mazo.at(-1), id);
  assert.equal(siguiente.comodines.descarte, 1);

  const conReposicion = engine.dispatch(base, {
    tipo: 'USAR_COMODIN_DESCARTE',
    cartaId: id,
    reponer: true,
  });
  assert.equal(conReposicion.mano.length, base.mano.length);
  assert.equal(conReposicion.comodines.descarte, 1);
});

test('comodín de catálogo incorpora la carta elegida exacta', () => {
  const engine = motor();
  const base = engine.crearPartida(PERFIL, 55);
  const elegida = CARRERAS.find((carrera) => !base.mano.some((carta) => carta.carreraId === carrera.id));
  assert.ok(elegida);
  const siguiente = engine.dispatch(base, {
    tipo: 'USAR_COMODIN_CATALOGO',
    carreraId: elegida.id,
  });
  assert.equal(siguiente.mano.at(-1)?.carreraId, elegida.id);
  assert.equal(siguiente.mano.at(-1)?.origen, 'comodin_catalogo');
  assert.equal(siguiente.mazo.includes(elegida.id), false);
  assert.equal(siguiente.comodines.catalogo, 1);
});

test('R1 marca banca por encima de 5 cartas y calcula la sugerencia', () => {
  const engine = motor();
  let partida = engine.crearPartida(PERFIL, 123);
  partida = engine.dispatch(partida, { tipo: 'ROBAR' });
  partida = engine.dispatch(partida, { tipo: 'ROBAR' });
  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  assert.deepEqual(
    partida.mano.map((carta) => carta.estado),
    ['activa', 'activa', 'activa', 'activa', 'activa', 'banca', 'banca'],
  );
  assert.equal(partida.fase, 'R1_RESULTADO');
  assert.equal(partida.resultados.at(-1)?.meta, RUMBO_CONFIG.metas[1]);
  assert.equal(partida.resultados.at(-1)?.sugerenciaSoltar, 'C01');
});

test('soltar, conservar y avanzar marcan lastre en R2/R3', () => {
  const engine = motor();
  let partida = engine.crearPartida(PERFIL, 2024);
  partida = engine.dispatch(partida, { tipo: 'ROBAR' });
  partida = engine.dispatch(partida, { tipo: 'ROBAR' });
  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  assert.equal(partida.fase, 'R1_SOLTAR');
  const mazoAntes = partida.mazo.length;
  partida = engine.dispatch(partida, { tipo: 'SOLTAR', cartaId: 'C01' });
  assert.equal(partida.mano.length, 6);
  assert.equal(partida.mazo.length, mazoAntes + 1);
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  assert.equal(partida.ronda, 2);
  assert.equal(partida.fase, 'R2_AJUSTE');
  assert.deepEqual(
    partida.mano.map((carta) => carta.estado),
    ['activa', 'activa', 'activa', 'activa', 'lastre', 'lastre'],
  );

  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  const sugerida = partida.resultados.at(-1)?.sugerenciaSoltar ?? '';
  assert.ok(sugerida);
  partida = engine.dispatch(partida, { tipo: 'CONSERVAR', cartaId: sugerida });
  assert.ok(partida.conservadas.includes(sugerida));
  assert.equal(partida.mano.find((carta) => carta.carreraId === sugerida)?.estado, 'lastre');
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  assert.equal(partida.ronda, 3);
  assert.equal(partida.mano.find((carta) => carta.carreraId === sugerida)?.estado, 'lastre');
});

test('fallar una meta no bloquea la partida y queda marcado', () => {
  const calculadorQueFalla: CalcularResultado = (contexto) => ({
    ...calcular(contexto),
    score: contexto.config.metas[contexto.ronda] - 1,
    alcanzo: false,
  });
  const engine = motor(calculadorQueFalla);
  let partida = engine.crearPartida(PERFIL, 8);
  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  assert.equal(partida.resultados.at(-1)?.alcanzo, false);
  assert.deepEqual(partida.metasNoAlcanzadas, [1]);
  assert.doesNotThrow(() => engine.dispatch(partida, { tipo: 'SIGUIENTE' }));
  assert.equal(RUMBO_CONFIG.failPolicy, 'continue_with_flag');
});

test('Carta IA: 5 consejos por ronda, chat siempre disponible, señales cerradas', () => {
  const engine = motor();
  let partida = engine.crearPartida(PERFIL, 31);
  for (let i = 0; i < RUMBO_CONFIG.comodines.consejoIA; i += 1) {
    partida = engine.dispatch(partida, { tipo: 'PEDIR_CONSEJO' });
  }
  assert.equal(partida.consejosPorRonda[1], 5);
  assert.throws(() => engine.dispatch(partida, { tipo: 'PEDIR_CONSEJO' }), /5 consejos/);

  for (let i = 0; i < 12; i += 1) {
    partida = engine.dispatch(partida, { tipo: 'ENVIAR_CHAT', mensaje: `Mensaje ${i + 1}` });
  }
  assert.equal(
    partida.mensajesChat.filter((mensaje) => mensaje.autor === 'jugador').length,
    12,
  );
  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  assert.ok(accionesValidas(partida).includes('ENVIAR_CHAT'));
  partida = engine.dispatch(partida, { tipo: 'ENVIAR_CHAT', mensaje: 'También en el resultado' });
  assert.equal(partida.mensajesChat.at(-1)?.autor, 'jugador');

  const resultadoAntes = partida.resultados;
  partida = engine.dispatch(partida, {
    tipo: 'CONFIRMAR_SENALES',
    ids: ['decision_propia'],
  });
  assert.deepEqual(partida.senalesConfirmadas, ['decision_propia']);
  assert.equal(partida.resultados, resultadoAntes);
  assert.throws(
    () =>
      engine.dispatch(partida, {
        tipo: 'CONFIRMAR_SENALES',
        ids: ['senal_inventada' as never],
      }),
    /catálogo cerrado/,
  );
});

test('siempre existe una acción válida en todas las fases', () => {
  const engine = motor();
  const base = engine.crearPartida(PERFIL, 10);
  const fases = [
    'R1_AJUSTE',
    'R1_RESULTADO',
    'R1_SOLTAR',
    'R2_AJUSTE',
    'R2_RESULTADO',
    'R2_SOLTAR',
    'R3_AJUSTE',
    'R3_RESULTADO',
    'REPORTE',
  ] as const;
  for (const fase of fases) {
    const estado = { ...base, fase, mazo: [], comodines: { ...base.comodines, descarte: 0, catalogo: 0 } };
    assert.ok(accionesValidas(estado).length > 0, `Sin acción válida en ${fase}`);
  }
  assert.throws(() => engine.dispatch({ ...base, fase: 'R1_RESULTADO' }, { tipo: 'JUGAR_RONDA' }));
});

test('reordenar cambia el orden que puntúa', () => {
  const engine = motor();
  const base = engine.crearPartida(PERFIL, 77);
  const primerId = base.mano[0].carreraId;
  const reordenada = engine.dispatch(base, {
    tipo: 'REORDENAR',
    cartaId: primerId,
    indiceDestino: 4,
  });
  assert.equal(reordenada.mano[4].carreraId, primerId);
});

function hastaReporte(engine: GameEngine, semilla: number, conservar = false) {
  let partida = engine.crearPartida(PERFIL, semilla);
  for (const ronda of [1, 2, 3]) {
    partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
    partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
    if (ronda < 3) {
      const id = partida.mano[0].carreraId;
      partida = engine.dispatch(
        partida,
        conservar ? { tipo: 'CONSERVAR', cartaId: id } : { tipo: 'SOLTAR', cartaId: id },
      );
      partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
    }
  }
  return partida;
}

test('no se puede avanzar de ronda sin soltar o conservar', () => {
  const engine = motor();
  let partida = engine.crearPartida(PERFIL, 123);
  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  assert.equal(partida.fase, 'R1_SOLTAR');
  assert.throws(() => engine.dispatch(partida, { tipo: 'SIGUIENTE' }), /Decide si soltar/);
  const decidida = engine.dispatch(partida, { tipo: 'CONSERVAR', cartaId: partida.mano[0].carreraId });
  assert.throws(
    () => engine.dispatch(decidida, { tipo: 'SOLTAR', cartaId: partida.mano[1].carreraId }),
    /ya registraste tu decisión/,
  );
  assert.equal(engine.dispatch(decidida, { tipo: 'SIGUIENTE' }).ronda, 2);
});

test('partida cerrada y señales fuera de fase lanzan error', () => {
  const engine = motor();
  const reporte = hastaReporte(engine, 314);
  assert.equal(reporte.fase, 'REPORTE');
  assert.throws(
    () => engine.dispatch(reporte, { tipo: 'CONFIRMAR_SENALES', ids: ['decision_propia'] }),
    /ajuste o el resultado/,
  );
  const cerrada = engine.dispatch(reporte, { tipo: 'CERRAR' });
  assert.equal(cerrada.cerrada, true);
  assert.throws(() => engine.dispatch(cerrada, { tipo: 'CERRAR' }), /ya está cerrada/);
  assert.deepEqual(accionesValidas(cerrada), []);
});

test('chat y consejo no cambian la carta robada (PRNG separado)', () => {
  const engine = motor();
  const limpia = engine.crearPartida(PERFIL, 4242);
  const conChat = engine.dispatch(engine.dispatch(engine.crearPartida(PERFIL, 4242), {
    tipo: 'ENVIAR_CHAT',
    mensaje: 'hola',
  }), { tipo: 'PEDIR_CONSEJO' });
  assert.equal(
    engine.dispatch(limpia, { tipo: 'ROBAR' }).mano.at(-1)?.carreraId,
    engine.dispatch(conChat, { tipo: 'ROBAR' }).mano.at(-1)?.carreraId,
  );
  assert.throws(
    () => engine.dispatch(limpia, { tipo: 'ENVIAR_CHAT', mensaje: 'x'.repeat(501) }),
    /500 caracteres/,
  );
});

test('finales son 3 incluso si el jugador conserva cartas en dos rondas', () => {
  const engine = motor();
  const reporte = hastaReporte(engine, 123, true);
  assert.equal(reporte.finales.length, 3);
  assert.equal(new Set(reporte.finales).size, 3);
  assert.ok(reporte.finales.every((id) => reporte.mano.some((carta) => carta.carreraId === id)));
});

test('reordenar no recupera un slot activo para una carta conservada', () => {
  const engine = motor();
  let partida = engine.crearPartida(PERFIL, 777);
  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  const conservada = partida.mano[0].carreraId;
  partida = engine.dispatch(partida, { tipo: 'CONSERVAR', cartaId: conservada });
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  const activasAntes = partida.mano.filter((carta) => carta.estado === 'activa').length;
  const indice = partida.mano.findIndex((carta) => carta.carreraId === conservada);
  partida = engine.dispatch(partida, {
    tipo: 'REORDENAR',
    cartaId: conservada,
    indiceDestino: partida.mano.length - 1,
  });
  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  assert.equal(partida.mano.filter((carta) => carta.estado === 'activa').length, activasAntes);
  assert.equal(partida.mano.find((carta) => carta.carreraId === conservada)?.estado, 'lastre');
  assert.notEqual(indice, -1);
});

test('R2/R3 limitan nuevas cartas al tope de la ronda', () => {
  const engine = motor();
  let partida = engine.crearPartida(PERFIL, 900);
  partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  partida = engine.dispatch(partida, { tipo: 'CONSERVAR', cartaId: partida.mano[0].carreraId });
  partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
  assert.equal(partida.ronda, 2);
  assert.equal(partida.mano.length, 5);
  assert.throws(() => engine.dispatch(partida, { tipo: 'ROBAR' }), /mano en el tope/);
  assert.throws(
    () => engine.dispatch(partida, { tipo: 'USAR_COMODIN_CATALOGO', carreraId: CARRERAS[11].id }),
    /mano en el tope/,
  );
  const sinReponer = engine.dispatch(
    engine.dispatch(partida, {
      tipo: 'USAR_COMODIN_DESCARTE',
      cartaId: partida.mano[0].carreraId,
      reponer: true,
    }),
    { tipo: 'JUGAR_RONDA' },
  );
  assert.equal(sinReponer.mano.length, 4);
});

test('accionesValidas coincide con los guard del motor', () => {
  const engine = motor();
  let partida = engine.crearPartida(PERFIL, 808);
  for (let i = 0; i < 5; i += 1) {
    partida = engine.dispatch(partida, { tipo: 'PEDIR_CONSEJO' });
  }
  assert.ok(!accionesValidas(partida).includes('PEDIR_CONSEJO'));
  for (let i = 0; i < 12; i += 1) {
    partida = engine.dispatch(partida, { tipo: 'ENVIAR_CHAT', mensaje: `Hola ${i}` });
  }
  assert.ok(accionesValidas(partida).includes('ENVIAR_CHAT'));
  assert.ok(accionesValidas(partida).includes('CONFIRMAR_SENALES'));
  assert.ok(accionesValidas(partida).includes('JUGAR_RONDA'));
});
