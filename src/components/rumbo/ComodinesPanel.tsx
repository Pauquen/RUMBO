import { useEffect, useRef, useState } from 'react';
import { cartaIA, cartaReverso, icons } from '../../lib/assets.ts';
import type { ComodinesRumbo } from '../../lib/rumbo/types.ts';

export type FocoIA = 'hablar' | 'consejo' | null;

interface Props {
  comodines: ComodinesRumbo;
  mazo: number;
  puedeRobar: boolean;
  puedeDescarte: boolean;
  puedeCatalogo: boolean;
  puedeConsejo: boolean;
  ocupado: boolean;
  onRobar: () => void;
  onDescarte: () => void;
  onCatalogo: () => void;
  onIA: (foco?: FocoIA) => void;
}

/**
 * Zona baja de la mesa: comodines, Carta IA y mazo. El clic izquierdo en el
 * mazo roba; el clic derecho en la Carta IA ofrece hablar o pedir consejo.
 */
export function ComodinesPanel({
  comodines,
  mazo,
  puedeRobar,
  puedeDescarte,
  puedeCatalogo,
  puedeConsejo,
  ocupado,
  onRobar,
  onDescarte,
  onCatalogo,
  onIA,
}: Props) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const zonaIA = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuAbierto) return;
    function cerrar(event: MouseEvent) {
      if (!zonaIA.current?.contains(event.target as Node)) setMenuAbierto(false);
    }
    function cerrarConTeclado(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuAbierto(false);
    }
    document.addEventListener('mousedown', cerrar);
    window.addEventListener('keydown', cerrarConTeclado);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      window.removeEventListener('keydown', cerrarConTeclado);
    };
  }, [menuAbierto]);

  function elegirDelMenu(foco: 'hablar' | 'consejo') {
    setMenuAbierto(false);
    onIA(foco);
  }

  return (
    <div className="rumbo-mesa" aria-label="Comodines, Carta IA y mazo">
      <div className="rumbo-comodines">
        <button
          type="button"
          className="rumbo-comodin"
          onClick={onCatalogo}
          disabled={ocupado || !puedeCatalogo}
          title="Elegir libremente una carrera del catálogo entero"
        >
          <span className="rumbo-comodin__icono">
            <img src={icons.catalogo} alt="" width={20} height={20} />
          </span>
          <span className="rumbo-comodin__texto">
            <b>Catálogo</b>
            <small>1 carta del catálogo · {comodines.catalogo}/2</small>
          </span>
        </button>

        <button
          type="button"
          className="rumbo-comodin"
          onClick={onDescarte}
          disabled={ocupado || !puedeDescarte}
          title="Cambiar una carta de tu mano por otra al azar"
        >
          <span className="rumbo-comodin__icono">
            <img src={icons.descarte} alt="" width={20} height={20} />
          </span>
          <span className="rumbo-comodin__texto">
            <b>Descarte</b>
            <small>Cambia 1 al azar · {comodines.descarte}/2</small>
          </span>
        </button>
      </div>

      <div className="rumbo-ia-carta" ref={zonaIA}>
        <button
          type="button"
          className="rumbo-ia-carta__boton"
          onClick={() => onIA()}
          onContextMenu={(event) => {
            event.preventDefault();
            setMenuAbierto((previo) => !previo);
          }}
          disabled={ocupado}
          aria-haspopup="menu"
          aria-expanded={menuAbierto}
          title="Carta IA: clic para abrir, clic derecho para hablar o consejo"
        >
          <img src={cartaIA} alt="Carta IA de Rumbo" width={76} height={106} draggable={false} />
        </button>
        <small className="rumbo-ia-carta__pie">
          IA · {puedeConsejo ? 'consejo' : 'consejo usado'}
        </small>

        {menuAbierto && (
          <div className="rumbo-ia-menu" role="menu" aria-label="Opciones de la Carta IA">
            <button type="button" role="menuitem" onClick={() => elegirDelMenu('hablar')}>
              Hablar
            </button>
            <button type="button" role="menuitem" onClick={() => elegirDelMenu('consejo')}>
              Consejo
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className="rumbo-mazo"
        onClick={onRobar}
        disabled={ocupado || !puedeRobar}
        title={puedeRobar ? 'Robar una carta al azar' : 'No puedes robar ahora'}
      >
        <span className="rumbo-mazo__pila" aria-hidden="true">
          <img src={cartaReverso} alt="" draggable={false} />
          <img src={cartaReverso} alt="" draggable={false} />
          <img src={cartaReverso} alt="" draggable={false} />
        </span>
        <span className="rumbo-mazo__texto">
          <b>Mazo</b>
          <small>{mazo} cartas</small>
          <em>{puedeRobar ? 'Clic para robar' : 'Sin robos ahora'}</em>
        </span>
      </button>

      <p className="rumbo-mesa__pista">
        Clic izquierdo en el mazo suma una carta a tu mano. Clic derecho en la Carta IA abre{' '}
        <b>hablar</b> o <b>consejo</b>.
      </p>
    </div>
  );
}
