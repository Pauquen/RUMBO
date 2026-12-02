import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  ancho?: 'normal' | 'alto';
  /** 'lateral' se fija a la derecha en escritorio y sigue siendo hoja en móvil. */
  variante?: 'hoja' | 'lateral';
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

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const alPresionar = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', alPresionar);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previo;
      window.removeEventListener('keydown', alPresionar);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className={`sheet-overlay${variante === 'lateral' ? ' sheet-overlay--lateral' : ''}`}
      onMouseDown={onClose}
    >
      <section
        className={`sheet sheet--${ancho}${
          variante === 'lateral' ? ' sheet--lateral' : ''
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet__asa" aria-hidden="true" />
        <header className="sheet__cabecera">
          <h2>{title}</h2>
          <button ref={closeRef} type="button" className="btn-icono" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </header>
        <div className="sheet__cuerpo">{children}</div>
        {footer && <footer className="sheet__pie">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}
