import { useEffect, useRef, useState } from 'react';
import type { Carrera } from '../../lib/types.ts';
import type { PartidaRumbo } from '../../lib/rumbo/types.ts';

interface Mensaje {
  autor: 'jugador' | 'ia';
  texto: string;
}

const PREGUNTAS = [
  'Explícame mi informe',
  '¿Por qué estas tres carreras?',
  '¿Cómo hablo con mi familia?',
  '¿Qué hago con la presión que siento?',
];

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
        {
          autor: 'ia',
          texto:
            respuesta?.texto ??
            'No pude conectar con la IA en este momento. Tu informe sigue disponible; vuelve a intentarlo en un rato.',
        },
      ]);
    } catch {
      setMensajes((previos) => [
        ...previos,
        {
          autor: 'ia',
          texto:
            'No pude conectar con la IA en este momento. Tu informe sigue disponible; vuelve a intentarlo en un rato.',
        },
      ]);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="rumbo-chat-informe">
      <div className="rumbo-chat-informe__chat" ref={refChat} aria-live="polite">
        {mensajes.map((mensaje, indice) => (
          <p
            key={`${mensaje.autor}-${indice}`}
            className={`rumbo-ia__burbuja rumbo-ia__burbuja--${mensaje.autor}`}
            style={{ animationDelay: `${Math.min(indice, 6) * 40}ms` }}
          >
            {mensaje.texto}
          </p>
        ))}
        {enviando && (
          <p className="rumbo-ia__burbuja rumbo-ia__burbuja--ia rumbo-ia__burbuja--pensando">
            Pensando<span aria-hidden="true">…</span>
          </p>
        )}
      </div>

      <div className="rumbo-ia__sugerencias" aria-label="Preguntas sobre el informe">
        {PREGUNTAS.map((pregunta) => (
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
