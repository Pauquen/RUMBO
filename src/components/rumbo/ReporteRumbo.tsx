import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Carrera, Desglose } from '../../lib/types.ts';
import type { PartidaRumbo } from '../../lib/rumbo/types.ts';
import { calcularDesglose, bandaAfinidad } from '../../lib/engine/score.ts';
import { elegirFinalesPartida } from '../../lib/rumbo/finales.ts';
import {
  compartirResultados,
  descargarResultados,
  textoResultados,
} from '../../lib/rumbo/exportar.ts';
import { cardArt } from '../../lib/assets.ts';
import { ChatInforme } from './ChatInforme.tsx';
import { formatDuration, formatPensionRange, formatSoles } from '../../lib/utils/format.ts';
import { describirUbicacion, evaluarUbicacion } from '../../lib/rumbo/ubicaciones.ts';

const NOMBRE_SENAL: Record<string, string> = {
  decision_propia: 'decisión propia',
  presion_familiar: 'presión familiar',
  estereotipo_de_genero: 'estereotipo de género',
  estereotipo_de_prestigio: 'estereotipo de prestigio',
  miedo_economico: 'miedo económico',
  sin_informacion: 'falta de información',
};

function unirLista(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;
}

function resumenDe(carrera: Carrera | undefined): string {
  if (!carrera) return 'La información completa de esta carrera no está disponible en el catálogo.';
  const partes = [
    `${carrera.nombre} es una ${carrera.tipo.toLowerCase()} del área de ${carrera.area.toLowerCase()}, con una duración referencial de ${formatDuration(carrera.duracion_anios)}.`,
  ];
  if (carrera.salidas_laborales.length > 0) {
    partes.push(`Orienta al desempeño en ${unirLista(carrera.salidas_laborales)}.`);
  }
  if (carrera.requisitos.length > 0) {
    partes.push(`Para ingresar se considera: ${unirLista(carrera.requisitos)}.`);
  }
  return partes.join(' ');
}

function razonesDe(desglose: Desglose | undefined, carrera: Carrera | undefined): string[] {
  if (!desglose) return ['Camino que quedó en tu mano al terminar la partida.'];
  const razones: string[] = [];
  if (desglose.etiquetas.length > 0) {
    razones.push(`Intereses: ${desglose.etiquetas.slice(0, 3).join(', ')}`);
  } else if (desglose.detalle.areaCoincide && carrera) {
    razones.push(`Afinidad con el área de ${carrera.area}`);
  }
  if (desglose.presupuesto >= 2.5) razones.push('Entra en tu presupuesto');
  else if (desglose.detalle.esPublica) razones.push('Opción pública con examen de admisión');
  if (desglose.academico >= 2) razones.push('Tus notas acompañan');
  if (razones.length === 0) razones.push('Vale la pena explorarla y compararla con calma');
  return razones.slice(0, 3);
}

