import { useEffect, useRef, useState } from 'react';
import type { Carrera, Perfil } from '../../lib/types.ts';
import type { PartidaRumbo, SenalContexto } from '../../lib/rumbo/types.ts';
import type { ConsejoIA, RespuestaIA } from '../../state/useRumbo.ts';
import { RUMBO_CONFIG } from '../../lib/rumbo/rumbo.config.ts';
import { calcularDesglose } from '../../lib/engine/score.ts';
import { formatSoles } from '../../lib/utils/format.ts';
import { cartaIA } from '../../lib/assets.ts';
import { BottomSheet } from '../BottomSheet.tsx';

const ETIQUETA_SENAL: Record<SenalContexto, string> = {
  decision_propia: 'Decisión propia',
  presion_familiar: 'Presión familiar',
  estereotipo_de_genero: 'Estereotipo de género',
  estereotipo_de_prestigio: 'Estereotipo de prestigio',
  miedo_economico: 'Miedo económico',
  sin_informacion: 'Falta de información',
};

interface MensajeChat {
  autor: 'jugador' | 'ia';
  texto: string;
}

const PREGUNTAS_RAPIDAS = [
  '¿Qué carta me conviene más?',
  '¿Por qué no llegué a la meta?',
  'Explícame los combos de esta ronda',
  '¿Cómo veo mi presupuesto?',
];

