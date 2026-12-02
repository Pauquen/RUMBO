import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AreaVisual, Carrera, CarreraTipo, Desglose, Perfil } from '../../src/lib/types.ts';
import { GameEngine } from '../../src/lib/rumbo/GameEngine.ts';
import { calcularResultadoRumbo, crearCalculadorRumbo } from '../../src/lib/rumbo/puntaje.ts';
import type { ProveedorDesglose } from '../../src/lib/rumbo/puntaje.ts';
import { RUMBO_CONFIG, conConfig } from '../../src/lib/rumbo/rumbo.config.ts';
import type { CartaEnMano, PartidaRumbo, Ronda, SenalContexto } from '../../src/lib/rumbo/types.ts';

interface Valores {
  int: number;
  pres: number;
  acad: number;
  pref: number;
  area: AreaVisual;
  tipo: CarreraTipo;
}

const VALORES: Record<string, Valores> = {
  C01: { int: 4, pres: 3, acad: 3, pref: 2, area: 'tecnologia', tipo: 'Programa técnico' },
  C02: { int: 4, pres: 2, acad: 1, pref: 1, area: 'tecnologia', tipo: 'Carrera universitaria' },
  C03: { int: 2, pres: 2, acad: 2, pref: 1, area: 'salud', tipo: 'Carrera universitaria' },
  C04: { int: 0, pres: 1, acad: 1, pref: 0, area: 'servicios', tipo: 'Programa técnico' },
  C05: { int: 4, pres: 3, acad: 3, pref: 2, area: 'tecnologia', tipo: 'Programa técnico' },
};

const CARRERAS: Carrera[] = Object.entries(VALORES).map(([id, valores]) => ({
  id,
  nombre: `Carrera ${id}`,
  tipo: valores.tipo,
  area: valores.area,
  duracion_anios: 4,
  pension_min: 1000,
  pension_max: 2000,
  requisitos: [],
  cursos_relacionados: [],
  intereses_afines: ['programacion'],
  salidas_laborales: [],
  area_visual: valores.area,
  asset: `${id}.svg`,
  color: '#123456',
}));

const PERFIL: Perfil = {
  id: 'P02',
  nombre: 'Perfil de tabla',
  edad: 17,
  grado: '5to secundaria',
  ciudad: 'Arequipa',
  notas: {},
  intereses: ['programacion', 'tecnologia'],
  fortalezas: [],
  preferencia: 'corta',
  presupuesto: 2000,
  preocupacion: '',
};

const desgloseDeTabla: ProveedorDesglose = (carrera) => {
  const valores = VALORES[carrera.id];
  const detalle: Desglose['detalle'] = {
    interesesCoincidentes: [],
    areaCoincide: false,
    macroAreaCoincide: false,
    cursos: [],
    cursosRefuerzo: [],
    cursosIgnorados: [],
    brecha: 0,
    esPublica: false,
    preferenciaRegla: 'tabla',
    preferenciaTipo: 'abierta',
  };
  return {
    intereses: valores.int,
    academico: valores.acad,
    presupuesto: valores.pres,
    preferencia: valores.pref,
    total: valores.int + valores.acad + valores.pres + valores.pref,
    alertas: [],
    etiquetas: [],
    detalle,
  };
};

function partidaCon(
  ids: string[],
  ronda: Ronda,
  estados: CartaEnMano['estado'][] = [],
  senales: SenalContexto[] = [],
): PartidaRumbo {
  const base = new GameEngine({
    carreras: CARRERAS,
    calcularResultado: crearCalculadorRumbo({ desglose: desgloseDeTabla }),
  }).crearPartida(PERFIL, 1234);
  return {
    ...base,
    ronda,
    fase: `R${ronda}_AJUSTE`,
    mano: ids.map((carreraId, indice) => ({
      carreraId,
      estado: estados[indice] ?? 'activa',
      origen: 'inicial' as const,
    })),
    senalesConfirmadas: senales,
  };
}

function calcular(partida: PartidaRumbo, config = RUMBO_CONFIG) {
  return crearCalculadorRumbo({ desglose: desgloseDeTabla })({
    ronda: partida.ronda,
    partida,
    carreras: CARRERAS,
    config,
  });
}

test('tabla R1: fichas por interés y combos vocacionales', () => {
  const resultado = calcular(partidaCon(['C01', 'C02', 'C03'], 1));
  assert.deepEqual(
    resultado.porCarta.map((carta) => carta.fichas),
    [10, 10, 5],
  );
  assert.deepEqual(
    resultado.combos.map((combo) => combo.id),
    ['misma-pasion', 'puente'],
  );
  assert.equal(resultado.score, 35);
  assert.equal(resultado.alcanzo, resultado.score >= RUMBO_CONFIG.metas[1]);
});

