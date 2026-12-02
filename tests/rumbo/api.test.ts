import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { cargarDatosRumbo } from '../../backend/datos.ts';
import { crearServidorHttp } from '../../backend/api/servidor-http.ts';
import { RUMBO_CONFIG } from '../../src/lib/rumbo/rumbo.config.ts';
import { crearServicioRumbo } from '../../backend/api/servicio.ts';
import type { RespuestaApi, ServicioRumbo } from '../../backend/api/servicio.ts';
import type { PartidaRumbo } from '../../src/lib/rumbo/types.ts';

const datos = cargarDatosRumbo();

interface CuerpoPartida {
  partida: PartidaRumbo;
  acciones: string[];
  consejo?: { ronda: number; texto: string; sugerenciaSoltar: string };
  respuesta?: { texto: string; senalesPropuestas: string[] };
  codigo?: string;
  mensaje?: string;
}

function cuerpo(respuesta: RespuestaApi): CuerpoPartida {
  return respuesta.cuerpo as CuerpoPartida;
}

function post(servicio: ServicioRumbo, ruta: string, body: unknown = {}): Promise<RespuestaApi> {
  return servicio.handle('POST', ruta, body);
}

async function crear(
  servicio: ServicioRumbo,
  semilla: string,
  perfilId = 'P09',
): Promise<string> {
  const respuesta = await post(servicio, '/api/partidas', { perfilId, semilla });
  assert.equal(respuesta.status, 201);
  return cuerpo(respuesta).partida.id;
}

test('zod rechaza campos desconocidos, señales fuera del catálogo y mensajes largos', async () => {
  const servicio = crearServicioRumbo({ datos });

  let respuesta = await post(servicio, '/api/partidas', { perfilId: 'P09', extra: true });
  assert.equal(respuesta.status, 400);
  assert.equal(cuerpo(respuesta).codigo, 'VALIDACION');

  respuesta = await post(servicio, '/api/partidas', { perfilId: 'NO_EXISTE' });
  assert.equal(respuesta.status, 404);
  assert.equal(cuerpo(respuesta).codigo, 'NO_ENCONTRADO');

  const id = await crear(servicio, 'validacion-p09');

  respuesta = await post(servicio, `/api/partidas/${id}/ia/senales`, { ids: ['inventada'] });
  assert.equal(respuesta.status, 400);
  assert.equal(cuerpo(respuesta).codigo, 'VALIDACION');

  respuesta = await post(servicio, `/api/partidas/${id}/ia/chat`, {
    mensaje: 'x'.repeat(501),
  });
  assert.equal(respuesta.status, 400);

  respuesta = await post(servicio, `/api/partidas/${id}/robar`, { cartaId: 'C01' });
  assert.equal(respuesta.status, 400);

  respuesta = await servicio.handle('DELETE', `/api/partidas/${id}`, {});
  assert.equal(respuesta.status, 405);
  assert.equal(cuerpo(respuesta).codigo, 'METODO_NO_PERMITIDO');

  respuesta = await servicio.handle('GET', '/api/desconocida', {});
  assert.equal(respuesta.status, 404);
  assert.equal(cuerpo(respuesta).codigo, 'RUTA_NO_ENCONTRADA');

  respuesta = await post(servicio, '/api/partidas/inexistente/robar');
  assert.equal(respuesta.status, 404);
  assert.equal(cuerpo(respuesta).codigo, 'NO_ENCONTRADO');
});

