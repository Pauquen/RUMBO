import { createServer } from 'node:http';
import type { Server, ServerResponse } from 'node:http';
import type { RespuestaApi, ServicioRumbo } from './servicio.ts';

const LIMITE_BYTES = 64 * 1024;

function responder(respuestaHttp: ServerResponse, respuesta: RespuestaApi): void {
  respuestaHttp.writeHead(respuesta.status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  respuestaHttp.end(JSON.stringify(respuesta.cuerpo));
}

/** Adaptador HTTP delgado: toda la lógica sigue en `crearServicioRumbo`. */
export function crearServidorHttp(servicio: ServicioRumbo): Server {
  return createServer(async (peticion, respuesta) => {
    try {
      const url = new URL(peticion.url ?? '/', `http://${peticion.headers.host ?? 'localhost'}`);
      const partes: Buffer[] = [];
      let tamano = 0;
      let excedido = false;
      for await (const parte of peticion) {
        tamano += parte.length;
        if (tamano > LIMITE_BYTES) {
          excedido = true;
          break;
        }
        partes.push(parte);
      }
      if (excedido) {
        responder(respuesta, {
          status: 413,
          cuerpo: { codigo: 'VALIDACION', mensaje: 'El cuerpo supera el tamaño máximo.' },
        });
        return;
      }
      const crudo = Buffer.concat(partes).toString('utf8');
      let cuerpo: unknown = {};
      if (crudo.trim()) {
        try {
          cuerpo = JSON.parse(crudo);
        } catch {
          responder(respuesta, {
            status: 400,
            cuerpo: { codigo: 'VALIDACION', mensaje: 'JSON inválido.' },
          });
          return;
        }
      }
      responder(respuesta, await servicio.handle(peticion.method ?? 'GET', url.pathname, cuerpo));
    } catch {
      responder(respuesta, {
        status: 500,
        cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor.' },
      });
    }
  });
}
