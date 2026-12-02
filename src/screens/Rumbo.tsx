import { useRumbo } from '../state/useRumbo.ts';
import { TableroRumbo } from '../components/rumbo/TableroRumbo.tsx';
import { ReporteRumbo } from '../components/rumbo/ReporteRumbo.tsx';
import { Logo } from '../components/Logo.tsx';

export function Rumbo({ onInicio }: { onInicio: () => void }) {
  const api = useRumbo();

  if (api.cargando) {
    return (
      <div className="rumbo-carga" role="status">
        <Logo alto={40} />
        <p>Abriendo tu mesa de Rumbo con las cartas del swipe…</p>
      </div>
    );
  }

  if (api.catalogo.length === 0) {
    return (
      <div className="rumbo-carga">
        <Logo alto={40} />
        <h1>No pudimos conectar con la API</h1>
        <p>{api.error ?? 'La API de Rumbo no respondió.'}</p>
        <p>
          Arráncala en otra terminal con <code>npm run api</code> y recarga esta página.
        </p>
        <div className="rumbo-carga__acciones">
          <button type="button" className="btn btn--primario" onClick={() => window.location.reload()}>
            Reintentar
          </button>
          <button type="button" className="btn btn--fantasma" onClick={onInicio}>
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  if (!api.partida) {
    return (
      <div className="rumbo-carga">
        <Logo alto={40} />
        <h1>Tu mesa todavía no está abierta</h1>
        <p>
          {api.error ??
            'Elige tus cartas en el swipe: con esa mano empieza la primera ronda, sin pasos previos.'}
        </p>
        <div className="rumbo-carga__acciones">
          <button type="button" className="btn btn--primario" onClick={onInicio}>
            Elegir mis cartas
          </button>
          {api.error && (
            <button
              type="button"
              className="btn btn--fantasma"
              onClick={() => window.location.reload()}
            >
              Reintentar
            </button>
          )}
        </div>
      </div>
    );
  }

  if (api.partida.fase === 'REPORTE') {
    return (
      <div className="rumbo-marco">
        <ReporteRumbo
          partida={api.partida}
          carreras={api.catalogo}
          onReiniciar={() => {
            api.reiniciar();
            onInicio();
          }}
          onInicio={onInicio}
          onEnviarChat={async (mensaje) => {
            const respuesta = await api.ejecutar({ tipo: 'ENVIAR_CHAT', mensaje });
            return respuesta?.respuesta ?? null;
          }}
        />
      </div>
    );
  }

  return (
    <div className="rumbo-marco">
      <TableroRumbo
        api={api}
        onInicio={onInicio}
        onNueva={() => {
          api.reiniciar();
          onInicio();
        }}
      />
    </div>
  );
}
