import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as EventoPuntero, ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  ancho?: 'normal' | 'alto';
  /**
   * 'lateral' flota sobre el juego en escritorio (sin bloquear la página):
   * se puede arrastrar desde la cabecera y minimizar para seguir jugando.
   */
  variante?: 'hoja' | 'lateral';
}

const MARGEN_FLOTANTE = 12;
const CONSULTA_ESCRITORIO = '(min-width: 1000px)';

function enEscritorio(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(CONSULTA_ESCRITORIO).matches;
}

interface Arrastre {
  puntero: number;
  x: number;
  y: number;
  left: number;
  top: number;
  movido: boolean;
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
  footer,
  ancho = 'normal',
  variante = 'hoja',
}: BottomSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const refHoja = useRef<HTMLElement>(null);
  const arrastreRef = useRef<Arrastre | null>(null);
  const [posicion, setPosicion] = useState<{ left: number; top: number } | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [colapsada, setColapsada] = useState(false);
  const [escritorio, setEscritorio] = useState(enEscritorio);
  const flotante = variante === 'lateral';
  // En móvil el panel lateral sigue siendo una hoja modal encima del juego.
  const modal = !flotante || !escritorio;

  useEffect(() => {
    const consulta = window.matchMedia(CONSULTA_ESCRITORIO);
    const alCambiar = () => setEscritorio(consulta.matches);
    consulta.addEventListener('change', alCambiar);
    return () => consulta.removeEventListener('change', alCambiar);
  }, []);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    // El panel lateral de escritorio deja la página viva; la hoja modal no.
    const previo = document.body.style.overflow;
    if (modal) document.body.style.overflow = 'hidden';
    const alPresionar = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', alPresionar);
    if (modal) closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previo;
      window.removeEventListener('keydown', alPresionar);
    };
  }, [open, modal]);

  // Cada apertura arranca en su sitio y desplegada, sin pasar por un efecto.
  const [abiertaAntes, setAbiertaAntes] = useState(open);
  if (open !== abiertaAntes) {
    setAbiertaAntes(open);
    if (open) {
      setPosicion(null);
      setColapsada(false);
      setArrastrando(false);
    }
  }

  function empezarArrastre(event: EventoPuntero<HTMLElement>) {
    if (!flotante || !escritorio || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button')) return;
    const hoja = refHoja.current;
    if (!hoja) return;
    const caja = hoja.getBoundingClientRect();
    arrastreRef.current = {
      puntero: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: caja.left,
      top: caja.top,
      movido: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moverArrastre(event: EventoPuntero<HTMLElement>) {
    const arrastre = arrastreRef.current;
    const hoja = refHoja.current;
    if (!arrastre || !hoja || arrastre.puntero !== event.pointerId) return;
    const dx = event.clientX - arrastre.x;
    const dy = event.clientY - arrastre.y;
    if (!arrastre.movido && Math.abs(dx) + Math.abs(dy) < 5) return;
    if (!arrastre.movido) {
      arrastre.movido = true;
      setArrastrando(true);
    }
    const anchoActual = hoja.offsetWidth;
    const altoActual = hoja.offsetHeight;
    const maxLeft = Math.max(MARGEN_FLOTANTE, window.innerWidth - anchoActual - MARGEN_FLOTANTE);
    const maxTop = Math.max(MARGEN_FLOTANTE, window.innerHeight - altoActual - MARGEN_FLOTANTE);
    setPosicion({
      left: Math.min(Math.max(MARGEN_FLOTANTE, arrastre.left + dx), maxLeft),
      top: Math.min(Math.max(MARGEN_FLOTANTE, arrastre.top + dy), maxTop),
    });
  }

  function soltarArrastre(event: EventoPuntero<HTMLElement>) {
    const arrastre = arrastreRef.current;
    if (!arrastre || arrastre.puntero !== event.pointerId) return;
    arrastreRef.current = null;
    setArrastrando(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  if (!open) return null;

  return createPortal(
    <div
      className={`sheet-overlay${flotante ? ' sheet-overlay--lateral' : ''}`}
      onMouseDown={onClose}
    >
      <section
        ref={refHoja}
        className={`sheet sheet--${ancho}${flotante ? ' sheet--lateral' : ''}${
          colapsada ? ' sheet--colapsada' : ''
        }${arrastrando ? ' sheet--arrastrando' : ''}`}
        style={
          flotante && posicion
            ? { left: posicion.left, top: posicion.top, right: 'auto', bottom: 'auto' }
            : undefined
        }
        role="dialog"
        aria-modal={flotante ? false : true}
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet__asa" aria-hidden="true" />
        <header
          className="sheet__cabecera"
          onPointerDown={empezarArrastre}
          onPointerMove={moverArrastre}
          onPointerUp={soltarArrastre}
          onPointerCancel={soltarArrastre}
        >
          <h2>{title}</h2>
          <div className="sheet__cabecera-acciones">
            {flotante && (
              <button
                type="button"
                className="btn-icono sheet__minimizar"
                onClick={() => setColapsada((previa) => !previa)}
                aria-label={colapsada ? 'Expandir la Carta IA' : 'Minimizar la Carta IA'}
                aria-expanded={!colapsada}
                title={colapsada ? 'Expandir la Carta IA' : 'Minimizar y seguir jugando'}
              >
                {colapsada ? '⤢' : '–'}
              </button>
            )}
            <button ref={closeRef} type="button" className="btn-icono" onClick={onClose} aria-label="Cerrar">
              ✕
            </button>
          </div>
        </header>
        <div className="sheet__cuerpo">{children}</div>
        {footer && <footer className="sheet__pie">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}
