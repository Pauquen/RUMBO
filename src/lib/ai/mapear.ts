import type { Carrera } from '../types.ts';
import { normalizeText, tokenize, uniqueNormalized } from '../data/normalize.ts';

const SINONIMOS: Record<string, string[]> = {
  tecnologia: ['computadora', 'computadoras', 'pc', 'celular', 'celulares', 'tecnologia'],
  programar: ['programar', 'programacion', 'codigo', 'software', 'aplicaciones'],
  videojuegos: ['videojuegos', 'juegos', 'gaming'],
  datos: ['datos', 'estadistica', 'analizar'],
  investigar: ['investigar', 'investigacion', 'curiosidad'],
  salud: ['salud', 'medicina', 'cuidar', 'bienestar'],
  'ayudar a personas': ['ayudar', 'personas', 'gente', 'comunidad', 'servicio'],
  deporte: ['deporte', 'deportes', 'ejercicio'],
  negocios: ['negocios', 'negocio', 'emprender', 'empresa', 'empresas'],
  organizar: ['organizar', 'organizacion', 'planificar'],
  numeros: ['numeros', 'numero', 'calculo', 'matematica'],
  dibujar: ['dibujar', 'dibujo', 'ilustrar', 'arte'],
  diseno: ['diseno', 'disenar', 'diseñar', 'creatividad', 'creativo'],
  'redes sociales': ['redes', 'sociales', 'instagram', 'tiktok', 'publicidad'],
  maquinas: ['maquinas', 'maquina', 'mecanica', 'motores'],
  'reparar equipos': ['reparar', 'reparacion', 'arreglar', 'equipos'],
  autos: ['autos', 'auto', 'carros', 'carro', 'automotriz'],
  'armar cosas': ['armar', 'construir', 'robotica', 'circuitos'],
  naturaleza: ['naturaleza', 'ambiente', 'ambiental', 'ecologia'],
  'medio ambiente': ['medio', 'ambiente', 'ambiental', 'naturaleza'],
  viajar: ['viajar', 'viajes', 'turismo'],
  idiomas: ['idiomas', 'ingles', 'idioma', 'lenguas'],
  'atender personas': ['atender', 'personas', 'gente', 'hospitalidad'],
  cocinar: ['cocinar', 'cocina', 'gastronomia', 'pasteleria'],
  'trabajo de campo': ['campo', 'exterior', 'terreno'],
  'trabajo manual de precisión': ['manual', 'precision', 'manos'],
  seguridad: ['seguridad', 'ciberseguridad', 'hackers'],
  'seguridad digital': ['seguridad', 'digital', 'ciberseguridad'],
  circuitos: ['circuitos', 'electronica', 'electricidad'],
  robotica: ['robotica', 'robots'],
  construccion: ['construccion', 'obras', 'edificios'],
  'mejorar procesos': ['procesos', 'mejorar', 'eficiencia'],
  liderar: ['liderar', 'lider', 'liderazgo'],
  orden: ['orden', 'ordenado', 'responsabilidad'],
  'debatir': ['debatir', 'debate', 'argumentar'],
  leer: ['leer', 'lectura', 'libros'],
  sociedad: ['sociedad', 'social', 'justicia', 'politica'],
  'contar historias': ['historias', 'contar', 'comunicar', 'medios'],
  creatividad: ['creatividad', 'creativo', 'ideas'],
  'redes': ['redes', 'internet', 'conexion'],
  ventas: ['ventas', 'vender', 'comercio'],
  'trabajo en equipo': ['equipo', 'equipos', 'colaborar'],
};

function contieneAlgunToken(textoTokens: Set<string>, tag: string): boolean {
  const tagTokens = tokenize(tag);
  return tagTokens.some((token) => textoTokens.has(token));
}

export function etiquetasDisponibles(carreras: Carrera[]): string[] {
  const tags = carreras.flatMap((carrera) => carrera.intereses_afines);
  return uniqueNormalized(tags).sort((a, b) => a.localeCompare(b, 'es'));
}

/**
 * Mapeo determinista de texto libre a etiquetas existentes del catálogo.
 * Es el borde de "IA" que luego puede reemplazarse por un LLM con enum cerrado.
 */
export function mapearIntereses(texto: string, carreras: Carrera[]): string[] {
  const normalizado = normalizeText(texto);
  if (!normalizado) return [];
  const textoTokens = new Set(tokenize(normalizado));
  const tags = etiquetasDisponibles(carreras);
  const resultado: string[] = [];

  for (const tag of tags) {
    const tagNormalizado = normalizeText(tag);
    if (normalizado.includes(tagNormalizado) || contieneAlgunToken(textoTokens, tag)) {
      resultado.push(tag);
      continue;
    }
    const synonyms = SINONIMOS[tagNormalizado] ?? [];
    if (synonyms.some((synonym) => normalizado.includes(normalizeText(synonym)))) {
      resultado.push(tag);
    }
  }

  return uniqueNormalized(resultado).slice(0, 10);
}

export function mensajeSinMatch(texto: string): string {
  return `No encontré "${texto.trim()}" como etiqueta del catálogo. Puedes escribir otra palabra o elegir etiquetas a mano.`;
}