export function ReporteRumbo({
  partida,
  carreras,
  onReiniciar,
  onInicio,
  onEnviarChat,
}: {
  partida: PartidaRumbo;
  carreras: Carrera[];
  onReiniciar: () => void;
  onInicio: () => void;
  onEnviarChat: (mensaje: string) => Promise<{ texto: string } | null>;
}) {
  const [exportando, setExportando] = useState<'png' | 'compartir' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const carrera = (id: string) => carreras.find((item) => item.id === id);
  const fecha = new Date(partida.actualizadaEn).toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const ranking = useMemo(() => elegirFinalesPartida(partida, carreras), [partida, carreras]);
  const texto = useMemo(() => textoResultados(partida, carreras), [partida, carreras]);
  const evaluacion = partida.evaluacionPresiones;

  const finales = partida.finales.map((id) => {
    const elegido = ranking.find((item) => item.carreraId === id);
    if (elegido) return elegido;
    const item = carrera(id);
    const desglose = item ? calcularDesglose(item, partida.perfil) : undefined;
    return {
      carreraId: id,
      compatibilidad: desglose?.total ?? 0,
      desglose,
      motivo: 'Camino que conservaste en tu mano',
      fichas: 0,
    };
  });

  async function descargar() {
    setExportando('png');
    setAviso(null);
    try {
      await descargarResultados(partida, carreras);
      setAviso('Descargamos tu reporte como imagen (PNG).');
    } catch {
      setAviso('No pudimos generar la imagen. Vuelve a intentarlo en un momento.');
    } finally {
      setExportando(null);
    }
  }

  async function compartir() {
    setExportando('compartir');
    setAviso(null);
    try {
      const resultado = await compartirResultados(partida, carreras);
      if (resultado === 'compartido') setAviso('Compartiste tu reporte.');
      else if (resultado === 'copiado') setAviso('Copiamos el resumen para que lo pegues donde quieras.');
      else if (resultado === 'cancelado') setAviso(null);
      else setAviso('Tu navegador no permite compartir; descarga la imagen del reporte.');
    } finally {
      setExportando(null);
    }
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(texto)}`;

  return (
    <div className="rumbo-reporte">
      <header className="rumbo-reporte__hero">
        <div className="rumbo-reporte__hero-texto">
          <p className="sobrelinea">Informe de orientación vocacional</p>
          <h1>Rutas sugeridas a partir de tu perfil</h1>
          <p className="rumbo-reporte__perfil">
            {partida.perfil.nombre || partida.perfil.id} · {partida.perfil.edad} años ·{' '}
            {partida.perfil.ciudad || 'ciudad no indicada'} · {fecha}
          </p>
          <p className="rumbo-reporte__lead">
            Este informe reúne tres alternativas de estudio priorizadas a partir de tus intereses,
            tu rendimiento, tu presupuesto y la ubicación indicada. Es un documento orientativo
            para la conversación familiar; no constituye una decisión definitiva ni una evaluación
            del estudiante.
          </p>
        </div>
        <div className="rumbo-reporte__total-bloque rumbo-reporte__ficha">
          <span>Perfil evaluado</span>
          <strong>{partida.perfil.nombre || partida.perfil.id}</strong>
          <small>{partida.perfil.edad} años · {partida.perfil.grado || 'Secundaria'}</small>
          <small>Presupuesto mensual: {formatSoles(partida.perfil.presupuesto)}</small>
        </div>
      </header>

      <div className="rumbo-reporte__exportar" aria-label="Compartir el reporte">
        <button
          type="button"
          className="btn btn--primario"
          onClick={() => void descargar()}
          disabled={exportando !== null}
        >
          {exportando === 'png' ? 'Generando imagen…' : 'Descargar informe'}
        </button>
        <button
          type="button"
          className="btn btn--secundario"
          onClick={() => void compartir()}
          disabled={exportando !== null}
        >
          {exportando === 'compartir' ? 'Preparando…' : 'Compartir'}
        </button>
        <a className="btn btn--whatsapp" href={whatsapp} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
      </div>
      {aviso && (
        <p className="rumbo-reporte__exportar-aviso" role="status">
          {aviso}
        </p>
      )}

      <div className="rumbo-reporte__cuerpo">
        <section className="rumbo-reporte__bloque rumbo-reporte__bloque--finales">
        <div className="rumbo-reporte__bloque-cabecera">
          <div>
            <p className="sobrelinea">Selección del informe</p>
            <h2>Tres alternativas de estudio</h2>
          </div>
          <p className="rumbo-reporte__criterio">
            Se priorizan por <b>compatibilidad con tu perfil</b> y por cubrir áreas distintas, no por
            el orden en que quedaron en la mano. La información de cada carrera proviene del
            catálogo Manantial y se complementa con una referencia de sedes.
          </p>
        </div>

        {finales.length > 0 ? (
          <div className="rumbo-finales">
            {finales.map((final, indice) => {
              const item = carrera(final.carreraId);
              const art = cardArt(final.carreraId);
              const banda = bandaAfinidad(final.compatibilidad);
              const razones = razonesDe(final.desglose, item);
              return (
                <article
                  key={final.carreraId}
                  className="rumbo-final"
                  style={{ '--i': indice } as CSSProperties}
                >
                  <div className="rumbo-final__cinta">
                    <span className="rumbo-final__puesto">{indice + 1}</span>
                    <span className="rumbo-final__motivo">{final.motivo}</span>
                  </div>

                  <div className="rumbo-final__carta">
                    {art ? (
                      <img src={art} alt={item?.nombre ?? final.carreraId} loading="lazy" />
                    ) : (
                      <span className="rumbo-final__sin-arte">{item?.nombre ?? final.carreraId}</span>
                    )}
                  </div>

                  <div className="rumbo-final__cuerpo">
                    <h3>{item?.nombre ?? final.carreraId}</h3>
                    <p className="rumbo-final__meta">
                      {item?.tipo ?? 'Dato del catálogo'}
                      {item ? ` · ${item.area}` : ''}
                    </p>

                    <p className="rumbo-final__resumen">{resumenDe(item)}</p>

                    <div className="rumbo-final__compat">
                      <span>Afinidad con tu perfil</span>
                      <b>
                        {Number.isInteger(final.compatibilidad)
                          ? final.compatibilidad
                          : final.compatibilidad.toFixed(1)}
                        /12
                      </b>
                    </div>
                    <div className="rumbo-final__barra" aria-hidden="true">
                      <span style={{ width: `${Math.min(100, (final.compatibilidad / 12) * 100)}%` }} />
                    </div>
                    <span className={`rumbo-final__banda rumbo-final__banda--${banda.banda}`}>
                      {banda.etiqueta}
                    </span>

                    <ul className="rumbo-final__razones">
                      {razones.map((razon) => (
                        <li key={razon}>{razon}</li>
                      ))}
                    </ul>

                    {item && (
                      <dl className="rumbo-final__detalle">
                        <div>
                          <dt>Duración</dt>
                          <dd>{formatDuration(item.duracion_anios)}</dd>
                        </div>
                        <div>
                          <dt>Pensión mensual referencial</dt>
                          <dd>{formatPensionRange(item.pension_min, item.pension_max)}</dd>
                        </div>
                        <div>
                          <dt>Requisitos de ingreso</dt>
                          <dd>{item.requisitos.length > 0 ? unirLista(item.requisitos) : 'Por confirmar con la institución'}</dd>
                        </div>
                        <div>
                          <dt>Cursos relacionados</dt>
                          <dd>{item.cursos_relacionados.length > 0 ? unirLista(item.cursos_relacionados) : 'No detallados en el catálogo'}</dd>
                        </div>
                        <div>
                          <dt>Intereses afines</dt>
                          <dd>{item.intereses_afines.length > 0 ? unirLista(item.intereses_afines) : 'No detallados en el catálogo'}</dd>
                        </div>
                        <div>
                          <dt>Salidas laborales</dt>
                          <dd>{item.salidas_laborales.length > 0 ? unirLista(item.salidas_laborales) : 'No detalladas en el catálogo'}</dd>
                        </div>
                      </dl>
                    )}

                    {item && (
                      <div className="rumbo-final__ubicacion">
                        <span className="rumbo-final__ubicacion-icono" aria-hidden="true">
                          ◉
                        </span>
                        <div>
                          <b>Ubicación de las sedes</b>
                          <p>{describirUbicacion(evaluarUbicacion(item, partida.perfil.ciudad))}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p>La partida aún no tiene caminos finales.</p>
        )}

        {finales.length > 0 && finales.every((final) => final.compatibilidad < 8) && (
          <p className="rumbo-reporte__nota" role="status">
            Ninguna de las tres alternativas llega a una afinidad alta con tu perfil. Son las más
            cercanas que quedaron en tu mano: puedes conversarlas con calma o repetir el swipe
            priorizando las cartas que más encajen.
          </p>
        )}
      </section>

        <section className="rumbo-reporte__bloque rumbo-reporte__bloque--presiones">
        <div className="rumbo-reporte__bloque-cabecera rumbo-reporte__bloque-cabecera--fila">
          <div>
            <p className="sobrelinea">Lectura de la IA</p>
            <h2>Presiones y autonomía</h2>
          </div>
          {evaluacion && (
            <span className={`rumbo-presion__nivel rumbo-presion__nivel--${evaluacion.nivelPresion}`}>
              Presión {evaluacion.nivelPresion}
            </span>
          )}
        </div>

        {evaluacion ? (
          <div className="rumbo-presion">
            <div className="rumbo-presion__puntaje">
              <strong>{evaluacion.puntajeAutonomia}</strong>
              <span>/100 de autonomía</span>
            </div>
            <div className="rumbo-presion__barra" aria-hidden="true">
              <span style={{ width: `${evaluacion.puntajeAutonomia}%` }} />
            </div>
            <p>{evaluacion.lectura}</p>
            {evaluacion.recomendaciones.length > 0 && (
              <ul className="rumbo-presion__recomendaciones">
                {evaluacion.recomendaciones.map((recomendacion) => (
                  <li key={recomendacion}>{recomendacion}</li>
                ))}
              </ul>
            )}
            <p className="nota-pie">
              La IA evaluó las señales que confirmaste. Este índice es contextual: no modifica el
              puntaje de las rondas ni la selección de rutas.
            </p>
          </div>
        ) : (
          <p>
            Todavía no hay una lectura de presiones. Durante la Ronda 3 puedes abrir la Carta IA,
            confirmar las señales que sientas y volver a este informe.
          </p>
        )}
        </section>

        <aside className="rumbo-reporte__asistente" aria-label="Asistencia de la IA">
          <section className="rumbo-reporte__bloque rumbo-reporte__bloque--chat">
            <div>
              <p className="sobrelinea">Carta GUÍA</p>
              <h2>Habla con la IA sobre tu informe</h2>
            </div>
            <p>
              La IA ya conoce tus tres rutas, los resultados de las rondas y la lectura de presiones.
              Pregúntale lo que quieras para entender lo que obtuviste y cómo conversarlo.
            </p>
            <ChatInforme
              partida={partida}
              carreras={carreras}
              onEnviarChat={onEnviarChat}
            />
          </section>
        </aside>
      </div>

      {partida.senalesConfirmadas.length > 0 && (
        <section className="rumbo-reporte__bloque rumbo-reporte__bloque--conversacion">
          <h2>Para conversar en familia</h2>
          <p>
            La IA detectó y tú confirmaste estas señales:{' '}
            {partida.senalesConfirmadas.map((senal) => NOMBRE_SENAL[senal] ?? senal).join(', ')}. Pueden
            ser un buen punto de partida, sin juicios ni conclusiones apresuradas.
          </p>
        </section>
      )}

      <section className="rumbo-reporte__bloque">
        <h2>Fuentes y alcance del informe</h2>
        <p>
          Las tres alternativas se calculan a partir de los intereses, las notas, la preferencia y el
          presupuesto declarados en el perfil, junto con los datos del catálogo Manantial. La
          referencia de sedes es orientativa: confirma con cada institución la disponibilidad, la
          modalidad y el costo vigente antes de tomar una decisión.
        </p>
        <p>
          Este documento no evalúa el desempeño del estudiante ni reemplaza la orientación de un
          especialista. Su propósito es ordenar la conversación familiar y facilitar la comparación
          entre alternativas.
        </p>
      </section>

      <div className="rumbo-reporte__acciones">
        <button type="button" className="btn btn--primario btn--ancho" onClick={onReiniciar}>
          Jugar otra partida
        </button>
        <button type="button" className="btn btn--fantasma btn--ancho" onClick={onInicio}>
          Volver al inicio
        </button>
      </div>

      <p className="fuente">
        Informe generado el {fecha} · Datos del catálogo Manantial · Sedes referenciales · Documento
        orientativo
      </p>
    </div>
  );
}