test('flujo completo de P09 por API: 3 rondas, reporte y cierre', async () => {
  const servicio = crearServicioRumbo({ datos });
  const id = await crear(servicio, 'flujo-p09');

  // El motor rechaza transiciones fuera de fase y el estado no cambia.
  let respuesta = await post(servicio, `/api/partidas/${id}/ronda/siguiente`);
  assert.equal(respuesta.status, 409);
  assert.equal(cuerpo(respuesta).codigo, 'ESTADO_INVALIDO');
  const antes = cuerpo(await servicio.handle('GET', `/api/partidas/${id}`, {}));
  assert.deepEqual(cuerpo(await servicio.handle('GET', `/api/partidas/${id}`, {})), antes);

  respuesta = await post(servicio, `/api/partidas/${id}/robar`);
  assert.equal(respuesta.status, 200);
  assert.equal(cuerpo(respuesta).partida.mano.length, 6);

  for (const ronda of [1, 2, 3] as const) {
    respuesta = await post(servicio, `/api/partidas/${id}/ronda/jugar`);
    assert.equal(respuesta.status, 200);
    const jugada = cuerpo(respuesta).partida;
    assert.equal(jugada.ronda, ronda);
    assert.equal(jugada.resultados.length, ronda);
    assert.equal(jugada.resultados.at(-1)?.meta, RUMBO_CONFIG.metas[ronda]);

    respuesta = await post(servicio, `/api/partidas/${id}/ronda/siguiente`);
    assert.equal(respuesta.status, 200);

    if (ronda === 3) {
      // El motor no tiene fase de soltar en R3: este `siguiente` cierra el juego.
      assert.equal(cuerpo(respuesta).partida.fase, 'REPORTE');
      break;
    }

    assert.ok(cuerpo(respuesta).partida.fase.endsWith('_SOLTAR'));
    const sugerencia = jugada.resultados.at(-1)?.sugerenciaSoltar ?? '';
    respuesta = await post(servicio, `/api/partidas/${id}/ronda/soltar`, {
      accion: 'soltar',
      cartaId: sugerencia,
    });
    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo(respuesta).partida.resueltaSoltar[ronda], true);

    respuesta = await post(servicio, `/api/partidas/${id}/ronda/siguiente`);
    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo(respuesta).partida.fase, ronda === 1 ? 'R2_AJUSTE' : 'R3_AJUSTE');
  }

  const reporte = cuerpo(respuesta).partida;
  assert.equal(reporte.fase, 'REPORTE');
  assert.equal(reporte.finales.length, 3);
  assert.doesNotMatch(JSON.stringify(reporte), /gratis/i);

  respuesta = await post(servicio, `/api/partidas/${id}/cerrar`);
  assert.equal(respuesta.status, 200);
  assert.equal(cuerpo(respuesta).partida.cerrada, true);
  assert.deepEqual(cuerpo(respuesta).acciones, []);

  respuesta = await post(servicio, `/api/partidas/${id}/robar`);
  assert.equal(respuesta.status, 409);
});

test('los comodines respetan el máximo y el descarte devuelve la carta al mazo', async () => {
  const servicio = crearServicioRumbo({ datos });
  const id = await crear(servicio, 'comodines-p09');
  let partida = cuerpo(await servicio.handle('GET', `/api/partidas/${id}`, {})).partida;
  const manoInicial = partida.mano.length;
  const mazoInicial = partida.mazo.length;

  for (let uso = 0; uso < 2; uso += 1) {
    const cartaId = partida.mano[0].carreraId;
    const respuesta = await post(servicio, `/api/partidas/${id}/comodin/descarte`, {
      cartaId,
      reponer: false,
    });
    assert.equal(respuesta.status, 200);
    partida = cuerpo(respuesta).partida;
    assert.equal(partida.mano.length, manoInicial - uso - 1);
    assert.equal(partida.mazo.length, mazoInicial + uso + 1);
    assert.ok(partida.mazo.includes(cartaId));
  }
  assert.equal(partida.comodines.descarte, 0);
  assert.equal(
    (await post(servicio, `/api/partidas/${id}/comodin/descarte`, { cartaId: partida.mano[0].carreraId })).status,
    409,
  );

  const libre = datos.carreras.find(
    (carrera) => !partida.mano.some((carta) => carta.carreraId === carrera.id),
  );
  assert.ok(libre);
  for (let uso = 0; uso < 2; uso += 1) {
    const respuesta = await post(servicio, `/api/partidas/${id}/comodin/catalogo`, {
      carreraId: libre.id,
    });
    // La segunda incorporación de la misma carrera es rechazada por el motor.
    if (uso === 0) {
      assert.equal(respuesta.status, 200);
      partida = cuerpo(respuesta).partida;
      assert.ok(partida.mano.some((carta) => carta.carreraId === libre.id));
    } else {
      assert.equal(respuesta.status, 409);
    }
  }
  assert.equal(partida.comodines.catalogo, 1);
});

