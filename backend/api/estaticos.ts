import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

/** Tipos que necesita el build de Vite (sin dependencias extra). */
const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/**
 * Sirve `dist/` desde la misma API (deploy de servicio único). `/api/*` sigue
 * siendo del servicio; cualquier ruta desconocida devuelve `index.html` para
 * que el routing por hash del cliente funcione al recargar.
 */
export function crearServidorEstaticos(raiz: string) {
  const base = resolve(raiz);
  const indice = join(base, 'index.html');

  return (peticion: IncomingMessage, respuesta: ServerResponse, ruta: string): boolean => {
    if (ruta === '/api' || ruta.startsWith('/api/')) return false;
    if (peticion.method !== 'GET' && peticion.method !== 'HEAD') return false;

    let relativa: string;
    try {
      relativa = decodeURIComponent(ruta).replace(/^\/+/, '');
    } catch {
      relativa = '';
    }

    const candidato = resolve(base, normalize(relativa));
    const dentro = candidato === base || candidato.startsWith(`${base}${sep}`);
    let archivo = dentro && existsSync(candidato) ? candidato : indice;
    if (!existsSync(archivo) || statSync(archivo).isDirectory()) archivo = indice;
    if (!existsSync(archivo)) return false;

    const info = statSync(archivo);
    const tipo = TIPOS[extname(archivo).toLowerCase()] ?? 'application/octet-stream';
    const cache = archivo.startsWith(join(base, 'assets') + sep)
      ? 'public, max-age=31536000, immutable'
      : 'no-cache';

    respuesta.writeHead(200, {
      'content-type': tipo,
      'content-length': info.size,
      'cache-control': cache,
    });
    if (peticion.method === 'HEAD') {
      respuesta.end();
      return true;
    }
    createReadStream(archivo).pipe(respuesta);
    return true;
  };
}
