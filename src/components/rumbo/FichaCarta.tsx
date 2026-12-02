import type { Carrera, Desglose } from '../../lib/types.ts';
import type { EstadoCarta } from '../../lib/rumbo/types.ts';
import { bandaAfinidad } from '../../lib/engine/score.ts';
import { cardArt } from '../../lib/assets.ts';
import { formatDuration, formatSoles } from '../../lib/utils/format.ts';

const ESTADO_TEXTO: Record<EstadoCarta, string> = {
  activa: 'En juego',
  banca: 'Banca · no puntúa',
  lastre: 'Lastre · aporta 25 %',
};

const FACTORES: Array<{ clave: keyof Desglose; label: string; max: number }> = [
  { clave: 'intereses', label: 'Interés', max: 4 },
  { clave: 'academico', label: 'Académico', max: 3 },
  { clave: 'presupuesto', label: 'Presupuesto', max: 3 },
  { clave: 'preferencia', label: 'Contexto', max: 2 },
];

/**
 * Ficha lateral de la carta seleccionada: arte, datos del catálogo y el
 * desglose /12 que explica de dónde sale su compatibilidad.
 */
export function FichaCarta({
  carrera,
  desglose,
  estado,
  fichas,
  ronda,
  mostrarCompatibilidad = false,
  onAlternarCompatibilidad,
}: {
  carrera?: Carrera;
  desglose?: Desglose;
  estado?: EstadoCarta;
  fichas?: number;
  ronda: number;
  mostrarCompatibilidad?: boolean;
  onAlternarCompatibilidad?: () => void;
}) {
  if (!carrera) {
    return (
      <aside className="rumbo-ficha rumbo-ficha--vacia" aria-label="Detalle de la carta">
        <p className="sobrelinea">Tu carta</p>
        <p className="nota-pie">Toca una carta de tu mano para ver su costo, duración y desglose.</p>
      </aside>
    );
  }

  const art = cardArt(carrera.id);
  const banda = desglose ? bandaAfinidad(desglose.total) : null;

  return (
    <aside className="rumbo-ficha" aria-label={`Detalle de ${carrera.nombre}`}>
      <div className="rumbo-ficha__carta">
        {art ? (
          <img className="rumbo-ficha__arte" src={art} alt="" draggable={false} />
        ) : (
          <span className="rumbo-ficha__arte rumbo-ficha__arte--color" style={{ background: carrera.color }} />
        )}
        <div className="rumbo-ficha__datos">
          <p className="sobrelinea">
            {estado ? ESTADO_TEXTO[estado] : `${carrera.tipo}`}
          </p>
          <h2>{carrera.nombre}</h2>
          <p className="rumbo-ficha__meta">
            {carrera.tipo} · {carrera.area}
          </p>
          <p className="rumbo-ficha__meta">
            {formatSoles(carrera.pension_min)} – {formatSoles(carrera.pension_max)}/mes ·{' '}
            {formatDuration(carrera.duracion_anios)}
          </p>
          {carrera.pension_min === 0 && (
            <p className="rumbo-ficha__publica">
              Opción pública disponible · Requiere examen de admisión
            </p>
          )}
        </div>
      </div>

      {desglose && onAlternarCompatibilidad && (
        <button
          type="button"
          className="btn btn--pequeno btn--fantasma rumbo-ficha__ver"
          onClick={onAlternarCompatibilidad}
          aria-expanded={mostrarCompatibilidad}
        >
          {mostrarCompatibilidad ? 'Ocultar compatibilidad' : 'Ver compatibilidad /12'}
        </button>
      )}

      {desglose && mostrarCompatibilidad && (
        <>
          <div className="rumbo-ficha__cabecera">
            <p className="sobrelinea">Compatibilidad con tu perfil</p>
            <span className="rumbo-ficha__total">{desglose.total.toFixed(1)}/12</span>
          </div>
          {banda && (
            <p className={`rumbo-ficha__banda rumbo-ficha__banda--${banda.banda}`}>
              {banda.etiqueta}
            </p>
          )}
          <dl className="desglose">
            {FACTORES.map((factor) => {
              const valor = Number(desglose[factor.clave] ?? 0);
              const proporcion = valor / factor.max;
              const tono = proporcion >= 0.7 ? 'alta' : proporcion >= 0.4 ? 'media' : 'baja';
              return (
                <div key={factor.clave} className="desglose__fila">
                  <dt>{factor.label}</dt>
                  <div className="desglose__barra" aria-hidden="true">
                    <span
                      className={`desglose__relleno desglose__relleno--${tono}`}
                      style={{ width: `${Math.min(100, proporcion * 100)}%` }}
                    />
                  </div>
                  <dd>
                    {valor.toFixed(1)}
                    <small>/{factor.max}</small>
                  </dd>
                </div>
              );
            })}
          </dl>
          {fichas !== undefined && (
            <p className="rumbo-ficha__aporte">
              En la ronda {ronda} aportó <b>+{fichas.toFixed(1)} fichas</b>.
            </p>
          )}
          <p className="nota-pie">
            Es una referencia, no una recomendación: sirve para comparar, no para elegir por ti. El
            desglose se calcula con tus datos del perfil.
          </p>
        </>
      )}
    </aside>
  );
}
