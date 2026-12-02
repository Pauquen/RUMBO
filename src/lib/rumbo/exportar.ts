import type { Carrera } from '../types.ts';
import { bandaAfinidad } from '../engine/score.ts';
import { cardArt } from '../assets.ts';
import { formatDuration, formatPensionRange } from '../utils/format.ts';
import type { PartidaRumbo } from './types.ts';
import { elegirFinalesPartida } from './finales.ts';
import { describirUbicacion, evaluarUbicacion } from './ubicaciones.ts';

const ANCHO = 1080;
const ALTO = 1620;
const PAPEL = '#fff8ec';
const TINTA = '#0b2b3a';
const AQUA = '#4fd0e8';
const MUTED = '#a9c4cf';
const AMBAR = '#f0b45a';
const SERIF = '"Fraunces", Georgia, "Times New Roman", serif';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function puntaje(valor: number): string {
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(1);
}

function nombrePerfil(partida: PartidaRumbo): string {
  return partida.perfil.nombre || partida.perfil.id;
}

function unirLista(items: string[]): string {
  if (items.length === 0) return 'No detallado en el catálogo';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;
}

/** Resumen en texto: sirve para el portapapeles y como alternativa sin imágenes. */
export function textoResultados(partida: PartidaRumbo, carreras: Carrera[]): string {
  const finales = elegirFinalesPartida(partida, carreras);
  const lineas = [
    'RUMBO — Informe de orientación vocacional',
    `${nombrePerfil(partida)} · ${partida.perfil.edad} años · ${partida.perfil.ciudad || 'ciudad no indicada'}`,
    `Presupuesto mensual: S/ ${partida.perfil.presupuesto}`,
    '',
    'Rutas sugeridas:',
  ];
  finales.forEach((final, indice) => {
    const carrera = carreras.find((item) => item.id === final.carreraId);
    const banda = bandaAfinidad(final.compatibilidad);
    const ubicacion = carrera
      ? describirUbicacion(evaluarUbicacion(carrera, partida.perfil.ciudad))
      : 'Información de sedes no disponible.';
    lineas.push(
      `${indice + 1}. ${carrera?.nombre ?? final.carreraId}`,
      `   Tipo: ${carrera?.tipo ?? 'Catálogo'} · Área: ${carrera?.area ?? 'Por revisar'}`,
      carrera ? `   Duración: ${formatDuration(carrera.duracion_anios)} · Pensión: ${formatPensionRange(carrera.pension_min, carrera.pension_max)}` : '',
      `   Afinidad con el perfil: ${puntaje(final.compatibilidad)}/12 · ${banda.etiqueta}`,
      carrera ? `   Requisitos: ${unirLista(carrera.requisitos)}` : '',
      carrera ? `   Cursos relacionados: ${unirLista(carrera.cursos_relacionados)}` : '',
      carrera ? `   Salidas laborales: ${unirLista(carrera.salidas_laborales)}` : '',
      `   Ubicación: ${ubicacion}`,
      `   Motivo de prioridad: ${final.motivo}`,
      '',
    );
  });
  if (partida.evaluacionPresiones) {
    const evaluacion = partida.evaluacionPresiones;
    lineas.push(
      'Presiones y autonomía:',
      `   Índice de autonomía: ${evaluacion.puntajeAutonomia}/100 · presión ${evaluacion.nivelPresion}`,
      `   ${evaluacion.lectura}`,
      ...evaluacion.recomendaciones.map((recomendacion) => `   - ${recomendacion}`),
      '   (Lectura contextual: no modifica el puntaje de las rondas.)',
      '',
    );
  }
  lineas.push(
    'Las rutas se priorizan por compatibilidad con el perfil y por cubrir áreas distintas.',
    'Datos del catálogo Manantial · Sedes referenciales · Rumbo, documento orientativo.',
  );
  return lineas.join('\n');
}

function cargarImagen(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolver) => {
    if (!src) {
      resolver(null);
      return;
    }
    const imagen = new Image();
    imagen.decoding = 'async';
    imagen.onload = () => resolver(imagen);
    imagen.onerror = () => resolver(null);
    imagen.src = src;
  });
}

function rectanguloRedondeado(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ancho: number,
  alto: number,
  radio: number,
): void {
  const r = Math.min(radio, ancho / 2, alto / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + ancho, y, x + ancho, y + alto, r);
  ctx.arcTo(x + ancho, y + alto, x, y + alto, r);
  ctx.arcTo(x, y + alto, x, y, r);
  ctx.arcTo(x, y, x + ancho, y, r);
  ctx.closePath();
}