test('reordenar mueve la carta en el servidor y valida el destino', async () => {
  const servicio = crearServicioRumbo({ datos });
  const id = await crear(servicio, 'reordenar-p09');
  const inicial = cuerpo(await servicio.handle('GET', `/api/partidas/${id}`, {})).partida;
  const primera = inicial.mano[0].carreraId;

  let respuesta = await post(servicio, `/api/partidas/${id}/reordenar`, {
    cartaId: primera,
    indiceDestino: 2,
  });
  assert.equal(respuesta.status, 200);
  assert.equal(cuerpo(respuesta).partida.mano[2].carreraId, primera);

  respuesta = await post(servicio, `/api/partidas/${id}/reordenar`, {
    cartaId: primera,
    indiceDestino: 99,
  });
  assert.equal(respuesta.status, 409);
  assert.equal(cuerpo(respuesta).codigo, 'ESTADO_INVALIDO');

  respuesta = await post(servicio, `/api/partidas/${id}/reordenar`, {
    cartaId: primera,
    indiceDestino: -1,
  });
  assert.equal(respuesta.status, 400);
  assert.equal(cuerpo(respuesta).codigo, 'VALIDACION');
});

test('la Carta IA no puntúa: 5 consejos por ronda, chat abierto y señales cerradas', async () => {
  const servicio = crearServicioRumbo({ datos });
  const id = await crear(servicio, 'ia-p09');
  const baseline = crearServicioRumbo({ datos });
  const idBase = await crear(baseline, 'ia-p09');

  let respuesta = await post(servicio, `/api/partidas/${id}/ia/consejo`);
  assert.equal(respuesta.status, 200);
  assert.equal(cuerpo(respuesta).consejo?.ronda, 1);
  assert.ok((cuerpo(respuesta).consejo?.texto.length ?? 0) > 20);
  assert.ok(cuerpo(respuesta).consejo?.sugerenciaSoltar);
  for (let i = 0; i < 4; i += 1) {
    assert.equal((await post(servicio, `/api/partidas/${id}/ia/consejo`)).status, 200);
  }
  assert.equal((await post(servicio, `/api/partidas/${id}/ia/consejo`)).status, 409);

  respuesta = await post(servicio, `/api/partidas/${id}/ia/chat`, { mensaje: '¿Y salud?' });
  assert.equal(respuesta.status, 200);
  assert.equal(cuerpo(respuesta).partida.mensajesChat.length, 1);
  for (let i = 0; i < 3; i += 1) {
    respuesta = await post(servicio, `/api/partidas/${id}/ia/chat`, { mensaje: `Otra duda ${i}` });
    assert.equal(respuesta.status, 200);
  }
  assert.equal(cuerpo(respuesta).partida.mensajesChat.length, 4);
  assert.deepEqual(cuerpo(respuesta).respuesta?.senalesPropuestas, []);

  const conChat = await post(servicio, `/api/partidas/${id}/ronda/jugar`);
  const sinChat = await post(baseline, `/api/partidas/${idBase}/ronda/jugar`);
  assert.equal(conChat.status, 200);
  assert.equal(sinChat.status, 200);
  assert.equal(
    cuerpo(conChat).partida.resultados[0].score,
    cuerpo(sinChat).partida.resultados[0].score,
  );

  respuesta = await post(servicio, `/api/partidas/${id}/ia/senales`, {
    ids: ['decision_propia', 'decision_propia'],
  });
  assert.equal(respuesta.status, 200);
  assert.deepEqual(cuerpo(respuesta).partida.senalesConfirmadas, ['decision_propia']);
});

