import { useEffect, useState } from 'react';

/** Flujo único: inicio → swipe (elección de cartas) → rumbo (3 rondas). */
export type Ruta = '/' | '/swipe' | '/rumbo';

const RUTAS: Ruta[] = ['/', '/swipe', '/rumbo'];

function leerRuta(): Ruta {
  const hash = window.location.hash.replace(/^#/, '') || '/';
  const limpia = hash.split('?')[0];
  return (RUTAS.find((ruta) => ruta === limpia) ?? '/') as Ruta;
}

export function useHashRoute(): { ruta: Ruta; navegar: (ruta: Ruta) => void } {
  const [ruta, setRuta] = useState<Ruta>(() => leerRuta());

  useEffect(() => {
    const alCambiar = () => {
      setRuta(leerRuta());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  function navegar(destino: Ruta) {
    if (leerRuta() === destino) {
      setRuta(destino);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    window.location.hash = destino;
  }

  return { ruta, navegar };
}
