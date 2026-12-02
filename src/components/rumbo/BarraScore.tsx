import type { ResultadoRonda, Ronda } from '../../lib/rumbo/types.ts';
import { RUMBO_CONFIG } from '../../lib/rumbo/rumbo.config.ts';

/**
 * Cabecera de la mesa: marca, número de ronda y marcador. Sin barra de pasos:
 * en el tablero solo importan la mano, los comodines, el mazo y la Carta IA.
 */
export function BarraScore({
  ronda,
  resultado,
  onInicio,
  onNueva,
  onAbrirIA,
}: {
  ronda: Ronda;
  resultado?: ResultadoRonda;
  onInicio: () => void;
  onNueva: () => void;
  onAbrirIA: () => void;
}) {
  const meta = resultado?.meta ?? RUMBO_CONFIG.metas[ronda];
  const score = resultado?.score ?? null;
  const porcentaje = score === null ? 0 : Math.min(100, (score / meta) * 100);
  const alcanzo = score !== null && score >= meta;

  return (
    <header className="rumbo-cabecera">
      <div className="rumbo-cabecera__acciones">
        <button
          type="button"
          className="btn-icono rumbo-cabecera__ia"
          onClick={onAbrirIA}
          aria-label="Hablar con la Carta IA"
          title="Hablar con la Carta IA"
        >
          IA
        </button>
        <button type="button" className="btn-icono" onClick={onInicio} aria-label="Volver al inicio">
          ⌂
        </button>
        <button type="button" className="btn-icono" onClick={onNueva} aria-label="Nueva partida">
          ↺
        </button>
      </div>

      <h1 className="rumbo-marca">RUMBO</h1>
      <p className="rumbo-cabecera__ronda">Ronda {ronda}</p>

      <div
        className={`rumbo-score${alcanzo ? ' rumbo-score--ok' : ''}${
          score !== null && !alcanzo ? ' rumbo-score--warn' : ''
        }`}
      >
        <div className="rumbo-score__cifras">
          <span className="rumbo-score__label">Score</span>
          <strong className={`rumbo-score__valor${score === null ? ' rumbo-score__valor--vacio' : ''}`}>
            {score === null ? '—' : score.toFixed(1)}
          </strong>
          <span className="rumbo-score__meta">/ {meta}</span>
        </div>
        <div
          className="rumbo-score__barra"
          role="progressbar"
          aria-label="Progreso del score frente a la meta"
          aria-valuemin={0}
          aria-valuemax={meta}
          aria-valuenow={score ?? 0}
        >
          <span style={{ width: `${porcentaje}%` }} />
        </div>
      </div>
    </header>
  );
}