test('la IA evalúa presiones y responde el informe con ese contexto', async () => {
  const servicio = crearServicioRumbo({ datos });
  const id = await crear(servicio, 'informe-ia-p09');

  let respuesta = await post(servicio, `/api/partidas/${id}/ia/senales`, {
    ids: ['presion_familiar'],
  });
  assert.equal(respuesta.status, 200);
  let partida = cuerpo(respuesta).partida;
  assert.equal(partida.evaluacionPresiones?.puntajeAutonomia, 80);
  assert.equal(partida.evaluacionPresiones?.nivelPresion, 'media');
  assert.equal(partida.evaluacionPresiones?.origen, 'plantilla');
  assert.ok(partida.evaluacionPresiones?.recomendaciones.length);

  for (const ronda of [1, 2, 3] as const) {
    respuesta = await post(servicio, `/api/partidas/${id}/ronda/jugar`);
    assert.equal(respuesta.status, 200);
    if (ronda === 3) {
      respuesta = await post(servicio, `/api/partidas/${id}/ronda/siguiente`);
      assert.equal(respuesta.status, 200);
      continue;
    }
    respuesta = await post(servicio, `/api/partidas/${id}/ronda/siguiente`);
    const sugerencia = cuerpo(respuesta).partida.resultados.at(-1)?.sugerenciaSoltar ?? '';
    respuesta = await post(servicio, `/api/partidas/${id}/ronda/soltar`, {
      accion: 'soltar',
      cartaId: sugerencia,
    });
    assert.equal(respuesta.status, 200);
    respuesta = await post(servicio, `/api/partidas/${id}/ronda/siguiente`);
    assert.equal(respuesta.status, 200);
  }

  partida = cuerpo(respuesta).partida;
  assert.equal(partida.fase, 'REPORTE');
  assert.equal(partida.evaluacionPresiones?.puntajeAutonomia, 80);

  respuesta = await post(servicio, `/api/partidas/${id}/ia/chat`, {
    mensaje: 'Explícame mi informe',
  });
  assert.equal(respuesta.status, 200);
  const chat = cuerpo(respuesta);
  assert.match(chat.respuesta?.texto ?? '', /informe/i);
  assert.deepEqual(chat.respuesta?.senalesPropuestas, []);
  assert.equal(chat.partida.mensajesChat.at(-1)?.autor, 'jugador');
});

test('el mismo perfil y semilla dan el mismo reparto desde la API', async () => {
  const primero = crearServicioRumbo({ datos });
  const segundo = crearServicioRumbo({ datos });
  const idUno = await crear(primero, 'determinista-p09');
  const idDos = await crear(segundo, 'determinista-p09');
  const a = cuerpo(await primero.handle('GET', `/api/partidas/${idUno}`, {})).partida;
  const b = cuerpo(await segundo.handle('GET', `/api/partidas/${idDos}`, {})).partida;
  assert.equal(a.seed, b.seed);
  assert.deepEqual(a.mano.map((carta) => carta.carreraId), b.mano.map((carta) => carta.carreraId));
  assert.deepEqual(a.mazo, b.mazo);
});

test('el adaptador HTTP responde JSON con los mismos contratos', async () => {
  const servidor = crearServidorHttp(crearServicioRumbo({ datos }));
  await new Promise<void>((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  const puerto = (servidor.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${puerto}`;

  try {
    const perfiles = await fetch(`${base}/api/perfiles`);
    assert.equal(perfiles.status, 200);
    const lista = (await perfiles.json()) as { perfiles: { id: string }[] };
    assert.ok(lista.perfiles.some((perfil) => perfil.id === 'P09'));

    const invalida = await fetch(`${base}/api/partidas`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"perfilId":"P09","extra":true}',
    });
    assert.equal(invalida.status, 400);
    assert.equal(((await invalida.json()) as { codigo: string }).codigo, 'VALIDACION');

    const malformado = await fetch(`${base}/api/partidas`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    assert.equal(malformado.status, 400);
    assert.equal(((await malformado.json()) as { codigo: string }).codigo, 'VALIDACION');

    const creada = await fetch(`${base}/api/partidas`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"perfilId":"P09","semilla":"http-p09"}',
    });
    assert.equal(creada.status, 201);
    const partida = ((await creada.json()) as CuerpoPartida).partida;
    assert.equal(partida.fase, 'R1_AJUSTE');
  } finally {
    await new Promise<void>((resolve, reject) => {
      servidor.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
