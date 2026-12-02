/**
 * Diagnóstico temporal: ¿cómo rinde una partida jugada "como estudiante"?
 * - El estudiante conserva las cartas que le atraen (afinidad de intereses).
 * - No reordena ni usa la IA: juega la mano tal cual, con algún descarte.
 * También mide la distribución del desglose /12 del catálogo por perfil.
 */
import type { Carrera, Desglose, Perfil } from '../src/lib/types.ts';
import { calcularDesglose } from '../src/lib/engine/score.ts';
import { GameEngine } from '../src/lib/rumbo/GameEngine.ts';
import { crearCalculadorRumbo } from '../src/lib/rumbo/puntaje.ts';
import { RUMBO_CONFIG } from '../src/lib/rumbo/rumbo.config.ts';
import type { PartidaRumbo, Ronda } from '../src/lib/rumbo/types.ts';
import { cargarDatosRumbo } from '../backend/datos.ts';

const datos = cargarDatosRumbo();
const rondas: Ronda[] = [1, 2, 3];

function desgloses(perfil: Perfil): Map<string, Desglose> {
  return new Map(datos.carreras.map((c) => [c.id, calcularDesglose(c, perfil)]));
}

function engine(perfil: Perfil): GameEngine {
  const mapa = desgloses(perfil);
  const calcular = crearCalculadorRumbo({
    desglose: (carrera: Carrera) => mapa.get(carrera.id)!,
  });
  return new GameEngine({ carreras: datos.carreras, calcularResultado: calcular });
}

// Mano "de estudiante": ve el mazo completo en el swipe y conserva las
// primeras 5 cartas que le atraen (interés o área), sin mirar presupuesto.
function manoEstudiante(perfil: Perfil, semilla: number): string[] {
  const mapa = desgloses(perfil);
  let estado = semilla >>> 0;
  const azar = () => {
    estado = (estado * 1664525 + 1013904223) >>> 0;
    return estado / 0x1_0000_0000;
  };
  const mazo = [...datos.carreras]
    .map((c) => ({ c, r: azar() }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.c);
  const atraen = mazo.filter((c) => {
    const d = mapa.get(c.id)!;
    return d.intereses >= 2.5 || d.detalle.areaCoincide;
  });
  const mano = [...atraen, ...mazo.filter((c) => !atraen.includes(c))].slice(0, 5);
  return mano.map((c) => c.id);
}

function jugar(perfil: Perfil, semilla: number): PartidaRumbo {
  const motor = engine(perfil);
  let partida = motor.crearPartida(perfil, semilla, manoEstudiante(perfil, semilla));
  let guarda = 0;
  while (partida.fase !== 'REPORTE' && guarda < 100) {
    guarda += 1;
    if (partida.fase.endsWith('_AJUSTE')) {
      // Un estudiante curioso roba hasta el tope de la ronda antes de jugar.
      while (
        partida.mano.length < RUMBO_CONFIG.topeManoPorRonda[partida.ronda] &&
        partida.mazo.length > 0
      ) {
        partida = motor.dispatch(partida, { tipo: 'ROBAR' });
      }
      partida = motor.dispatch(partida, { tipo: 'JUGAR_RONDA' });
    } else if (partida.fase.endsWith('_RESULTADO')) {
      partida = motor.dispatch(partida, { tipo: 'SIGUIENTE' });
    } else if (partida.fase.endsWith('_SOLTAR')) {
      if (partida.resueltaSoltar[partida.ronda]) {
        partida = motor.dispatch(partida, { tipo: 'SIGUIENTE' });
      } else {
        const sugerida = partida.resultados.at(-1)!.sugerenciaSoltar;
        partida = motor.dispatch(partida, { tipo: 'SOLTAR', cartaId: sugerida });
      }
    } else {
      break;
    }
  }
  return partida;
}

const N = 200;
let totalRondas = 0;
let verdes = 0;
const porPerfil = new Map<string, { ok: number; total: number }>();
const scores: Record<Ronda, number[]> = { 1: [], 2: [], 3: [] };

for (const perfil of datos.perfiles) {
  for (let i = 0; i < N; i += 1) {
    const partida = jugar(perfil, 1000 + i * 37);
    for (const r of partida.resultados) {
      scores[r.ronda].push(r.score);
      totalRondas += 1;
      if (r.alcanzo) verdes += 1;
      const m = porPerfil.get(perfil.id) ?? { ok: 0, total: 0 };
      m.total += 1;
      if (r.alcanzo) m.ok += 1;
      porPerfil.set(perfil.id, m);
    }
  }
}

console.log('=== Estudiante (afinidad, sin comodines) ===');
console.log(`Rondas verdes: ${verdes}/${totalRondas} = ${((verdes / totalRondas) * 100).toFixed(1)} %`);
for (const [id, m] of porPerfil) {
  console.log(`  ${id}: ${((m.ok / m.total) * 100).toFixed(0)} %`);
}

console.log('\n=== Distribución del desglose /12 por perfil ===');
for (const perfil of datos.perfiles) {
  const totales = datos.carreras.map((c) => calcularDesglose(c, perfil).total).sort((a, b) => a - b);
  const pct = (p: number) => totales[Math.floor(p * (totales.length - 1))].toFixed(1);
  const medios = totales.filter((t) => t >= 6 && t < 9).length / totales.length;
  const altos = totales.filter((t) => t >= 9).length / totales.length;
  console.log(
    `${perfil.id}: p10 ${pct(0.1)} · p50 ${pct(0.5)} · p90 ${pct(0.9)} · medias(6-9) ${(medios * 100).toFixed(0)} % · altas(9+) ${(altos * 100).toFixed(0)} %`,
  );
}

console.log('\n=== Score del estudiante por ronda (p10/p25/p50/p75/p90) ===');
for (const r of rondas) {
  const v = [...scores[r]].sort((a, b) => a - b);
  const q = (p: number) => v[Math.floor(p * (v.length - 1))];
  console.log(
    `R${r}: ${q(0.1)} / ${q(0.25)} / ${q(0.5)} / ${q(0.75)} / ${q(0.9)}`,
  );
}

console.log('\n=== Aprobación según meta candidata ===');
for (const r of rondas) {
  const v = scores[r];
  const fila = [30, 35, 40, 45, 50, 55, 58, 60, 65, 70, 75, 80, 85, 90, 95, 100].map(
    (meta) => `${meta}:${((v.filter((x) => x >= meta).length / v.length) * 100).toFixed(0)}%`,
  );
  console.log(`R${r} ${fila.join(' ')}`);
}

console.log('\n=== Metas actuales ===', RUMBO_CONFIG.metas);

console.log('\n=== R1 por perfil (p10/p50/p90 y % con score 0) ===');
for (const perfil of datos.perfiles) {
  const vals: number[] = [];
  for (let i = 0; i < 60; i += 1) {
    const p = jugar(perfil, 1000 + i * 37);
    vals.push(p.resultados[0]?.score ?? 0);
  }
  const v = vals.sort((a, b) => a - b);
  const q = (x: number) => v[Math.floor(x * (v.length - 1))];
  const ceros = v.filter((x) => x === 0).length / v.length;
  console.log(`${perfil.id}: ${q(0.1)} / ${q(0.5)} / ${q(0.9)} · ceros ${(ceros * 100).toFixed(0)} %`);
}
