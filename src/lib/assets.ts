import type { AreaVisual } from './types.ts';

const cardUrls = import.meta.glob('../assets/cards/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const uiUrls = import.meta.glob('../assets/ui/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const areaUrls = import.meta.glob('../assets/areas/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export function cardArt(id: string): string {
  return cardUrls[`../assets/cards/${id}.svg`] ?? '';
}

export function uiAsset(name: string): string {
  return uiUrls[`../assets/ui/${name}.svg`] ?? '';
}

export function areaAsset(area: AreaVisual): string {
  return areaUrls[`../assets/areas/${area}.svg`] ?? '';
}

export const cardBack = uiAsset('card-back');
export const logo = uiAsset('logo');
export const comodinIa = uiAsset('comodin-ia');

/** Cartas completas 300×420 creadas para RUMBO (reverso y Carta IA). */
export const cartaReverso = cardArt('card-back');
export const cartaIA = cardArt('carta-ia');
export const icons = {
  alerta: uiAsset('icon-alerta'),
  catalogo: uiAsset('icon-catalogo'),
  check: uiAsset('icon-check'),
  descarte: uiAsset('icon-descarte'),
  familia: uiAsset('icon-familia'),
  mazo: uiAsset('icon-mazo'),
  prediccion: uiAsset('icon-prediccion'),
  rescate: uiAsset('icon-rescate'),
  swipeDerecha: uiAsset('icon-swipe-derecha'),
  swipeIzquierda: uiAsset('icon-swipe-izquierda'),
  whatsapp: uiAsset('icon-whatsapp'),
} as const;
