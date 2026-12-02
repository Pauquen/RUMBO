import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { Carrera } from '../lib/types.ts';
import { Carta } from './Carta.tsx';

export type AccionSwipe = 'conservar' | 'descartar';

const UMBRAL = 0.32;
const DURACION_SALIDA = 260;

function prefiereReducido(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function SwipeDeck({
  carrera,
  siguiente,
  onAccion,
  deshabilitado = false,
  descartarBloqueado = false,
  accionExterna = null,
  reto = false,
}: {
  carrera: Carrera;
  siguiente?: Carrera;
  onAccion: (accion: AccionSwipe) => void;
  deshabilitado?: boolean;
  /** No quedan cartas suficientes: descartar devolvería la mano por debajo de 3. */
  descartarBloqueado?: boolean;
  /** Acción disparada desde los botones: el mazo la anima antes de ejecutarla. */
  accionExterna?: AccionSwipe | null;
  /** Carta fuera de presupuesto o contra la preferencia: se avisa sin presionar. */
  reto?: boolean;
}) {
  const [dx, setDx] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  const [salida, setSalida] = useState<AccionSwipe | null>(null);
  const [anchoZona, setAnchoZona] = useState(300);
  const inicio = useRef(0);
  const ancho = useRef(300);
  const zona = useRef<HTMLDivElement>(null);
  const ultimo = useRef({ x: 0, t: 0, velocidad: 0 });
  const saliendo = useRef(false);

  const terminarSalida = useCallback(
    (accion: AccionSwipe) => {
      if (saliendo.current) return;
      saliendo.current = true;
      setArrastrando(false);
      setSalida(accion);
      const espera = prefiereReducido() ? 0 : DURACION_SALIDA;
      window.setTimeout(() => {
        setDx(0);
        setSalida(null);
        saliendo.current = false;
        onAccion(accion);
      }, espera);
    },
    [onAccion],
  );

  useEffect(() => {
    if (accionExterna) terminarSalida(accionExterna);
  }, [accionExterna, terminarSalida]);

  function abajo(event: PointerEvent<HTMLDivElement>) {
    if (deshabilitado || salida) return;
    inicio.current = event.clientX;
    ancho.current = zona.current?.offsetWidth ?? 300;
    setAnchoZona(ancho.current);
    ultimo.current = { x: event.clientX, t: performance.now(), velocidad: 0 };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    setArrastrando(true);
  }

  function mover(event: PointerEvent<HTMLDivElement>) {
    if (!arrastrando || salida) return;
    const ahora = performance.now();
    const delta = ahora - ultimo.current.t;
    if (delta > 0) {
      ultimo.current.velocidad = (event.clientX - ultimo.current.x) / delta;
    }
    ultimo.current = { ...ultimo.current, x: event.clientX, t: ahora };
    setDx(event.clientX - inicio.current);
  }

  function soltar() {
    if (!arrastrando || salida) return;
    setArrastrando(false);
    const rapido = Math.abs(ultimo.current.velocidad) > 0.55;
    const decidido = Math.abs(dx) > ancho.current * UMBRAL;
    const accion: AccionSwipe = dx > 0 ? 'conservar' : 'descartar';
    const bloqueada = accion === 'descartar' && descartarBloqueado;
    if (!bloqueada && (decidido || (rapido && Math.abs(dx) > 18))) {
      terminarSalida(accion);
      return;
    }
    setDx(0);
  }

  function tecla(event: KeyboardEvent<HTMLDivElement>) {
    if (deshabilitado || salida) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      terminarSalida('conservar');
    }
    if (event.key === 'ArrowLeft' && !descartarBloqueado) {
      event.preventDefault();
      terminarSalida('descartar');
    }
  }

  const proporcion = Math.min(1, Math.abs(dx) / (anchoZona * 0.6));
  const inclinacion = dx / 18;
  const saliendoHacia = salida ? (salida === 'conservar' ? 1 : -1) : 0;
  const transform = salida
    ? `translate(${saliendoHacia * 140}%, ${saliendoHacia * -6}%) rotate(${saliendoHacia * 22}deg)`
    : `translate(${dx}px, ${proporcion * 6}px) rotate(${inclinacion}deg)`;

  return (
    <div
      ref={zona}
      className={`deck${arrastrando ? ' deck--arrastrando' : ''}${salida ? ' deck--saliendo' : ''}${
        !arrastrando && !salida && dx === 0 ? ' deck--reposo' : ''
      }`}
      onPointerDown={abajo}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onKeyDown={tecla}
      tabIndex={0}
      role="group"
      aria-label={`Carta actual: ${carrera.nombre}.${
        reto ? ' Esta carta es un reto: puedes descartarla sin presión.' : ''
      } Usa las flechas o los botones para conservar o descartar.`}
    >
      {siguiente && (
        <div
          className="deck__siguiente"
          aria-hidden="true"
          style={{
            transform: `translateY(${14 - proporcion * 14}px) scale(${0.94 + proporcion * 0.06})`,
            opacity: 0.75 + proporcion * 0.25,
          }}
        >
          <Carta carrera={siguiente} fase="SWIPE" />
        </div>
      )}

      <div
        key={carrera.id}
        className="deck__actual"
        style={{
          transform,
          transition: arrastrando
            ? 'none'
            : `transform ${salida ? DURACION_SALIDA : 320}ms ${
                salida ? 'cubic-bezier(0.55, 0, 0.85, 0.35)' : 'cubic-bezier(0.2, 1.35, 0.4, 1)'
              }, box-shadow 220ms ease`,
          animation: arrastrando || salida ? 'none' : undefined,
        }}
      >
        <Carta carrera={carrera} fase="SWIPE" />

        {reto && (
          <span className="deck__reto">
            Reto · puedes descartarla
          </span>
        )}

        <span
          className={`deck__tinte${dx > 0 ? ' deck__tinte--si' : dx < 0 ? ' deck__tinte--no' : ''}`}
          aria-hidden="true"
          style={{ opacity: proporcion * 0.5 }}
        />
        <span
          className={`deck__sombra${dx > 0 ? ' deck__sombra--si' : dx < 0 ? ' deck__sombra--no' : ''}`}
          aria-hidden="true"
          style={{ opacity: proporcion * 0.55 }}
        />
      </div>

      <div className="deck__pistas" aria-hidden="true">
        <div className={`deck__pista deck__pista--si${dx > 22 ? ' deck__pista--visible' : ''}`}>
          <span>✓</span> Conservar
        </div>
        <div className={`deck__pista deck__pista--no${dx < -22 ? ' deck__pista--visible' : ''}`}>
          Descartar <span>✕</span>
        </div>
      </div>
    </div>
  );
}
