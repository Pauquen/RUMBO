import { dataResult } from './lib/data/catalog.ts';
import { useGame } from './state/useGame.ts';
import { useHashRoute } from './state/useHashRoute.ts';
import { Inicio } from './screens/Inicio.tsx';
import { Swipe } from './screens/Swipe.tsx';
import { Rumbo } from './screens/Rumbo.tsx';
import { Toast } from './components/Toast.tsx';
import './styles/app.css';
import './styles/rumbo.css';

function App() {
  const carreras = dataResult.ok ? dataResult.data.carreras : [];
  const perfiles = dataResult.ok ? dataResult.data.perfiles : [];
  const api = useGame(carreras);
  const { ruta, navegar } = useHashRoute();

  if (!dataResult.ok) {
    return (
      <div className="app">
        <div className="app__marco">
          <div className="error-datos">
            <h1>No pudimos cargar el catálogo</h1>
            <p>{dataResult.error}</p>
            <p>
              Revisa que los CSV estén en <code>src/data/</code> y que tengan las columnas
              documentadas en <code>docs/DECISIONES.md</code>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <div className={`app__marco app__marco--${ruta === '/' ? 'inicio' : ruta.slice(1)}`}>
        <main className="app__contenido" key={ruta}>
          {ruta === '/' && (
            <Inicio carreras={carreras} perfiles={perfiles} api={api} navegar={navegar} />
          )}
          {ruta === '/swipe' && <Swipe api={api} carreras={carreras} navegar={navegar} />}
          {ruta === '/rumbo' && <Rumbo onInicio={() => navegar('/')} />}
        </main>
      </div>
      <Toast mensaje={api.toast} onClose={api.cerrarAviso} />
    </div>
  );
}

export default App;
