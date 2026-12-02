import { useEffect, useState } from 'react';
import type { Carrera } from '../../lib/types.ts';
import type { ResultadoRonda as Resultado } from '../../lib/rumbo/types.ts';
import { CATALOGO_COMBOS } from '../../lib/rumbo/combos.ts';

function prefiereReducido(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function useConteo(objetivo: number, duracion = 1100): number {
  const [valor, setValor] = useState(() => (prefiereReducido() ? objetivo : 0));

  useEffect(() => {
    if (prefiereReducido()) return;
    let frame = 0;
    const inicio = performance.now();
    const paso = (ahora: number) => {
      const avance = Math.min(1, (ahora - inicio) / duracion);
      const suave = 1 - Math.pow(1 - avance, 3);
      setValor(Math.round(objetivo * suave * 10) / 10);
      if (avance < 1) frame = requestAnimationFrame(paso);
    };
    frame = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(frame);
  }, [objetivo, duracion]);

  return valor;
}

export function ResultadoRonda({
  resultado,
  carreras,
  esUltima,
  ocupado,
  onSiguiente,
}: {
  resultado: Resultado;
  carreras: Carrera[];
  esUltima: boolean;
  ocupado: boolean;
  onSiguiente: () => void;
}) {
  const score = useConteo(resultado.score, 1200);
  const nombre = (id: string) => carreras.find((carrera) => carrera.id === id)?.nombre ?? id;

  const fichasTotales = resultado.porCarta.reduce(
    (suma, carta) => suma + carta.fichas + (carta.bonoPlano ?? 0),
    0,
  );
  const multiplicadorGlobal = Math.max(1, ...resultado.porCarta.map((carta) => carta.multiplicador ?? 1));
  const fichasContadas = useConteo(fichasTotales, 700);

  return (
    <section
      className={`rumbo-resultado${resultado.alcanzo ? ' rumbo-resultado--ok' : ' rumbo-resultado--warn'}`}
      aria-label={`Resultado de la ronda ${resultado.ronda}`}
    >
      <div className="rumbo-resultado__cabecera">
        <div>
          <p className="sobrelinea">Ronda {resultado.ronda} · resultado</p>
          <h2>{resultado.alcanzo ? 'Meta alcanzada' : 'No llegaste a la meta'}</h2>
        </div>
        <div className="rumbo-resultado__total">
          <strong>{score.toFixed(1)}</strong>
          <span>/ {resultado.meta}</span>
        </div>
      </div>

      <div className="rumbo-resultado__barra" aria-hidden="true">
        <span
          style={{
            width: `${Math.min(100, (resultado.score / resultado.meta) * 100)}%`,
          }}
        />
      </div>

      <div className="rumbo-balatro" aria-label="Cómo se armó el puntaje de la ronda">
        <div className="rumbo-balatro__tira">
          <span className="rumbo-balatro__fichas" title="Fichas sumadas de tus cartas">
            <small>fichas</small>
            {fichasContadas.toFixed(1)}
          </span>
          <span className="rumbo-balatro__signo" aria-hidden="true">
            ×
          </span>
          <span
            className={`rumbo-balatro__mult${multiplicadorGlobal > 1 ? ' rumbo-balatro__mult--activo' : ''}`}
            title="Multiplicador de los combos activos"
          >
            <small>multiplicador</small>
            {multiplicadorGlobal.toFixed(2)}
          </span>
          <span className="rumbo-balatro__signo" aria-hidden="true">
            =
          </span>
          <strong
            className={`rumbo-balatro__score${resultado.alcanzo ? ' rumbo-balatro__score--ok' : ' rumbo-balatro__score--warn'}`}
          >
            {score.toFixed(1)}
          </strong>
        </div>

        <ul className="rumbo-balatro__cartas">
          {resultado.porCarta.map((carta, indice) => {
            const mult = carta.multiplicador ?? 1;
            return (
              <li
                key={carta.carreraId}
                className={`rumbo-balatro__carta${
                  mult > 1 ? ' rumbo-balatro__carta--combo' : ''
                }${carta.fichas === 0 ? ' rumbo-balatro__carta--cero' : ''}`}
                style={{ animationDelay: `${indice * 110}ms` }}
              >
                <b>{nombre(carta.carreraId)}</b>
                <span className="rumbo-balatro__carta-numeros">
                  <span className="rumbo-balatro__chip-num">
                    {carta.fichas.toFixed(1)}
                    {(carta.bonoPlano ?? 0) > 0 && (
                      <em> + {carta.bonoPlano?.toFixed(1)}</em>
                    )}
                  </span>
                  <span className="rumbo-balatro__chip-mult">×{mult.toFixed(2)}</span>
                </span>
                {carta.combos.length > 0 && (
                  <span className="rumbo-resultado__combos-carta">{carta.combos.join(' · ')}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {resultado.combos.length > 0 ? (
        <div className="rumbo-resultado__combos">
          <p className="sobrelinea">Combos de la ronda</p>
          <div className="rumbo-resultado__combos-fila">
            {resultado.combos.map((combo, indice) => {
              const meta = CATALOGO_COMBOS.find((item) => item.id === combo.id);
              const efecto =
                combo.multiplicador !== undefined
                  ? `×${(1 + combo.multiplicador).toFixed(2)} fichas`
                  : combo.bonoPlano !== undefined
                    ? `+${combo.bonoPlano} fichas`
                    : meta?.efecto ?? 'combo activo';
              return (
                <span
                  key={combo.id}
                  className="rumbo-combo-chip"
                  style={{ animationDelay: `${300 + indice * 140}ms` }}
                >
                  <span className="rumbo-combo-chip__icono" aria-hidden="true">
                    {meta?.icono ?? '✦'}
                  </span>
                  <span className="rumbo-combo-chip__texto">
                    <b>{combo.nombre}</b>
                    <small>{efecto}</small>
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="nota-pie">
          Esta vez no se activó ningún combo. Puedes intentarlo en la siguiente ronda.
        </p>
      )}

      {!resultado.alcanzo && (
        <p className="rumbo-resultado__aviso">
          No alcanzaste la meta de la Ronda {resultado.ronda}. La partida sigue y el reporte lo dirá con
          honestidad: esto es información, no un castigo.
        </p>
      )}

      <button
        type="button"
        className="btn btn--primario btn--ancho"
        onClick={onSiguiente}
        disabled={ocupado}
      >
        {esUltima ? 'Ver mi reporte' : `Continuar a la Ronda ${resultado.ronda + 1}`}
      </button>
    </section>
  );
}
