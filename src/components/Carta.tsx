import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import type { Carrera, Desglose, Fase } from '../lib/types.ts';
import { cardArt } from '../lib/assets.ts';
import { formatDuration, formatSoles } from '../lib/utils/format.ts';

export type FaseCarta = Fase | 'DETALLE';

export interface CartaProps {
  carrera: Carrera;
  desglose?: Desglose;
  fase?: FaseCarta;
  variant?: 'completa' | 'mini';
  seleccionada?: boolean;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
}

function Chip({ children, tono = 'neutro' }: { children: ReactNode; tono?: string }) {
  return <span className={`chip chip--${tono}`}>{children}</span>;
}

function Cursos({ carrera, desglose }: { carrera: Carrera; desglose?: Desglose }) {
  const cursos = desglose?.detalle.cursos ?? [];
  return (
    <div className="carta__franjas">
      <p className="carta__franja-titulo">Cursos que se relacionan</p>
      <ul className="carta__cursos">
        {cursos.slice(0, 3).map((curso) => (
          <li key={curso.curso} className={curso.nota ? `nota nota--${curso.nota}` : 'nota'}>
            <span>{curso.curso}</span>
            <b>{curso.nota ?? '—'}</b>
          </li>
        ))}
        {cursos.length === 0 &&
          carrera.cursos_relacionados.slice(0, 3).map((curso) => (
            <li key={curso} className="nota">
              <span>{curso}</span>
              <b>—</b>
            </li>
          ))}
      </ul>
    </div>
  );
}

function Cifras({ carrera }: { carrera: Carrera }) {
  return (
    <div className="carta__franjas">
      <p className="carta__franja-titulo">Pensión y duración</p>
      <p className="carta__cifras">
        <b>{formatSoles(carrera.pension_min)}</b>
        <span>– {formatSoles(carrera.pension_max)}</span>
      </p>
      <p className="carta__franja-texto">
        {formatDuration(carrera.duracion_anios)} · {carrera.tipo}
      </p>
    </div>
  );
}

function Requisitos({ carrera }: { carrera: Carrera }) {
  return (
    <div className="carta__franjas">
      <p className="carta__franja-titulo">Requisitos</p>
      <ul className="carta__requisitos">
        {carrera.requisitos.slice(0, 3).map((requisito) => (
          <li key={requisito}>{requisito}</li>
        ))}
        {carrera.requisitos.length === 0 && <li>Revisa la fuente oficial.</li>}
      </ul>
    </div>
  );
}

function Franjas({
  carrera,
  desglose,
  fase,
}: {
  carrera: Carrera;
  desglose?: Desglose;
  fase: FaseCarta;
}) {
  if (fase === 'SWIPE') {
    return (
      <div className="carta__franjas">
        <p className="carta__franja-titulo">Salidas laborales</p>
        <p className="carta__franja-texto">
          {carrera.salidas_laborales.slice(0, 2).join(' · ') || 'Explora esta área.'}
        </p>
        <p className="carta__franja-suave">
          {carrera.intereses_afines.slice(0, 3).join(' · ')}
        </p>
      </div>
    );
  }

  if (fase === 'VOCACION') return <Cursos carrera={carrera} desglose={desglose} />;
  if (fase === 'VIABILIDAD') return <Cifras carrera={carrera} />;
  if (fase === 'CONTEXTO') return <Requisitos carrera={carrera} />;

  return (
    <div className="carta__franjas">
      <p className="carta__franja-titulo">En una mirada</p>
      <p className="carta__cifras">
        <b>{formatSoles(carrera.pension_min)}</b>
        <span>– {formatSoles(carrera.pension_max)}</span>
      </p>
      <p className="carta__franja-texto">
        {formatDuration(carrera.duracion_anios)} · {carrera.tipo}
      </p>
      <p className="carta__franja-suave">{carrera.intereses_afines.slice(0, 4).join(' · ')}</p>
    </div>
  );
}

export function Carta({
  carrera,
  desglose,
  fase = 'DETALLE',
  variant = 'completa',
  seleccionada = false,
  onClick,
  className = '',
  style,
}: CartaProps) {
  const alertasFuertes =
    desglose?.alertas.filter((alerta) => alerta.severidad === 'rojo').length ?? 0;
  const art = cardArt(carrera.id);
  const clases = [
    'carta',
    `carta--${variant}`,
    `carta--${fase.toLowerCase()}`,
    seleccionada ? 'carta--seleccionada' : '',
    alertasFuertes > 0 ? 'carta--alerta' : '',
    onClick ? 'carta--interactiva' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const interactivas = onClick
    ? {
        role: 'button' as const,
        tabIndex: 0,
        onClick,
        onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onClick();
          }
        },
      }
    : {};

  return (
    <div className={clases} style={style} aria-pressed={seleccionada || undefined} {...interactivas}>
      {art ? (
        <img
          className="carta__arte"
          src={art}
          alt={`Carta de ${carrera.nombre}`}
          loading="lazy"
          draggable={false}
        />
      ) : (
        <div className="carta__arte carta__arte--fallback" style={{ background: carrera.color }}>
          <span>{carrera.area}</span>
          <strong>{carrera.nombre}</strong>
          <small>{carrera.tipo}</small>
        </div>
      )}

      {variant === 'mini' ? (
        <div className="carta__mini-pie">
          <span className="carta__inicial" style={{ background: carrera.color }}>
            {carrera.nombre.slice(0, 1)}
          </span>
          {seleccionada && <span className="carta__check" aria-label="Seleccionada">✓</span>}
          {alertasFuertes > 0 && <span className="carta__punto" aria-label="Tiene alertas" />}
        </div>
      ) : (
        <>
          <div className="carta__insignias">
            {seleccionada && <Chip tono="aqua">Elegida</Chip>}
            {desglose?.detalle.esPublica && <Chip tono="aqua">Pública</Chip>}
            {alertasFuertes > 0 && <Chip tono="rojo">Revisar</Chip>}
          </div>
          <Franjas carrera={carrera} desglose={desglose} fase={fase} />
        </>
      )}
    </div>
  );
}
