import { useEffect, useRef, useState } from 'react';
import type { Carrera } from '../../lib/types.ts';
import type { PartidaRumbo } from '../../lib/rumbo/types.ts';
import { cardArt } from '../../lib/assets.ts';

interface Mensaje {
  autor: 'jugador' | 'ia';
  texto: string;
  fallo?: boolean;
}

const PREGUNTAS = [
  'Explícame mi informe',
  '¿Por qué estas tres carreras?',
  'Compárame las tres rutas',
  '¿Cómo hablo con mi familia?',
];

const RESPUESTA_SIN_CONEXION =
  'No pude conectar con la IA en este momento. Tu informe sigue disponible; vuelve a intentarlo en un rato.';

function introDe(partida: PartidaRumbo, carreras: Carrera[]): string {
  const nombres = partida.finales.map(
    (id) => carreras.find((carrera) => carrera.id === id)?.nombre ?? id,
  );
  const rondas = partida.resultados
    .map((resultado) => {
      const estado = resultado.alcanzo ? 'cumplida' : 'no cumplida';
      return `Ronda ${resultado.ronda}: ${resultado.score.toFixed(1)}/${resultado.meta} (${estado})`;
    })
    .join(' · ');
  const rutas = nombres.length
    ? `Tus rutas fueron ${nombres.join(', ')}.`
    : 'Tu informe aún no tiene rutas finales.';
  return `${rutas}${rondas ? ` ${rondas}.` : ''} Puedo explicarte cualquiera de las tres, contarte cómo se calculó el resultado o ayudarte a preparar la conversación familiar.`;
}

/**
 * Chat del informe final. El servidor recibe el mismo `ENVIAR_CHAT` y, al
 * estar la partida en fase REPORTE, responde con todo el contexto del informe.
 */
export function ChatInforme({
  partida,
  carreras,
  onEnviarChat,
}: {
  partida: PartidaRumbo;
  carreras: Carrera[];
  onEnviarChat: (mensaje: string) => Promise<{ texto: string } | null>;
}) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([
    { autor: 'ia', texto: introDe(partida, carreras) },
  ]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const refChat = useRef<HTMLDivElement>(null);

  const rutas = partida.finales.flatMap((id) => {
    const carrera = carreras.find((item) => item.id === id);
    return carrera ? [carrera] : [];
  });
  const evaluacion = partida.evaluacionPresiones;
  const preguntas = [
    ...PREGUNTAS,
    ...rutas.map((carrera) => `Explícame ${carrera.nombre}`),
  ];

  useEffect(() => {
    refChat.current?.scrollTo({ top: refChat.current.scrollHeight, behavior: 'smooth' });
  }, [mensajes, enviando]);

  async function enviar(textoDirecto?: string) {
    const limpio = (textoDirecto ?? texto).trim();
    if (!limpio || enviando) return;
    setTexto('');
    setMensajes((previos) => [...previos, { autor: 'jugador', texto: limpio }]);
    setEnviando(true);
    try {
      const respuesta = await onEnviarChat(limpio);
      setMensajes((previos) => [
        ...previos,
        respuesta
          ? { autor: 'ia', texto: respuesta.texto }
          : { autor: 'ia', texto: RESPUESTA_SIN_CONEXION, fallo: true },
      ]);
    } catch {
      setMensajes((previos) => [
        ...previos,
        { autor: 'ia', texto: RESPUESTA_SIN_CONEXION, fallo: true },
      ]);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="rumbo-chat-informe">
      <div className="rumbo-chat-informe__contexto" aria-label="Lo que la IA conoce de tu partida">
        {rutas.length > 0 && (
          <ul className="rumbo-chat-informe__rutas">
            {rutas.map((carrera) => {
              const art = cardArt(carrera.id);
              return (
                <li key={carrera.id} className="rumbo-chat-informe__ruta">
                  {art ? (
                    <img src={art} alt="" width={26} height={37} loading="lazy" />
                  ) : (
                    <span className="rumbo-chat-informe__ruta-vacia" aria-hidden="true" />
                  )}
                  <span>{carrera.nombre}</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="rumbo-chat-informe__datos">
          {partida.resultados.length > 0 && (
            <>
              Rondas:{' '}
              {partida.resultados
                .map((resultado) => `R${resultado.ronda} ${resultado.score.toFixed(1)}/${resultado.meta}`)
                .join(' · ')}
            </>
          )}
          {evaluacion && (
            <>
              {partida.resultados.length > 0 ? ' · ' : ''}
              Autonomía {evaluacion.puntajeAutonomia}/100
            </>
          )}
        </p>
      </div>

      <div className="rumbo-chat-informe__chat" ref={refChat} aria-live="polite" aria-busy={enviando}>
        {mensajes.map((mensaje, indice) => (
          <div
            key={`${mensaje.autor}-${indice}`}
            className={`rumbo-chat-informe__mensaje rumbo-chat-informe__mensaje--${mensaje.autor}`}
          >
            <span className="rumbo-chat-informe__autor" aria-hidden="true">
              {mensaje.autor === 'jugador' ? 'Tú' : 'GUÍA'}
            </span>
            <p
              className={`rumbo-ia__burbuja rumbo-ia__burbuja--${mensaje.autor}${
                mensaje.fallo ? ' rumbo-ia__burbuja--fallo' : ''
              }`}
              style={{ animationDelay: `${Math.min(indice, 6) * 40}ms` }}
            >
              {mensaje.texto}
            </p>
          </div>
        ))}
        {enviando && (
          <div className="rumbo-chat-informe__mensaje rumbo-chat-informe__mensaje--ia">
            <span className="rumbo-chat-informe__autor" aria-hidden="true">
              GUÍA
            </span>
            <p className="rumbo-ia__burbuja rumbo-ia__burbuja--ia rumbo-ia__burbuja--pensando">
              Pensando<span aria-hidden="true">…</span>
            </p>
          </div>
        )}
      </div>

      <div className="rumbo-ia__sugerencias" aria-label="Preguntas sobre el informe">
        {preguntas.map((pregunta) => (
          <button
            key={pregunta}
            type="button"
            className="rumbo-ia__sugerencia-btn"
            onClick={() => void enviar(pregunta)}
            disabled={enviando}
          >
            {pregunta}
          </button>
        ))}
      </div>

      <label className="campo">
        <span>Tu pregunta sobre el informe</span>
        <textarea
          value={texto}
          onChange={(event) => setTexto(event.target.value)}
          rows={2}
          maxLength={500}
          placeholder="Ej. no entiendo por qué quedó esta carrera"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void enviar();
            }
          }}
        />
      </label>
      <button
        type="button"
        className="btn btn--primario btn--ancho"
        onClick={() => void enviar()}
        disabled={enviando || !texto.trim()}
      >
        {enviando ? 'Pensando…' : 'Preguntar a la IA'}
      </button>
      <p className="nota-pie">
        La IA conoce tus rutas, tus rondas y la lectura de presiones. Sus respuestas son
        orientativas y no cambian el informe.
      </p>
    </div>
  );
}
