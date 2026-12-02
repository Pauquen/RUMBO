import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRumboData } from '../src/lib/data/loadData.ts';
import type { CareerIndexEntry } from '../src/lib/data/loadData.ts';
import type { Carrera, Eje, Partida, Perfil } from '../src/lib/types.ts';
import {
  calcularDesglose,
  evaluarAcademico,
  evaluarPresupuesto,
  interesesSinMatch,
  rankingCarreras,
} from '../src/lib/engine/score.ts';
import { evaluarPreferencia } from '../src/lib/engine/preferencias.ts';
import { esViable } from '../src/lib/engine/senales.ts';
import {
  asegurarViabilidad,
  avanzarEje,
  cartaActual,
  cartasEnMano,
  cerrarRuta,
  crearPartida,
  ejeDeFase,
  ejesCompletos,
  elegirParaEje,
  evaluarRuta,
  getCarrera,
  irAEje,
  MAX_MANO,
  registrarPistaIa,
  responderMicro,
  swipe,
  terminarSwipe,
  usarRescate,
} from '../src/lib/engine/game.ts';
import {
  FALLBACK_COMPANION,
  generarPistaCompanion,
  validateCompanionText,
} from '../src/lib/ai/companion.ts';
import { generarReporte } from '../src/lib/engine/report.ts';
import { mapearIntereses } from '../src/lib/ai/mapear.ts';

const root = process.cwd();
const carrerasCsv = readFileSync(join(root, 'src/data/manantial-carreras.csv'), 'utf8');
const perfilesCsv = readFileSync(join(root, 'src/data/manantial-perfiles.csv'), 'utf8');
const index = JSON.parse(
  readFileSync(join(root, 'src/careers-index.json'), 'utf8'),
) as CareerIndexEntry[];

