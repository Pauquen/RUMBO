import { useEffect, useRef, useState } from 'react';
import type { Carrera } from '../lib/types.ts';
import {
  CLAVE_PARTIDA_RUMBO,
  clienteRumbo,
  ErrorApiRumbo,
  leerArranqueRumbo,
  olvidarArranqueRumbo,
} from '../lib/rumbo/cliente.ts';
import type { RespuestaComando } from '../lib/rumbo/cliente.ts';
import type { EventoRumbo, PartidaRumbo } from '../lib/rumbo/types.ts';

const CLAVE_PARTIDA = CLAVE_PARTIDA_RUMBO;

export type ConsejoIA = NonNullable<RespuestaComando['consejo']>;
export type RespuestaIA = NonNullable<RespuestaComando['respuesta']>;

export interface EstadoRumbo {
  partida: PartidaRumbo | null;
  acciones: EventoRumbo['tipo'][];
  catalogo: Carrera[];
  cargando: boolean;
  ocupado: boolean;
  error: string | null;
  consejo: ConsejoIA | null;
  respuestaIA: RespuestaIA | null;
  ejecutar: (evento: EventoRumbo) => Promise<RespuestaComando | null>;
  reiniciar: () => void;
  limpiarError: () => void;
}

function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo completar la solicitud.';
}

export function useRumbo(): EstadoRumbo {
  const [partida, setPartida] = useState<PartidaRumbo | null>(null);
  const [acciones, setAcciones] = useState<EventoRumbo['tipo'][]>([]);
  const [catalogo, setCatalogo] = useState<Carrera[]>([]);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consejo, setConsejo] = useState<ConsejoIA | null>(null);
  const [respuestaIA, setRespuestaIA] = useState<RespuestaIA | null>(null);
  const enCurso = useRef(false);

  function aplicar(respuesta: RespuestaComando) {
    setPartida(respuesta.partida);
    setAcciones(respuesta.acciones);
    setConsejo(respuesta.consejo ?? null);
    setRespuestaIA(respuesta.respuesta ?? null);
    setError(null);
    if (respuesta.partida.cerrada) {
      sessionStorage.removeItem(CLAVE_PARTIDA);
      olvidarArranqueRumbo();
    } else {
      sessionStorage.setItem(CLAVE_PARTIDA, respuesta.partida.id);
    }
  }

  useEffect(() => {
    let vivo = true;
    async function cargar() {
      try {
        const listaCarreras = await clienteRumbo.catalogo();
        if (!vivo) return;
        setCatalogo(listaCarreras.carreras);

        const idGuardado = sessionStorage.getItem(CLAVE_PARTIDA);
        if (idGuardado) {
          try {
            const reanudada = await clienteRumbo.obtener(idGuardado);
            if (vivo) aplicar(reanudada);
            return;
          } catch {
            sessionStorage.removeItem(CLAVE_PARTIDA);
          }
        }

        // Si la API perdió la partida (se reinició el servidor), la mesa se
        // vuelve a abrir con la mano que salió del swipe: nunca con un formulario.
        const arranque = leerArranqueRumbo();
        if (arranque) {
          const nueva = await clienteRumbo.crear(arranque.perfil, undefined, arranque.cartas);
          if (vivo) aplicar(nueva);
        }
      } catch (fallo) {
        if (vivo) setError(mensajeDe(fallo));
      } finally {
        if (vivo) setCargando(false);
      }
    }
    void cargar();
    return () => {
      vivo = false;
    };
  }, []);

  async function ejecutar(evento: EventoRumbo): Promise<RespuestaComando | null> {
    if (enCurso.current || !partida) return null;
    enCurso.current = true;
    setOcupado(true);
    setConsejo(null);
    setRespuestaIA(null);
    try {
      const respuesta = await clienteRumbo.enviar(partida.id, evento);
      aplicar(respuesta);
      return respuesta;
    } catch (fallo) {
      const mensaje = mensajeDe(fallo);
      setError(mensaje);
      if (fallo instanceof ErrorApiRumbo && fallo.status === 404) {
        sessionStorage.removeItem(CLAVE_PARTIDA);
        setPartida(null);
      }
      return null;
    } finally {
      setOcupado(false);
      enCurso.current = false;
    }
  }

  function reiniciar() {
    sessionStorage.removeItem(CLAVE_PARTIDA);
    olvidarArranqueRumbo();
    setPartida(null);
    setAcciones([]);
    setConsejo(null);
    setRespuestaIA(null);
    setError(null);
  }

  return {
    partida,
    acciones,
    catalogo,
    cargando,
    ocupado,
    error,
    consejo,
    respuestaIA,
    ejecutar,
    reiniciar,
    limpiarError: () => setError(null),
  };
}
