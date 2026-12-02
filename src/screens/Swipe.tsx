import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameApi } from '../state/useGame.ts';
import {
  CLAVE_PARTIDA_RUMBO,
  clienteRumbo,
  guardarArranqueRumbo,
} from '../lib/rumbo/cliente.ts';
import type { Ruta } from '../state/useHashRoute.ts';
import type { Carrera } from '../lib/types.ts';
import { cartaActual, getCarrera } from '../lib/engine/game.ts';
import { cardArt } from '../lib/assets.ts';
import { SwipeDeck } from '../components/SwipeDeck.tsx';
import type { AccionSwipe } from '../components/SwipeDeck.tsx';
import { Icone } from '../components/Icone.tsx';

export function Swipe({
  api,
  carreras,
  navegar,
}: {
  api: GameApi;
  carreras: Carrera[];
  navegar: (ruta: Ruta) => void;
}) {
  const partida = api.partida;
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accionPendiente, setAccionPendiente] = useState<AccionSwipe | null>(null);
  const yendoARumbo = useRef(false);

  const fueraDelSwipe = Boolean(partida && partida.fase !== 'SWIPE');
  const enMano = partida?.mano.length ?? 0;
  // El motor no deja descartar si la mano quedaría con menos de 3 cartas.
  const puedeDescartar = partida ? enMano + partida.mazo.length - 1 >= 3 : false;

  // Se acabe la baraja o el jugador corte antes, la mesa se abre sola con la
  // mano conservada: nunca hay que volver a elegir perfil ni perfil.
  const abrirMesa = useCallback(async () => {
    if (!partida || yendoARumbo.current) return;
    yendoARumbo.current = true;
    setCreando(true);
    setError(null);
    try {
      guardarArranqueRumbo(partida.perfil, partida.mano);
      const respuesta = await clienteRumbo.crear(partida.perfil, undefined, partida.mano);
      sessionStorage.setItem(CLAVE_PARTIDA_RUMBO, respuesta.partida.id);
      navegar('/rumbo');
    } catch (fallo) {
      yendoARumbo.current = false;
      setError(
        fallo instanceof Error
          ? fallo.message
          : 'No pudimos abrir la mesa. Revisa que la API esté arrancada con npm run api.',
      );
    } finally {
      setCreando(false);
    }
  }, [partida, navegar]);

  useEffect(() => {
    if (!fueraDelSwipe) return;
    // Se difiere un instante para dejar pintar el cierre del swipe antes de
    // crear la partida en la API (y no encadenar renders desde el efecto).
    const tarea = window.setTimeout(() => void abrirMesa(), 0);
    return () => window.clearTimeout(tarea);
  }, [fueraDelSwipe, abrirMesa]);

  const actualId = partida && !fueraDelSwipe ? cartaActual(partida) : null;
  const actual = useMemo(
    () => (actualId ? getCarrera(carreras, actualId) : null),
    [actualId, carreras],
  );
  const siguiente = useMemo(() => {
    if (!partida || fueraDelSwipe) return null;
    const id = partida.mazo[1];
    return id ? getCarrera(carreras, id) : null;
  }, [partida, carreras, fueraDelSwipe]);

  if (partida && fueraDelSwipe) {
    return (
      <div className="swipe-pantalla">
        <div className="swipe-abriendo" role="status">
          <p className="sobrelinea">Swipe completo</p>
          <h1>Abriendo tu mesa</h1>
          <p>
            Tus {enMano} cartas conservadas abren la primera ronda. No hay nada más que elegir.
          </p>
        </div>

        {error ? (
          <>
            <p className="rumbo-aviso rumbo-aviso--error" role="alert">
              {error}
            </p>
            <button
              type="button"
              className="btn btn--primario btn--ancho"
              onClick={() => void abrirMesa()}
              disabled={creando}
            >
              {creando ? 'Reintentando…' : 'Reintentar'}
            </button>
          </>
        ) : (
          <p className="swipe__ayuda">{creando ? 'Preparando las rondas…' : 'Un momento…'}</p>
        )}
      </div>
    );
  }

  if (!partida || !actual) {
    return (
      <div className="vacio">
        <p>No hay una partida activa.</p>
        <button type="button" className="btn btn--primario" onClick={() => navegar('/')}>
          Volver al inicio
        </button>
      </div>
    );
  }

  return (
    <div className="swipe-pantalla">
      <div className="swipe-panel">
        <div className="progreso">
          <div className="progreso__texto">
            <span>Tu mano</span>
            <b>{enMano} / 5</b>
          </div>
          <div className="progreso__barra" aria-hidden="true">
            <span style={{ width: `${(enMano / 5) * 100}%` }} />
          </div>
          <p className="progreso__pista">
            Conserva entre 3 y 5 cartas por lo que te atrae, no por el precio. Con la quinta carta
            (o al acabar el mazo) se abre la mesa de Rumbo. Tu baraja viene ordenada: primero lo
            que mejor encaja y al final las cartas marcadas como reto.
          </p>
        </div>

        {error && (
          <p className="rumbo-aviso rumbo-aviso--error" role="alert">
            {error}
          </p>
        )}

        <SwipeDeck
          carrera={actual}
          siguiente={siguiente ?? undefined}
          accionExterna={accionPendiente}
          descartarBloqueado={!puedeDescartar}
          reto={partida.retos?.includes(actual.id) ?? false}
          onAccion={(accion) => {
            setAccionPendiente(null);
            if (accion === 'conservar') api.conservar(actual.id);
            else api.descartarEnSwipe(actual.id);
          }}
        />
      </div>

      <aside className="swipe-lateral" aria-label="Acciones del swipe">
        <div className="swipe__acciones">
          <button
            type="button"
            className="btn btn--descartar"
            onClick={() => setAccionPendiente('descartar')}
            disabled={accionPendiente !== null || !puedeDescartar}
            title={
              puedeDescartar
                ? 'Descartar esta carta'
                : 'Necesitas conservar al menos 3 cartas para abrir la mesa'
            }
          >
            <Icone name="swipeIzquierda" size={22} />
            Descartar
          </button>
          <button
            type="button"
            className="btn btn--conservar"
            onClick={() => setAccionPendiente('conservar')}
            disabled={accionPendiente !== null}
          >
            Conservar
            <Icone name="swipeDerecha" size={22} />
          </button>
        </div>

        <p className="swipe__ayuda">
          Desliza la carta o usa las flechas del teclado. A la derecha conservas; a la izquierda
          descartas.
        </p>

        {enMano >= 3 && (
          <>
            <button
              type="button"
              className="btn btn--primario btn--ancho"
              onClick={() => api.terminarDescubre()}
              disabled={creando}
            >
              {creando ? 'Abriendo la mesa…' : 'Terminar y abrir la mesa'}
            </button>
            <p className="swipe__ayuda">
              También puedes seguir deslizando: al acabarse la baraja la mesa se abre sola.
            </p>
          </>
        )}

        <div className="swipe__mano" aria-label="Cartas que conservaste">
          {partida.mano.map((id) => {
            const carrera = carreras.find((item) => item.id === id);
            const art = cardArt(id);
            return (
              <span key={id} className="mini-carta" title={carrera?.nombre ?? id}>
                {art ? (
                  <img src={art} alt={carrera?.nombre ?? id} draggable={false} />
                ) : (
                  <span className="mini-chip">{carrera?.nombre ?? id}</span>
                )}
              </span>
            );
          })}
          {enMano === 0 && <span className="mini-chip mini-chip--vacio">Aún no conservas cartas</span>}
        </div>

        <p className="fuente">Datos del catálogo Rumbo · {partida.perfil.id}</p>
      </aside>
    </div>
  );
}