test('tabla R2: presupuesto pesa más y el doble cumplimiento suma fichas planas', () => {
  const resultado = calcular(partidaCon(['C01', 'C02', 'C03', 'C04'], 2));
  assert.deepEqual(
    resultado.porCarta.map((carta) => carta.fichas),
    [15, 12, 9, 3],
  );
  assert.deepEqual(
    resultado.combos.map((combo) => combo.id),
    ['doble-cumplimiento-C01'],
  );
  // (15 + 12 + 9 + 3) + bono 5 × escala 1.5 = 46.5; sin "mano viable" (C04 tiene P_pres 1).
  assert.equal(resultado.score, 46.5);
});

test('tabla R3: contexto, triple cumplimiento y decisión propia confirmada', () => {
  const sinSenal = calcular(partidaCon(['C01', 'C02', 'C04'], 3));
  assert.deepEqual(
    sinSenal.porCarta.map((carta) => carta.fichas),
    [20, 13.2, 3.6],
  );
  assert.deepEqual(
    sinSenal.combos.map((combo) => combo.id),
    ['triple-cumplimiento-C01', 'mano-equilibrada'],
  );
  // (20 + 13.2 + 3.6 + bono 8 × escala 2) × (1 + 0.20) = 63.4.
  assert.equal(sinSenal.score, 63.4);
  assert.ok(!sinSenal.combos.some((combo) => combo.id === 'decision-propia'));

  const conSenal = calcular(partidaCon(['C01', 'C02', 'C04'], 3, [], ['decision_propia']));
  // 52.8 × (1 + 0.20 + 0.20) = 73.9.
  assert.equal(conSenal.score, 73.9);
  assert.ok(conSenal.combos.some((combo) => combo.id === 'decision-propia'));
});

test('banca no puntúa ni penaliza; lastre reduce fichas y no entra en combos', () => {
  const conBanca = calcular(partidaCon(['C01', 'C02', 'C03', 'C05'], 1, ['activa', 'activa', 'activa', 'banca']));
  assert.equal(conBanca.score, 35);
  assert.equal(conBanca.porCarta.at(-1)?.fichas, 0);

  const conLastre = calcular(
    partidaCon(['C01', 'C02', 'C03', 'C05'], 2, ['activa', 'activa', 'activa', 'lastre']),
  );
  assert.deepEqual(
    conLastre.porCarta.map((carta) => carta.fichas),
    [15, 12, 9, 3.8],
  );
  assert.equal(conLastre.combos.filter((combo) => combo.bonoPlano !== undefined).length, 1);
  assert.ok(conLastre.combos.some((combo) => combo.id === 'mano-viable'));
  // (15 + 12 + 9 + 3.8 + bono 7.5) × (1 + 0.30) = 61.5.
  assert.equal(conLastre.score, 61.5);
});

test('modo restar descuenta puntos fijos por lastre', () => {
  const config = conConfig({ penalizacion: { modo: 'restar', factor: 0.25, resta: 5 } });
  const resultado = calcular(
    partidaCon(['C01', 'C02', 'C03', 'C05'], 2, ['activa', 'activa', 'activa', 'lastre']),
    config,
  );
  assert.equal(resultado.porCarta.at(-1)?.fichas, 15);
  // (15 + 12 + 9 + 15 + bono 7.5) × (1 + 0.30) − 5 = 71.1.
  assert.equal(resultado.score, 71.1);
});

test('integración con GameEngine: tres rondas y determinismo por semilla', () => {
  const jugar = (semilla: number) => {
    const engine = new GameEngine({ carreras: CARRERAS, calcularResultado: calcularResultadoRumbo });
    let partida = engine.crearPartida(PERFIL, semilla);
    for (const ronda of [1, 2, 3]) {
      partida = engine.dispatch(partida, { tipo: 'JUGAR_RONDA' });
      partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
      if (ronda < 3) {
        partida = engine.dispatch(partida, { tipo: 'SOLTAR', cartaId: partida.mano[0].carreraId });
        partida = engine.dispatch(partida, { tipo: 'SIGUIENTE' });
      }
    }
    return partida;
  };
  const a = jugar(999);
  const b = jugar(999);
  assert.equal(a.resultados.length, 3);
  assert.deepEqual(
    a.resultados.map((resultado) => resultado.score),
    b.resultados.map((resultado) => resultado.score),
  );
  assert.ok(a.resultados.every((resultado) => resultado.porCarta.length > 0));
  assert.equal(a.fase, 'REPORTE');
});