function envolver(
  ctx: CanvasRenderingContext2D,
  texto: string,
  anchoMax: number,
  maximo = 3,
): string[] {
  const palabras = texto.split(/\s+/);
  const lineas: string[] = [];
  let actual = '';
  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (ctx.measureText(prueba).width <= anchoMax || !actual) {
      actual = prueba;
    } else {
      lineas.push(actual);
      actual = palabra;
      if (lineas.length === maximo - 1) break;
    }
  }
  if (actual && lineas.length < maximo) lineas.push(actual);
  return lineas;
}

function dibujarCarta(
  ctx: CanvasRenderingContext2D,
  imagen: HTMLImageElement | null,
  x: number,
  y: number,
  ancho: number,
  alto: number,
): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 14;
  rectanguloRedondeado(ctx, x, y, ancho, alto, 22);
  ctx.fillStyle = 'rgba(255, 248, 236, 0.09)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  rectanguloRedondeado(ctx, x, y, ancho, alto, 22);
  ctx.clip();
  if (imagen) {
    ctx.drawImage(imagen, x, y, ancho, alto);
  } else {
    ctx.fillStyle = TINTA;
    ctx.fillRect(x, y, ancho, alto);
    ctx.fillStyle = MUTED;
    ctx.font = `600 20px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('Carta del catálogo', x + ancho / 2, y + alto / 2);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  ctx.save();
  rectanguloRedondeado(ctx, x, y, ancho, alto, 22);
  ctx.strokeStyle = 'rgba(255, 248, 236, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

async function crearImagen(partida: PartidaRumbo, carreras: Carrera[]): Promise<Blob> {
  const finales = elegirFinalesPartida(partida, carreras);
  const imagenes = await Promise.all(
    finales.map((final) => cargarImagen(cardArt(final.carreraId))),
  );

  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready.catch(() => undefined);
  }

  const canvas = document.createElement('canvas');
  canvas.width = ANCHO;
  canvas.height = ALTO;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No pudimos preparar la imagen del reporte.');

  const fondo = ctx.createLinearGradient(0, 0, ANCHO, ALTO);
  fondo.addColorStop(0, '#081f2b');
  fondo.addColorStop(0.55, '#0b2b3a');
  fondo.addColorStop(1, '#103f52');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ANCHO, ALTO);

  const halo = ctx.createRadialGradient(880, 90, 20, 880, 90, 520);
  halo.addColorStop(0, 'rgba(31, 168, 201, 0.32)');
  halo.addColorStop(1, 'rgba(31, 168, 201, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, ANCHO, ALTO);

  const haloAmbar = ctx.createRadialGradient(120, 1240, 20, 120, 1240, 380);
  haloAmbar.addColorStop(0, 'rgba(232, 163, 61, 0.16)');
  haloAmbar.addColorStop(1, 'rgba(232, 163, 61, 0)');
  ctx.fillStyle = haloAmbar;
  ctx.fillRect(0, 0, ANCHO, ALTO);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = AQUA;
  ctx.font = `700 18px ${SANS}`;
  ctx.fillText('INFORME DE ORIENTACIÓN VOCACIONAL', 72, 92);

  ctx.fillStyle = PAPEL;
  ctx.font = `700 52px ${SERIF}`;
  ctx.fillText('RUMBO', 72, 154);

  ctx.font = `700 34px ${SERIF}`;
  ctx.fillText('Rutas sugeridas a partir de tu perfil', 72, 216);

  ctx.fillStyle = MUTED;
  ctx.font = `500 20px ${SANS}`;
  const perfil = `${nombrePerfil(partida)} · ${partida.perfil.edad} años · ${partida.perfil.ciudad || 'ciudad no indicada'}`;
  ctx.fillText(perfil, 72, 258);
  ctx.fillStyle = 'rgba(169, 196, 207, 0.8)';
  ctx.font = `500 17px ${SANS}`;
  ctx.fillText(
    `Presupuesto mensual S/ ${partida.perfil.presupuesto} · ${partida.perfil.grado || 'Secundaria'}`,
    72,
    288,
  );

  // Panel del perfil evaluado
  rectanguloRedondeado(ctx, 760, 76, 248, 228, 26);
  ctx.fillStyle = 'rgba(31, 168, 201, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(79, 208, 232, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = AQUA;
  ctx.font = `700 13px ${SANS}`;
  ctx.fillText('PERFIL EVALUADO', 884, 118);
  ctx.fillStyle = PAPEL;
  ctx.font = `700 24px ${SERIF}`;
  envolver(ctx, nombrePerfil(partida), 208, 2).forEach((linea, i) =>
    ctx.fillText(linea, 884, 154 + i * 28),
  );
  ctx.fillStyle = MUTED;
  ctx.font = `500 14px ${SANS}`;
  ctx.fillText(`${partida.perfil.edad} años · ${partida.perfil.grado || 'Secundaria'}`, 884, 220);
  ctx.fillText(
    `${partida.perfil.ciudad || 'Ciudad no indicada'} · S/ ${partida.perfil.presupuesto}/mes`,
    884,
    244,
  );
  ctx.textAlign = 'left';

  // Título de rutas
  ctx.strokeStyle = 'rgba(255, 248, 236, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(72, 336);
  ctx.lineTo(1008, 336);
  ctx.stroke();

  ctx.fillStyle = AQUA;
  ctx.font = `700 16px ${SANS}`;
  ctx.fillText('RUTAS PRIORIZADAS PARA LA CONVERSACIÓN FAMILIAR', 72, 372);

  const anchoCarta = 288;
  const altoCarta = 403;
  const inicioX = 60;
  const separacion = 48;
  const yCarta = 396;

  finales.forEach((final, indice) => {
    const x = inicioX + indice * (anchoCarta + separacion);
    const carrera = carreras.find((item) => item.id === final.carreraId);
    const banda = bandaAfinidad(final.compatibilidad);

    dibujarCarta(ctx, imagenes[indice], x, yCarta, anchoCarta, altoCarta);

    // Número de camino
    ctx.beginPath();
    ctx.arc(x + 36, yCarta + 36, 23, 0, Math.PI * 2);
    ctx.fillStyle = indice === 0 ? AMBAR : 'rgba(255, 248, 236, 0.92)';
    ctx.fill();
    ctx.fillStyle = TINTA;
    ctx.font = `800 20px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(indice + 1), x + 36, yCarta + 43);
    ctx.textAlign = 'left';

    const yBase = yCarta + altoCarta + 30;
    ctx.fillStyle = AQUA;
    ctx.font = `700 13px ${SANS}`;
    ctx.fillText(`RUTA ${indice + 1}`, x, yBase);

    ctx.fillStyle = PAPEL;
    ctx.font = `700 27px ${SERIF}`;
    const lineas = envolver(ctx, carrera?.nombre ?? final.carreraId, anchoCarta, 2);
    lineas.forEach((linea, i) => ctx.fillText(linea, x, yBase + 32 + i * 30));

    const yTipo = yBase + 32 + lineas.length * 30;
    ctx.fillStyle = MUTED;
    ctx.font = `500 14px ${SANS}`;
    const tipo = `${carrera?.tipo ?? 'Catálogo'} · ${carrera?.area ?? 'Área por revisar'}`;
    ctx.fillText(envolver(ctx, tipo, anchoCarta, 1)[0] ?? '', x, yTipo);

    // Afinidad con el perfil
    const yBarra = yTipo + 24;
    rectanguloRedondeado(ctx, x, yBarra, 186, 9, 5);
    ctx.fillStyle = 'rgba(255, 248, 236, 0.16)';
    ctx.fill();
    rectanguloRedondeado(ctx, x, yBarra, Math.max(14, (186 * final.compatibilidad) / 12), 9, 5);
    ctx.fillStyle =
      banda.banda === 'alta' ? '#5fd394' : banda.banda === 'media' ? AQUA : 'rgba(169, 196, 207, 0.75)';
    ctx.fill();
    ctx.fillStyle = PAPEL;
    ctx.font = `700 16px ${SANS}`;
    ctx.fillText(`${puntaje(final.compatibilidad)}/12`, x + 198, yBarra + 10);
    ctx.fillStyle = banda.banda === 'explorar' ? MUTED : '#8fe3b1';
    ctx.font = `600 13px ${SANS}`;
    ctx.fillText(`Afinidad ${banda.etiqueta.toLowerCase()}`, x, yBarra + 30);

    // Detalle completo de la carrera
    let yDetalle = yBarra + 52;
    const campos: Array<[string, string]> = carrera
      ? [
          ['DURACIÓN', formatDuration(carrera.duracion_anios)],
          ['PENSIÓN MENSUAL', formatPensionRange(carrera.pension_min, carrera.pension_max)],
          ['REQUISITOS', unirLista(carrera.requisitos)],
          ['CURSOS RELACIONADOS', unirLista(carrera.cursos_relacionados)],
          ['SALIDAS LABORALES', unirLista(carrera.salidas_laborales)],
        ]
      : [];

    ctx.lineWidth = 1;
    for (const [etiqueta, valor] of campos) {
      ctx.strokeStyle = 'rgba(255, 248, 236, 0.12)';
      ctx.beginPath();
      ctx.moveTo(x, yDetalle - 6);
      ctx.lineTo(x + anchoCarta, yDetalle - 6);
      ctx.stroke();

      ctx.fillStyle = MUTED;
      ctx.font = `700 10px ${SANS}`;
      ctx.fillText(etiqueta, x, yDetalle + 8);

      ctx.fillStyle = 'rgba(255, 248, 236, 0.9)';
      ctx.font = `500 12px ${SANS}`;
      const valorLineas = envolver(ctx, valor, anchoCarta, 2);
      valorLineas.forEach((linea, i) => ctx.fillText(linea, x, yDetalle + 25 + i * 15));
      yDetalle += 25 + valorLineas.length * 15 + 8;
    }

    // Ubicación referencial
    const yUbicacion = yDetalle + 2;
    rectanguloRedondeado(ctx, x, yUbicacion, anchoCarta, 92, 12);
    ctx.fillStyle = 'rgba(79, 208, 232, 0.14)';
    ctx.fill();
    ctx.fillStyle = AQUA;
    ctx.font = `700 10px ${SANS}`;
    ctx.fillText('UBICACIÓN REFERENCIAL', x + 12, yUbicacion + 20);
    ctx.fillStyle = 'rgba(255, 248, 236, 0.88)';
    ctx.font = `500 11px ${SANS}`;
    const ubicacion = carrera
      ? describirUbicacion(evaluarUbicacion(carrera, partida.perfil.ciudad))
      : 'Información de sedes no disponible.';
    envolver(ctx, ubicacion, anchoCarta - 24, 3).forEach((linea, i) =>
      ctx.fillText(linea, x + 12, yUbicacion + 38 + i * 14),
    );
  });

  ctx.strokeStyle = 'rgba(255, 248, 236, 0.18)';
  ctx.beginPath();
  ctx.moveTo(72, 1450);
  ctx.lineTo(1008, 1450);
  ctx.stroke();

  ctx.fillStyle = PAPEL;
  ctx.font = `500 19px ${SERIF}`;
  ctx.fillText('Cada ruta se prioriza por afinidad con el perfil y por cubrir áreas distintas.', 72, 1488);
  ctx.fillStyle = MUTED;
  ctx.font = `500 15px ${SANS}`;
  ctx.fillText('Datos del catálogo Manantial · Sedes referenciales: confirma la disponibilidad con cada institución.', 72, 1524);
  ctx.fillText('Documento orientativo para la conversación familiar; no constituye una decisión definitiva.', 72, 1548);

  ctx.fillStyle = AQUA;
  ctx.font = `700 15px ${SANS}`;
  ctx.fillText('RUMBO', 72, 1592);
  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  ctx.font = `500 15px ${SANS}`;
  ctx.fillText('Informe de orientación vocacional', 1008, 1592);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, 'image/png'));
  if (!blob) throw new Error('No pudimos generar la imagen del reporte.');
  return blob;
}

