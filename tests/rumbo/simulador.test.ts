import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, RONDAS, cargarDatos, formatear, simular } from '../../scripts/simulate.ts';
import { conConfig } from '../../src/lib/rumbo/rumbo.config.ts';

const datos = cargarDatos();
const opciones = { n: 3, semillaBase: 424242, datos };

test('el simulador es determinista para la misma semilla y configuración', () => {
  const a = simular(opciones);
  const b = simular(opciones);
  assert.deepEqual(a, b);
  assert.deepEqual(a.bots, [...BOTS]);
  assert.equal(a.metricas.length, 3);
  assert.ok(a.metricas.every((item) => item.partidas === datos.perfiles.length * opciones.n));
});

test('las métricas están acotadas y responden a la meta', () => {
  const resultado = simular(opciones);
  for (const item of resultado.metricas) {
    for (const ronda of RONDAS) {
      assert.ok(item.aprobacion[ronda] >= 0 && item.aprobacion[ronda] <= 1);
      assert.ok(item.scoreMedio[ronda] >= 0);
      assert.ok(item.cuantiles[ronda].p10 <= item.cuantiles[ronda].p50);
      assert.ok(item.cuantiles[ronda].p50 <= item.cuantiles[ronda].p90);
    }
  }

  const imposible = simular({
    ...opciones,
    config: conConfig({ metas: { 1: 9999, 2: 9999, 3: 9999 } }),
  });
  assert.ok(imposible.metricas.every((item) => RONDAS.every((ronda) => item.aprobacion[ronda] === 0)));

  const siempre = simular({
    ...opciones,
    config: conConfig({ metas: { 1: 0, 2: 0, 3: 0 } }),
  });
  assert.ok(siempre.metricas.every((item) => RONDAS.every((ronda) => item.aprobacion[ronda] === 1)));
});

test('el reporte incluye metas, bots y distribución de score', () => {
  const texto = formatear(simular(opciones));
  assert.match(texto, /Simulación: N=3/);
  assert.match(texto, /\| aleatorio \|/);
  assert.match(texto, /\| voraz \|/);
  assert.match(texto, /\| optimo \|/);
  assert.match(texto, /Distribución de score/);
});