function analisisDePartida(partida: PartidaRumbo, carreras: Carrera[]) {
  const ranking = partida.mano
    .map((carta) => {
      const carrera = carreras.find((item) => item.id === carta.carreraId);
      return carrera ? { carrera, desglose: calcularDesglose(carrera, partida.perfil) } : null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((a, b) => b.desglose.total - a.desglose.total);
  const ultimo = partida.resultados.at(-1);
  const activas = partida.mano.filter((carta) => carta.estado === 'activa').length;
  const lineas = [
    `Ronda ${partida.ronda} · meta ${RUMBO_CONFIG.metas[partida.ronda]} puntos · ${activas} cartas activas.`,
  ];
  if (ranking[0]) {
    lineas.push(
      `La carta más afín es ${ranking[0].carrera.nombre} (${ranking[0].desglose.total.toFixed(1)}/12).`,
    );
  }
  if (ranking.length > 1) {
    const ultima = ranking.at(-1);
    if (ultima && ultima.carrera.id !== ranking[0].carrera.id) {
      lineas.push(
        `La que menos encaja es ${ultima.carrera.nombre} (${ultima.desglose.total.toFixed(1)}/12).`,
      );
    }
  }
  if (ultimo) {
    lineas.push(
      ultimo.alcanzo
        ? `Ronda ${ultimo.ronda}: ${ultimo.score.toFixed(1)}/${ultimo.meta}, meta alcanzada.`
        : `Ronda ${ultimo.ronda}: ${ultimo.score.toFixed(1)}/${ultimo.meta}, faltaron ${(ultimo.meta - ultimo.score).toFixed(1)} puntos.`,
    );
  }
  return lineas;
}

function resumenPerfil(perfil: Perfil): string[] {
  const lineas: string[] = [];
  if (perfil.intereses.length) {
    lineas.push(`Intereses: ${perfil.intereses.slice(0, 4).join(', ')}.`);
  }
  lineas.push(`Presupuesto: ${formatSoles(perfil.presupuesto)} al mes.`);
  if (perfil.preferencia) lineas.push(`Prefieres: ${perfil.preferencia}.`);
  return lineas;
}

export function CartaIA({
  open,
  partida,
  carreras,
  consejo,
  foco = null,
  puedeConsejo,
  puedeChat,
  ocupado,
  onCerrar,
  onPedirConsejo,
  onEnviarChat,
  onConfirmarSenales,
}: {
  open: boolean;
  partida: PartidaRumbo;
  carreras: Carrera[];
  consejo: ConsejoIA | null;
  foco?: 'hablar' | 'consejo' | null;
  puedeConsejo: boolean;
  puedeChat: boolean;
  ocupado: boolean;
  onCerrar: () => void;
  onPedirConsejo: () => Promise<ConsejoIA | null>;
  onEnviarChat: (mensaje: string) => Promise<RespuestaIA | null>;
  onConfirmarSenales: (ids: SenalContexto[]) => void;
}) {
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [propuestas, setPropuestas] = useState<SenalContexto[]>([]);
  const [elegidas, setElegidas] = useState<SenalContexto[]>([]);
  const [consejos, setConsejos] = useState<string[]>([]);
  const refConsejo = useRef<HTMLElement>(null);
  const refChat = useRef<HTMLDivElement>(null);
  const sembrado = useRef(false);

  const nombre = (id: string) => carreras.find((carrera) => carrera.id === id)?.nombre ?? id;
  const usados = partida.consejosPorRonda[partida.ronda] ?? 0;
  const totalConsejos = RUMBO_CONFIG.comodines.consejoIA;
  const restantes = Math.max(0, totalConsejos - usados);
  const analisis = analisisDePartida(partida, carreras);
  const perfil = resumenPerfil(partida.perfil);

  useEffect(() => {
    if (!open || foco !== 'consejo') return;
    refConsejo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [open, foco]);

  useEffect(() => {
    if (open && !sembrado.current) {
      sembrado.current = true;
      setMensajes(
        partida.mensajesChat
          .filter((mensaje) => mensaje.autor === 'jugador')
          .map((mensaje) => ({ autor: 'jugador' as const, texto: mensaje.texto })),
      );
    }
  }, [open, partida.mensajesChat]);

  useEffect(() => {
    refChat.current?.scrollTo({ top: refChat.current.scrollHeight, behavior: 'smooth' });
  }, [mensajes, enviando]);

  async function pedirConsejo() {
    const nuevo = await onPedirConsejo();
    if (nuevo) {
      setConsejos((previos) =>
        previos.includes(nuevo.texto) ? previos : [...previos, nuevo.texto],
      );
    }
  }

  async function enviar(textoDirecto?: string) {
    const limpio = (textoDirecto ?? texto).trim();
    if (!limpio || ocupado || !puedeChat) return;
    setTexto('');
    setMensajes((previos) => [...previos, { autor: 'jugador', texto: limpio }]);
    setEnviando(true);
    try {
      const respuesta = await onEnviarChat(limpio);
      if (respuesta) {
        setMensajes((previos) => [...previos, { autor: 'ia', texto: respuesta.texto }]);
        setPropuestas(respuesta.senalesPropuestas);
        setElegidas(respuesta.senalesPropuestas);
      }
    } finally {
      setEnviando(false);
    }
  }

  function alternarSenal(senal: SenalContexto) {
    setElegidas((previas) =>
      previas.includes(senal) ? previas.filter((item) => item !== senal) : [...previas, senal],
    );
  }

  return (
    <BottomSheet
      open={open}
      title="Carta IA"
      onClose={onCerrar}
      ancho="alto"
      variante="lateral"
    >
      <div className="rumbo-ia rumbo-ia--chat">
        <div className="rumbo-ia__intro">
          <img className="rumbo-ia__carta" src={cartaIA} alt="Carta GUÍA de RUMBO" width={48} height={68} />
          <div>
            <p className="sobrelinea">Carta GUÍA · en vivo</p>
            <p>
              Leo tu perfil y tu mesa para orientarte. <b>Yo no puntúo</b>: el score lo calcula el
              juego con tus cartas.
            </p>
          </div>
        </div>

        <p className="rumbo-ia__pista-arrastre">
          Arrastra la cabecera para moverme, o minimízame para seguir jugando.
        </p>

        <section className="rumbo-ia__analisis" aria-label="Análisis de tu partida">
          <p className="sobrelinea">Lo que veo en tu partida</p>
          <ul>
            {analisis.map((linea) => (
              <li key={linea}>{linea}</li>
            ))}
          </ul>
          <p className="rumbo-ia__perfil">{perfil.join(' ')}</p>
        </section>

        <section className="rumbo-ia__bloque rumbo-ia__bloque--chat" aria-label="Conversación con la IA">
          <div className="rumbo-ia__bloque-cabecera">
            <h3>Hablar</h3>
            <span className="chip chip--aqua">Siempre disponible</span>
          </div>

          <div className="rumbo-ia__chat" ref={refChat} aria-live="polite">
            {mensajes.length === 0 && (
              <p className="rumbo-ia__chat-vacio">
                Pregúntame por una carta, por tu presupuesto o por lo que sentiste en la última
                ronda. Te respondo con lo que hay en tu mesa, no con veredictos.
              </p>
            )}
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

          <div className="rumbo-ia__sugerencias" aria-label="Preguntas rápidas">
            {PREGUNTAS_RAPIDAS.map((pregunta) => (
              <button
                key={pregunta}
                type="button"
                className="rumbo-ia__sugerencia-btn"
                onClick={() => void enviar(pregunta)}
                disabled={ocupado || enviando || !puedeChat}
              >
                {pregunta}
              </button>
            ))}
          </div>

          <label className="campo">
            <span>Tu mensaje</span>
            <textarea
              value={texto}
              onChange={(event) => setTexto(event.target.value)}
              rows={2}
              maxLength={500}
              placeholder="Ej. me preocupa el costo y lo que dirá mi familia"
              disabled={!puedeChat}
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
            disabled={ocupado || enviando || !puedeChat || !texto.trim()}
          >
            Enviar
          </button>
        </section>

        <section ref={refConsejo} className="rumbo-ia__bloque" aria-label="Consejo de la IA">
          <div className="rumbo-ia__bloque-cabecera">
            <h3>Consejos de la ronda</h3>
            <span className={`chip${restantes > 0 ? ' chip--aqua' : ''}`}>
              {usados}/{totalConsejos}
            </span>
          </div>

          {consejos.length > 0 ? (
            <ol className="rumbo-ia__consejos">
              {consejos.map((item, indice) => (
                <li key={`${indice}-${item.slice(0, 12)}`} style={{ animationDelay: `${indice * 70}ms` }}>
                  <span className="rumbo-ia__consejo-numero">{indice + 1}</span>
                  <p>{item}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="nota-pie">
              Cada ronda trae 5 consejos cortos: uno por carta, costo, combo y meta.
            </p>
          )}

          {consejo?.sugerenciaSoltar && (
            <p className="rumbo-ia__sugerencia">
              Sugerencia a revisar: <b>{nombre(consejo.sugerenciaSoltar)}</b>
            </p>
          )}

          <button
            type="button"
            className="btn btn--secundario btn--ancho"
            onClick={() => void pedirConsejo()}
            disabled={ocupado || !puedeConsejo}
          >
            {restantes > 0 ? `Pedir otro consejo (${restantes})` : 'Consejos de esta ronda usados'}
          </button>
        </section>

        {partida.ronda === 3 && propuestas.length > 0 && (
          <section className="rumbo-ia__bloque" aria-label="Señales de contexto">
            <h3>¿Esto se parece a lo que sientes?</h3>
            <p className="nota-pie">
              La IA propuso estas señales. Confírmalas o corrígelas; ninguna resta puntos.
            </p>
            <div className="rumbo-ia__senales">
              {propuestas.map((senal) => (
                <label key={senal} className="rumbo-ia__senal">
                  <input
                    type="checkbox"
                    checked={elegidas.includes(senal)}
                    onChange={() => alternarSenal(senal)}
                  />
                  <span>{ETIQUETA_SENAL[senal]}</span>
                </label>
              ))}
            </div>
            <button
              type="button"
              className="btn btn--secundario btn--ancho"
              disabled={ocupado}
              onClick={() => onConfirmarSenales(elegidas)}
            >
              Confirmar señales
            </button>
          </section>
        )}

        {partida.senalesConfirmadas.length > 0 && (
          <p className="rumbo-ia__confirmadas">
            Confirmadas: {partida.senalesConfirmadas.map((senal) => ETIQUETA_SENAL[senal]).join(' · ')}
          </p>
        )}

        <p className="nota-pie">
          Datos del catálogo Manantial. La conversación no se guarda al cerrar la partida.
        </p>
      </div>
    </BottomSheet>
  );
}
