import type { Carrera } from '../../lib/types.ts';
import type { PartidaRumbo } from '../../lib/rumbo/types.ts';
import { BottomSheet } from '../BottomSheet.tsx';

export function DescarteComodin({
  open,
  partida,
  carreras,
  ocupado,
  onCerrar,
  onDescartar,
}: {
  open: boolean;
  partida: PartidaRumbo;
  carreras: Carrera[];
  ocupado: boolean;
  onCerrar: () => void;
  onDescartar: (carreraId: string, reponer: boolean) => void;
}) {
  const nombre = (id: string) => carreras.find((carrera) => carrera.id === id)?.nombre ?? id;

  return (
    <BottomSheet open={open} title="Descartar o cambiar" onClose={onCerrar}>
      <div className="rumbo-descarte">
        <p className="nota-pie">
          La carta sale de tu mano y <b>vuelve al mazo</b>. Te quedan {partida.comodines.descarte} de 2
          usos. Puedes sacar otra al azar en el mismo paso.
        </p>
        <ul className="rumbo-descarte__lista">
          {partida.mano.map((carta) => (
            <li key={carta.carreraId}>
              <div>
                <b>{nombre(carta.carreraId)}</b>
                <small>{carta.estado === 'lastre' ? 'Lastre' : carta.origen}</small>
              </div>
              <div className="rumbo-descarte__acciones">
                <button
                  type="button"
                  className="btn btn--pequeno btn--fantasma"
                  disabled={ocupado}
                  onClick={() => onDescartar(carta.carreraId, false)}
                >
                  Al mazo
                </button>
                <button
                  type="button"
                  className="btn btn--pequeno btn--secundario"
                  disabled={ocupado || partida.mazo.length === 0}
                  onClick={() => onDescartar(carta.carreraId, true)}
                >
                  Al mazo + robar
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </BottomSheet>
  );
}
