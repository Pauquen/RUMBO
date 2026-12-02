import type { CSSProperties } from 'react';
import type { Carrera } from '../../lib/types.ts';
import type { CartaEnMano } from '../../lib/rumbo/types.ts';
import { cardArt } from '../../lib/assets.ts';

export interface CartaVista {
  carta: CartaEnMano;
  carrera: Carrera;
  fichas?: number;
  bonoPlano?: number;
  multiplicador?: number;
  combos?: string[];
}

const ESTADO_TEXTO: Record<CartaEnMano['estado'], string> = {
  activa: 'Activa',
  banca: 'Banca',
  lastre: 'Lastre · 25 %',
};

export function ManoAbanico({
  cartas,
  seleccionadaId,
  sugeridaId,
  onSeleccionar,
  conFichas = false,
  conMultiplicador = false,
}: {
  cartas: CartaVista[];
  seleccionadaId: string | null;
  sugeridaId?: string;
  onSeleccionar: (carreraId: string) => void;
  conFichas?: boolean;
  conMultiplicador?: boolean;
}) {
  const total = cartas.length;
  const giro = total > 5 ? 3 : 5;

  return (
    <div
      className={`rumbo-mano${conFichas ? ' rumbo-mano--resultado' : ''}`}
      role="listbox"
      aria-label="Tu mano de carreras"
      aria-orientation="horizontal"
    >
      {cartas.map((item, indice) => {
        const centro = (total - 1) / 2;
        const desvio = indice - centro;
        const estilo = {
          '--i': indice,
          '--total': total,
          '--desvio': desvio,
          '--rotacion': `${desvio * giro}deg`,
          '--caida': `${Math.abs(desvio) * 4}px`,
          zIndex: 10 + indice,
        } as CSSProperties;
        const clases = [
          'rumbo-carta',
          `rumbo-carta--${item.carta.estado}`,
          seleccionadaId === item.carta.carreraId ? 'rumbo-carta--seleccionada' : '',
          sugeridaId === item.carta.carreraId ? 'rumbo-carta--sugerida' : '',
          (item.combos?.length ?? 0) > 0 ? 'rumbo-carta--combo' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const art = cardArt(item.carta.carreraId);

        return (
          <button
            key={item.carta.carreraId}
            type="button"
            role="option"
            aria-selected={seleccionadaId === item.carta.carreraId}
            className={clases}
            style={estilo}
            onClick={() => onSeleccionar(item.carta.carreraId)}
            title={`${item.carrera.nombre} · ${ESTADO_TEXTO[item.carta.estado]}`}
          >
            {art ? (
              <img className="rumbo-carta__arte" src={art} alt={item.carrera.nombre} draggable={false} />
            ) : (
              <span className="rumbo-carta__fallback" style={{ background: item.carrera.color }}>
                {item.carrera.nombre}
              </span>
            )}

            {item.carta.estado === 'banca' && <span className="rumbo-carta__sello">Banca</span>}
            {item.carta.estado === 'lastre' && (
              <span className="rumbo-carta__sello rumbo-carta__sello--lastre">
                <span aria-hidden="true">⚓</span> Lastre · 25 %
              </span>
            )}
            {sugeridaId === item.carta.carreraId && (
              <span className="rumbo-carta__sello rumbo-carta__sello--sugerida">Sugerida</span>
            )}
            {conFichas && item.fichas !== undefined && (
              <span
                className={`rumbo-carta__fichas${item.fichas === 0 ? ' rumbo-carta__fichas--cero' : ''}`}
                style={{ animationDelay: `${indice * 120}ms` }}
              >
                <span className="rumbo-carta__chip">+{item.fichas.toFixed(1)}</span>
                {(item.bonoPlano ?? 0) > 0 && (
                  <span className="rumbo-carta__bono">+{item.bonoPlano?.toFixed(1)}</span>
                )}
              </span>
            )}
            {conMultiplicador && item.multiplicador !== undefined && (
              <span
                className={`rumbo-carta__mult${item.multiplicador > 1 ? ' rumbo-carta__mult--activo' : ''}`}
                style={{ animationDelay: `${indice * 120 + 90}ms` }}
              >
                ×{item.multiplicador.toFixed(2)}
              </span>
            )}
            {(item.combos?.length ?? 0) > 0 && (
              <span
                className="rumbo-carta__combo"
                style={{ animationDelay: `${indice * 120 + 160}ms` }}
                title={item.combos?.join(' · ')}
                aria-label={`Combo: ${item.combos?.join(', ')}`}
              >
                <span aria-hidden="true">✦</span> combo
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
