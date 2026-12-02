import { useMemo, useState } from 'react';
import type { Carrera } from '../../lib/types.ts';
import type { PartidaRumbo } from '../../lib/rumbo/types.ts';
import { BottomSheet } from '../BottomSheet.tsx';

export function CatalogoComodin({
  open,
  partida,
  carreras,
  ocupado,
  onCerrar,
  onElegir,
}: {
  open: boolean;
  partida: PartidaRumbo;
  carreras: Carrera[];
  ocupado: boolean;
  onCerrar: () => void;
  onElegir: (carreraId: string) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const enMano = new Set(partida.mano.map((carta) => carta.carreraId));

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return carreras
      .filter(
        (carrera) =>
          !texto ||
          carrera.nombre.toLowerCase().includes(texto) ||
          carrera.area.toLowerCase().includes(texto),
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [busqueda, carreras]);

  return (
    <BottomSheet open={open} title="Elegir del catálogo" onClose={onCerrar} ancho="alto">
      <div className="rumbo-catalogo">
        <p className="nota-pie">
          Elección libre: te quedan {partida.comodines.catalogo} de 2 usos. Puedes explorar todo el catálogo;
          incorporar una carta consume un uso.
        </p>
        <label className="campo">
          <span>Buscar por nombre o área</span>
          <input
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Ej. diseño, salud, datos"
          />
        </label>

        <ul className="rumbo-catalogo__lista">
          {filtradas.map((carrera) => {
            const yaEsta = enMano.has(carrera.id);
            return (
              <li key={carrera.id} className={yaEsta ? 'rumbo-catalogo__item--en-mano' : ''}>
                <div>
                  <b>{carrera.nombre}</b>
                  <small>
                    {carrera.area} · {carrera.tipo}
                  </small>
                </div>
                <button
                  type="button"
                  className="btn btn--pequeno btn--secundario"
                  disabled={ocupado || yaEsta}
                  onClick={() => onElegir(carrera.id)}
                >
                  {yaEsta ? 'En tu mano' : 'Añadir'}
                </button>
              </li>
            );
          })}
          {filtradas.length === 0 && <li>No encontramos carreras con ese nombre.</li>}
        </ul>
      </div>
    </BottomSheet>
  );
}