let passed = 0;
let failed = 0;
function assert(condition: unknown, message: string): void {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`  ✗ ${message}`);
  }
}
function section(title: string): void {
  console.log(`\n${title}`);
}
function lanza(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

const loaded = loadRumboData(carrerasCsv, perfilesCsv, index);
if (!loaded.ok) {
  console.error(`No se pudieron cargar los datos: ${loaded.error}`);
  process.exit(1);
}
const { carreras, perfiles, warnings } = loaded.data;
const p08 = perfiles.find((perfil) => perfil.id === 'P08')!;
const p09 = perfiles.find((perfil) => perfil.id === 'P09')!;
const p10 = perfiles.find((perfil) => perfil.id === 'P10')!;

/** Conserva la carta actual hasta llenar la mano o agotar el mazo. */
function descubrirTodo(partida: Partida): Partida {
  let actual = partida;
  let guard = 0;
  while (actual.fase === 'SWIPE' && guard < 60) {
    const id = cartaActual(actual);
    if (!id) break;
    actual = swipe(actual, carreras, id, 'conservar');
    guard += 1;
  }
  return actual;
}

section('Datos');
assert(carreras.length === 40, `Se esperaban 40 carreras y hay ${carreras.length}.`);
assert(perfiles.length === 10, `Se esperaban 10 perfiles y hay ${perfiles.length}.`);
assert(
  carreras.every((carrera) => carrera.asset.endsWith('.svg')),
  'Todas las carreras deben tener un asset SVG.',
);
assert(
  new Set(carreras.map((carrera) => carrera.nombre)).size === 40,
  'Los nombres de carrera deben ser únicos.',
);
assert(
  carreras.every((carrera) => carrera.pension_max >= carrera.pension_min),
  'Pensión máxima >= mínima.',
);
if (warnings.length > 0) console.log(`  ⚠ Avisos de datos: ${warnings.join(' | ')}`);

section('Académico');
const carreraAcademica: Carrera = {
  ...carreras[0],
  cursos_relacionados: ['Matemática', 'Inglés'],
  intereses_afines: [],
};
const perfilAcademico: Perfil = {
  ...p08,
  notas: { ...p08.notas, matematica: 'AD', ingles: 'A' },
};
const academico = evaluarAcademico(carreraAcademica, perfilAcademico);
assert(
  Math.abs(academico.puntaje - 2.625) < 0.0001,
  `El ejemplo académico debe ser 2.625 y fue ${academico.puntaje}.`,
);
assert(
  evaluarAcademico(carreras[0], { ...p09, notas: {} }).puntaje === 1.5,
  'Sin cursos mapeables el académico debe ser neutro (1.5).',
);

section('Presupuesto');
const base = carreras[0];
const conPension = (min: number, max: number): Carrera => ({
  ...base,
  pension_min: min,
  pension_max: max,
});
const conPresupuesto = (presupuesto: number): Perfil => ({ ...p09, presupuesto });
assert(
  evaluarPresupuesto(conPension(1000, 2000), conPresupuesto(1000)).puntaje === 2.5,
  'B = Cmin => 2.5.',
);
assert(
  evaluarPresupuesto(conPension(1000, 2000), conPresupuesto(2000)).puntaje === 3,
  'B = Cmax => 3.0.',
);
const brecha250 = evaluarPresupuesto(conPension(1000, 2000), conPresupuesto(750));
assert(brecha250.puntaje === 1, 'Brecha 250 => 1.0.');
assert(
  brecha250.alertas.some(
    (alerta) => alerta.codigo === 'BRECHA_MODERADA' && alerta.severidad === 'ambar',
  ),
  'Brecha 250 debe generar alerta ámbar.',
);
const brecha251 = evaluarPresupuesto(conPension(1000, 2000), conPresupuesto(749));
assert(brecha251.puntaje === 0, 'Brecha 251 => 0.0.');
assert(
  brecha251.alertas.some(
    (alerta) => alerta.codigo === 'FUERA_PRESUPUESTO' && alerta.texto.includes('S/ 251'),
  ),
  'Brecha 251 debe citar el monto exacto.',
);
const publica = evaluarPresupuesto(conPension(0, 2000), conPresupuesto(1000));
assert(publica.puntaje === 2, 'Pensión 0 con B < Cmax => 2.0.');
assert(
  publica.alertas.some(
    (alerta) =>
      alerta.codigo === 'PUBLICA_EXAMEN' &&
      alerta.texto === 'Opción pública disponible · Requiere examen de admisión',
  ),
  'La etiqueta pública debe ser literal.',
);
const publicaHolgada = evaluarPresupuesto(conPension(0, 2000), conPresupuesto(3000));
assert(publicaHolgada.puntaje === 3, 'B >= Cmax => 3.0 aunque sea pública.');
assert(
  publicaHolgada.alertas.some((alerta) => alerta.codigo === 'PUBLICA_EXAMEN'),
  'La etiqueta pública debe mostrarse aunque el presupuesto alcance.',
);

section('Preferencia');
const tecnico = carreras.find((carrera) => carrera.tipo === 'Programa técnico')!;
const prefUniversidad = evaluarPreferencia(tecnico, { ...p08, preferencia: 'universidad' });
assert(prefUniversidad.puntaje === 0, 'Preferencia universidad vs técnica => 0.');
assert(
  prefUniversidad.alertas.some((alerta) => alerta.codigo === 'PREFERENCIA_CONTRADICE'),
  'La contradicción de preferencia debe alertar.',
);
assert(
  evaluarPreferencia(carreras[0], { ...p08, preferencia: 'universidad' }).puntaje === 2,
  'Preferencia universidad vs universitaria => 2.',
);

section('Rango e idempotencia');
let rangoOk = true;
let idempotente = true;
for (const perfil of perfiles) {
  for (const carrera of carreras) {
    const uno = calcularDesglose(carrera, perfil);
    const dos = calcularDesglose(carrera, perfil);
    if (uno.total < 0 || uno.total > 12) rangoOk = false;
    if (JSON.stringify(uno) !== JSON.stringify(dos)) idempotente = false;
  }
}
assert(rangoOk, 'Todos los puntajes deben estar en [0, 12].');
assert(idempotente, 'El motor debe ser idempotente.');

section('Semilla');
const partidaA = crearPartida(p09, carreras, 20261130);
const partidaB = crearPartida(p09, carreras, 20261130);
const partidaC = crearPartida(p09, carreras, 20261131);
assert(partidaA.schemaVersion === 2, 'La partida debe usar schemaVersion 2.');
assert(
  JSON.stringify(partidaA.mazo) === JSON.stringify(partidaB.mazo),
  'Misma semilla => mismo mazo.',
);
assert(
  JSON.stringify(partidaA.mazo) !== JSON.stringify(partidaC.mazo),
  'Distinta semilla => distinto mazo.',
);

section('Viabilidad');
const carreraPublica = carreras.find((carrera) => carrera.pension_min === 0)!;
const carreraCara = conPension(1000, 2000);
assert(esViable(carreraPublica, p09), 'Una carrera pública siempre es viable.');
assert(
  !esViable(carreraCara, conPresupuesto(750)),
  'Presupuesto insuficiente (banda ajustar) no es viable.',
);
assert(
  esViable(carreraCara, conPresupuesto(2000)),
  'Presupuesto holgado (banda entra) es viable.',
);

section('Garantía de viabilidad');
const todasCaras = carreras.map((carrera) => ({ ...carrera, pension_min: 500, pension_max: 1000 }));
const perfilPobre: Perfil = { ...p09, presupuesto: 0 };
const partidaPobre = crearPartida(perfilPobre, todasCaras, 7);
const manoCaras: Partida = {
  ...partidaPobre,
  fase: 'VOCACION',
  mano: todasCaras.slice(0, 3).map((carrera) => carrera.id),
};
const sinSalida = asegurarViabilidad(manoCaras, todasCaras);
assert(
  sinSalida.avisoSeguridad !== null &&
    sinSalida.mano.every((id) => !esViable(getCarrera(todasCaras, id), perfilPobre)),
  'Sin opciones viables debe dejar avisoSeguridad y no inventar una salida.',
);
const conUnaPublica = todasCaras.map((carrera, i) =>
  i === 0 ? { ...carrera, pension_min: 0 } : carrera,
);
const garantizada = asegurarViabilidad(
  { ...manoCaras, mano: conUnaPublica.slice(1, 4).map((carrera) => carrera.id) },
  conUnaPublica,
);
assert(
  garantizada.mano.includes(conUnaPublica[0].id) &&
    garantizada.mano.some((id) => esViable(getCarrera(conUnaPublica, id), perfilPobre)),
  'La garantía debe reemplazar una carta por una salida viable.',
);
assert(garantizada.avisoSeguridad !== null, 'La garantía debe avisar del reemplazo.');

section('Descubre');
let partida = descubrirTodo(partidaA);
assert(partida.fase === 'VOCACION', 'Al llenar la mano debe empezar Vocación.');
assert(partida.mano.length === MAX_MANO, 'La mano inicial debe tener 5 cartas.');
assert(
  partida.mano.some((id) => esViable(getCarrera(carreras, id), partida.perfil)),
  'La mano debe tener al menos una salida viable.',
);
assert(ejesCompletos(partida) === 0, 'La ruta empieza sin ejes asignados.');
assert(ejeDeFase(partida.fase) === 'vocacion', 'La fase VOCACION corresponde al eje vocación.');

const partidaSwipe = crearPartida(p09, carreras, 4242);
assert(
  lanza(() => terminarSwipe(partidaSwipe, carreras)),
  'No se puede cerrar el swipe con menos de 3 cartas.',
);

section('Arma tu ruta');
const viableId = partida.mano.find((id) =>
  esViable(getCarrera(carreras, id), partida.perfil),
)!;
const otros = partida.mano.filter((id) => id !== viableId);
const vocacionId = otros[0];
const contextoId = otros[1];
partida = elegirParaEje(partida, carreras, 'vocacion', vocacionId);
partida = elegirParaEje(partida, carreras, 'viabilidad', viableId);
assert(partida.elegidas.length === 0, 'Con menos de 3 ejes no hay ruta elegida.');
assert(
  lanza(() => elegirParaEje(partida, carreras, 'contexto', vocacionId)),
  'Una carta ya asignada no puede repetirse en otro eje.',
);
partida = elegirParaEje(partida, carreras, 'contexto', contextoId);
assert(partida.elegidas.length === 3, 'Con 3 ejes distintos la ruta queda armada.');
assert(new Set(partida.elegidas).size === 3, 'Los 3 caminos deben ser distintos.');
assert(ejesCompletos(partida) === 3, 'Los 3 ejes deben estar completos.');

partida = responderMicro(partida, viableId, 'no_se');
assert(
  partida.microRespuestas[viableId] === 'no_se',
  'La micro-pregunta debe guardar la respuesta.',
);
assert(
  lanza(() => responderMicro(partida, 'no-existe', 'si')),
  'La micro-pregunta solo aplica a cartas en mano.',
);

partida = irAEje(partida, 'vocacion');
assert(partida.fase === 'VOCACION', 'irAEje debe volver a Vocación.');
partida = avanzarEje(partida);
assert(partida.fase === 'VIABILIDAD', 'Vocación completada pasa a Viabilidad.');
partida = avanzarEje(partida);
assert(partida.fase === 'CONTEXTO', 'Viabilidad completada pasa a Contexto.');

section('Comodín IA');
const ejes: Eje[] = ['vocacion', 'viabilidad', 'contexto'];
for (const eje of ejes) {
  const texto = generarPistaCompanion({
    perfil: partida.perfil,
    eje,
    mano: cartasEnMano(partida, carreras),
    elecciones: partida.elecciones,
    carreras,
    turno: partida.mensajesIa.length,
  });
  const validacion = validateCompanionText(texto, carreras);
  assert(validacion.ok, `La pista de ${eje} debe pasar el validador: ${validacion.motivos.join(' | ')}`);
  assert(!/\d/.test(texto), `La pista de ${eje} no debe contener cifras.`);
  assert(
    !texto.toLowerCase().includes('gratis'),
    `La pista de ${eje} no debe decir "gratis".`,
  );
  partida = registrarPistaIa(partida, eje, texto);
}
assert(partida.comodines.ia === 0, 'Tres pistas consumen los 3 usos del comodín IA.');
assert(partida.mensajesIa.length === 3, 'Deben quedar 3 mensajes del comodín IA.');
assert(
  lanza(() => registrarPistaIa(partida, 'contexto', 'otra pista')),
  'No se puede usar el comodín IA una cuarta vez.',
);
for (const eje of ejes) {
  assert(
    validateCompanionText(FALLBACK_COMPANION[eje], carreras).ok,
    `El fallback de ${eje} debe ser seguro.`,
  );
}

section('Validador del comodín');
assert(
  !validateCompanionText('Esta carrera dura 5 años.', carreras).ok,
  'El validador debe rechazar cifras.',
);
assert(
  !validateCompanionText('Puedes estudiar en la UNSA.', carreras).ok,
  'El validador debe rechazar instituciones.',
);
assert(
  !validateCompanionText(`Deberías elegir ${carreras[0].nombre}.`, carreras).ok,
  'El validador debe rechazar recomendaciones directas.',
);
assert(
  !validateCompanionText('Es gratis y queda cerca.', carreras).ok,
  'El validador debe rechazar "gratis".',
);
assert(
  validateCompanionText('Piensa en lo que puedes sostener varios años.', carreras).ok,
  'Una pista indirecta debe ser aceptada.',
);

section('Cierre y ruta');
const evaluacion = evaluarRuta(partida, carreras);
assert(evaluacion.total === 3, 'La evaluación debe contar 3 caminos.');
assert(evaluacion.tieneViable, 'La ruta de prueba debe tener al menos un camino viable.');
const cerrada = cerrarRuta(partida, carreras);
assert(cerrada.fase === 'REPORTE', 'Cerrar la ruta debe abrir el reporte.');
assert(cerrada.elegidas.length === 3, 'El reporte debe recibir 3 caminos.');

section('Rescate / Explorar');
let rescate = descubrirTodo(crearPartida(p09, carreras, 99));
const primera = rescate.mano[0];
rescate = elegirParaEje(rescate, carreras, 'vocacion', primera);
const fueraDeMano = carreras.find((carrera) => !rescate.mano.includes(carrera.id))!;
const trasRescate = usarRescate(rescate, carreras, fueraDeMano.id, primera);
assert(trasRescate.comodines.catalogo === 1, 'El rescate consume 1 de los 2 usos.');
assert(trasRescate.mano.includes(fueraDeMano.id), 'El rescate suma la carta elegida.');
assert(!trasRescate.mano.includes(primera), 'El rescate suelta la carta reemplazada.');
assert(trasRescate.descarte.includes(primera), 'La carta soltada pasa al descarte.');
assert(
  trasRescate.elecciones.vocacion === null,
  'Al reemplazar una carta se limpia el eje que apuntaba a ella.',
);
assert(trasRescate.elegidas.length === 0, 'Sin los 3 ejes no hay ruta elegida.');

const otraFuera = carreras.find(
  (carrera) => !trasRescate.mano.includes(carrera.id) && carrera.id !== fueraDeMano.id,
)!;
const segundoRescate = usarRescate(trasRescate, carreras, otraFuera.id, trasRescate.mano[0]);
assert(segundoRescate.comodines.catalogo === 0, 'El segundo rescate agota los usos.');
assert(
  lanza(() => usarRescate(segundoRescate, carreras, carreras[0].id, segundoRescate.mano[0])),
  'No se puede rescatar una tercera vez.',
);
assert(
  lanza(() => usarRescate(rescate, carreras, rescate.mano[1])),
  'Con la mano llena, el rescate exige elegir qué carta soltar.',
);
assert(
  lanza(() => usarRescate(rescate, carreras, primera, rescate.mano[1])),
  'No se puede rescatar una carta que ya está en la mano.',
);

section('Reporte');
const reporte = generarReporte(cerrada, carreras);
assert(reporte.caminos.length === 3, 'El reporte debe tener 3 caminos.');
assert(
  new Set(reporte.caminos.map((camino) => camino.eje)).size === 3,
  'Cada camino del reporte debe mostrar un eje distinto.',
);
assert(
  reporte.caminos.every((camino) => camino.desglose.total >= 0 && camino.desglose.total <= 12),
  'El puntaje /12 solo se revela en el reporte, dentro de rango.',
);
assert(
  cerrada.elegidas.every((id) => {
    const carrera = getCarrera(carreras, id);
    return reporte.textoWhatsApp.includes(carrera.nombre);
  }),
  'El reporte debe incluir los 3 nombres elegidos.',
);
assert(
  !reporte.textoWhatsApp.toLowerCase().includes('gratis'),
  'El reporte no debe decir "gratis".',
);
assert(
  reporte.textoWhatsApp.includes('Datos del catálogo Rumbo'),
  'El reporte debe citar la fuente Rumbo.',
);
assert(
  reporte.textoWhatsApp.includes('Eje: '),
  'El texto para compartir debe incluir el eje de cada camino.',
);
assert(
  !JSON.stringify(reporte).toLowerCase().includes('manantial'),
  'El reporte no debe conservar el nombre anterior.',
);

section('Etiqueta pública');
const publicas = carreras.filter((carrera) => carrera.pension_min === 0);
const publicasP09 = publicas.filter((carrera) => {
  const desglose = calcularDesglose(carrera, p09);
  return desglose.alertas.some((alerta) => alerta.codigo === 'PUBLICA_EXAMEN');
});
console.log(`  P09: ${publicas.length} carreras públicas; ${publicasP09.length} muestran la etiqueta.`);
assert(publicas.length > 0, 'Debe haber carreras con pensión mínima 0.');
assert(publicasP09.length === publicas.length, 'P09 debe destacar todas las opciones públicas.');
assert(
  publicas.every((carrera) => {
    const alerta = calcularDesglose(carrera, p09).alertas.find(
      (item) => item.codigo === 'PUBLICA_EXAMEN',
    );
    return alerta?.texto === 'Opción pública disponible · Requiere examen de admisión';
  }),
  'La etiqueta pública debe ser literal en todas las carreras públicas.',
);

section('P08, P09 y P10');
const rankingP08 = rankingCarreras(carreras, p08);
const medicina = rankingP08.find((item) => item.carrera.nombre === 'Medicina Humana')!;
const derecho = rankingP08.find((item) => item.carrera.nombre === 'Derecho')!;
console.log(
  `  P08: Medicina ${medicina.desglose.total.toFixed(2)}/12 · Derecho ${derecho.desglose.total.toFixed(2)}/12`,
);
assert(derecho.desglose.total > medicina.desglose.total, 'P08: Derecho debe puntuar más que Medicina.');

const sinMatchP10 = interesesSinMatch(p10, carreras);
console.log(`  P10 intereses sin coincidencia: ${sinMatchP10.join(', ') || '(ninguno)'}`);
assert(
  sinMatchP10.some((interes) => interes.toLowerCase().includes('música')),
  'P10 debe detectar que música no está en el catálogo.',
);
assert(mapearIntereses('música', carreras).length === 0, 'Música no debe mapear a etiquetas existentes.');
assert(
  mapearIntereses('me gusta programar y los videojuegos', carreras).includes('programar'),
  'El mapeo debe reconocer programar.',
);

section('Resumen');
console.log(`\n  ${passed} verificaciones pasaron, ${failed} fallaron.`);
if (failed > 0) process.exit(1);
console.log('  ✓ Datos, motor V2 (3 ejes), comodines, cierre y reporte verificados.\n');
