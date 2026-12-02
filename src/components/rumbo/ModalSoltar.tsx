import { useState } from 'react';
import type { Carrera } from '../../lib/types.ts';
import type { PartidaRumbo, ResultadoRonda } from '../../lib/rumbo/types.ts';
import { BottomSheet } from '../BottomSheet.tsx';

export function ModalSoltar({
  open,
  partida,
  resultado,
  carreras,
  ocupado,
  onCerrar,
  onSoltar,
  onConservar,
}: {
  open: boolean;
  partida: PartidaRumbo;
  resultado?: ResultadoRonda;
  carreras: Carrera[];
  ocupado: boolean;
  onCerrar: () => void;
  onSoltar: (carreraId: string) => void;
  onConservar: (carreraId: string) => void;
}) {
  const [eligiendo, setEligiendo] = useState(false);
  const sugeridaId = resultado?.sugerenciaSoltar ?? '';
  const carrera = (id: string) => carreras.find((item) => item.id === id);
  const fichasSugerida = resultado?.porCarta.find((item) => item.carreraId === sugeridaId)?.fichas;
  const sugerida = carrera(sugeridaId);

  return (
    <BottomSheet
      open={open}
      title="Soltar una carta"
      onClose={onCerrar}
      footer={
        sugerida ? (
          <div className="rumbo-soltar__pie">
            <button
              type="button"
              className="btn btn--descartar"
              disabled={ocupado}
              onClick={() => onSoltar(sugeridaId)}
            >
              Sí, soltarla
            </button>
            <button
              type="button"
              className="btn btn--conservar"
              disabled={ocupado}
              onClick={() => onConservar(sugeridaId)}
            >
              No, conservarla
            </button>
          </div>
        ) : null
      }
    >
      <div className="rumbo-soltar">
        {sugerida ? (
          <>
            <p className="rumbo-soltar__intro">
              Al cerrar esta ronda te sugerimos soltar <b>{sugerida.nombre}</b>
              {fichasSugerida !== undefined && ` (aportó ${fichasSugerida.toFixed(1)} fichas)`}. Es solo una
              sugerencia: tú decides.
            </p>

            <div className="rumbo-soltar__sugerida">
              <span className="chip chip--ambar">Menor aporte</span>
              <strong>{sugerida.nombre}</strong>
              <small>{sugerida.tipo}</small>
            </div>

            <p className="nota-pie">
              Si la conservas, seguirá en tu mano como <b>lastre</b> y aportará solo el 25 % de sus fichas en
              la siguiente ronda.
            </p>

            <button
              type="button"
              className="btn btn--fantasma btn--ancho"
              onClick={() => setEligiendo((previo) => !previo)}
            >
              {eligiendo ? 'Ocultar la lista' : 'Elegir otra para soltar'}
            </button>

            {eligiendo && (
              <ul className="rumbo-soltar__lista">
                {partida.mano
                  .filter((carta) => carta.carreraId !== sugeridaId)
                  .map((carta) => {
                    const item = carrera(carta.carreraId);
                    return (
                      <li key={carta.carreraId}>
                        <div>
                          <b>{item?.nombre ?? carta.carreraId}</b>
                          <small>{item?.tipo ?? ''}</small>
                        </div>
                        <button
                          type="button"
                          className="btn btn--pequeno btn--descartar"
                          disabled={ocupado}
                          onClick={() => onSoltar(carta.carreraId)}
                        >
                          Soltar esta
                        </button>
                      </li>
                    );
                  })}
              </ul>
            )}
          </>
        ) : (
          <p>No hay cartas para soltar en este momento.</p>
        )}
      </div>
    </BottomSheet>
  );
}
