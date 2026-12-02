import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  Carrera,
  Eje,
  MicroRespuesta,
  Partida,
  Perfil,
} from '../lib/types.ts';
import {
  avanzarEje as avanzarEjeMotor,
  cerrarRuta as cerrarRutaMotor,
  crearPartida,
  ejeDeFase,
  elegirParaEje,
  irAEje as irAEjeMotor,
  registrarPistaIa,
  responderMicro as responderMicroMotor,
  swipe,
  terminarSwipe,
  usarRescate as usarRescateMotor,
} from '../lib/engine/game.ts';
import { generarPistaCompanion } from '../lib/ai/companion.ts';
import { LocalStorageGameRepository } from '../lib/api/repository.ts';
import type { GameRepository } from '../lib/api/repository.ts';

export interface GameApi {
  partida: Partida | null;
  toast: string | null;
  avisar: (mensaje: string) => void;
  cerrarAviso: () => void;
  iniciar: (perfil: Perfil, seed?: number) => Partida | null;
  reiniciar: () => void;
  conservar: (carreraId: string) => void;
  descartarEnSwipe: (carreraId: string) => void;
  terminarDescubre: () => Partida | null;
  elegirEje: (eje: Eje, carreraId: string) => void;
  avanzarEje: () => Partida | null;
  irAEje: (eje: Eje) => void;
  responderMicro: (carreraId: string, respuesta: MicroRespuesta) => void;
  pedirPistaIa: () => Partida | null;
  usarRescate: (carreraId: string, reemplazarId?: string) => void;
  cerrarRuta: () => Partida | null;
}

export function useGame(carreras: Carrera[]): GameApi {
  const repo = useMemo<GameRepository>(() => new LocalStorageGameRepository(), []);
  const [partida, setPartida] = useState<Partida | null>(() => repo.load());
  const [toast, setToast] = useState<string | null>(() => repo.ultimoAviso());
  const actual = useRef<Partida | null>(partida);

  useEffect(() => {
    actual.current = partida;
  }, [partida]);

  useEffect(() => {
    if (!toast) return;
    const temporizador = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(temporizador);
  }, [toast]);

  function guardar(next: Partida) {
    actual.current = next;
    setPartida(next);
    repo.save(next);
  }

  function ejecutar(accion: (estado: Partida) => Partida): Partida | null {
    const estado = actual.current;
    if (!estado) return null;
    try {
      const next = accion(estado);
      guardar(next);
      return next;
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'No se pudo completar la acción.');
      return null;
    }
  }

  function iniciar(perfil: Perfil, seed?: number): Partida | null {
    try {
      const nueva = crearPartida(perfil, carreras, seed ?? `${perfil.id}-${Date.now()}`);
      guardar(nueva);
      return nueva;
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'No se pudo iniciar la partida.');
      return null;
    }
  }

  function reiniciar() {
    actual.current = null;
    setPartida(null);
    repo.clear();
  }

  return {
    partida,
    toast,
    avisar: setToast,
    cerrarAviso: () => setToast(null),
    iniciar,
    reiniciar,
    conservar: (carreraId) => {
      ejecutar((estado) => swipe(estado, carreras, carreraId, 'conservar'));
    },
    descartarEnSwipe: (carreraId) => {
      ejecutar((estado) => swipe(estado, carreras, carreraId, 'descartar'));
    },
    terminarDescubre: () => ejecutar((estado) => terminarSwipe(estado, carreras)),
    elegirEje: (eje, carreraId) => {
      ejecutar((estado) => elegirParaEje(estado, carreras, eje, carreraId));
    },
    avanzarEje: () => ejecutar((estado) => avanzarEjeMotor(estado)),
    irAEje: (eje) => {
      ejecutar((estado) => irAEjeMotor(estado, eje));
    },
    responderMicro: (carreraId, respuesta) => {
      ejecutar((estado) => responderMicroMotor(estado, carreraId, respuesta));
    },
    pedirPistaIa: () => {
      const estado = actual.current;
      if (!estado) return null;
      const eje = ejeDeFase(estado.fase);
      if (!eje) {
        setToast('El comodín IA se usa mientras armas tu ruta.');
        return null;
      }
      if (estado.comodines.ia <= 0) {
        setToast('Ya usaste las 3 pistas del comodín IA.');
        return null;
      }
      const mano = estado.mano
        .map((id) => carreras.find((carrera) => carrera.id === id))
        .filter((carrera): carrera is Carrera => Boolean(carrera));
      const texto = generarPistaCompanion({
        perfil: estado.perfil,
        eje,
        mano,
        elecciones: estado.elecciones,
        carreras,
        turno: estado.mensajesIa.length,
      });
      return ejecutar((previo) => registrarPistaIa(previo, eje, texto));
    },
    usarRescate: (carreraId, reemplazarId) => {
      const next = ejecutar((estado) =>
        usarRescateMotor(estado, carreras, carreraId, reemplazarId),
      );
      if (next) {
        setToast(
          `Usaste un rescate. Te quedan ${next.comodines.catalogo} de 2.`,
        );
      }
    },
    cerrarRuta: () => ejecutar((estado) => cerrarRutaMotor(estado, carreras)),
  };
}