function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function descargarResultados(
  partida: PartidaRumbo,
  carreras: Carrera[],
): Promise<void> {
  const blob = await crearImagen(partida, carreras);
  descargarBlob(blob, `rumbo-${partida.perfil.id}-resultados.png`);
}

async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = texto;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const copiado = document.execCommand('copy');
      area.remove();
      return copiado;
    } catch {
      return false;
    }
  }
}

export type ResultadoCompartir = 'compartido' | 'copiado' | 'cancelado' | 'sin-soporte';

/**
 * Comparte la imagen con el menú del sistema cuando existe. Si el navegador
 * no permite archivos, comparte el texto; si tampoco hay share, copia el
 * resumen al portapapeles.
 */
export async function compartirResultados(
  partida: PartidaRumbo,
  carreras: Carrera[],
): Promise<ResultadoCompartir> {
  const texto = textoResultados(partida, carreras);
  const navegador = navigator as Navigator & {
    canShare?: (datos?: ShareData) => boolean;
  };

  if (typeof navegador.share === 'function') {
    let archivo: File | null = null;
    try {
      const blob = await crearImagen(partida, carreras);
      archivo = new File([blob], 'rumbo-resultados.png', { type: 'image/png' });
    } catch {
      archivo = null;
    }
    const datos: ShareData = { title: 'Rumbo — mis 3 caminos', text: texto };
    if (archivo && (!navegador.canShare || navegador.canShare({ files: [archivo] }))) {
      datos.files = [archivo];
    }
    try {
      await navegador.share(datos);
      return 'compartido';
    } catch (fallo) {
      if (fallo instanceof DOMException && fallo.name === 'AbortError') return 'cancelado';
    }
  }

  return (await copiarTexto(texto)) ? 'copiado' : 'sin-soporte';
}
