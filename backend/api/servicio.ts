import { z } from 'zod';
import type { Carrera, Perfil } from '../../src/lib/types.ts';
import { GameEngine, accionesValidas } from '../../src/lib/rumbo/GameEngine.ts';
import { crearCalculadorRumbo } from '../../src/lib/rumbo/puntaje.ts';
import { RUMBO_CONFIG } from '../../src/lib/rumbo/rumbo.config.ts';
import type { RumboConfig } from '../../src/lib/rumbo/rumbo.config.ts';
import type { EventoRumbo, PartidaRumbo, SenalContexto } from '../../src/lib/rumbo/types.ts';
import {
  crearPartidaSchema,
  senalesSchema,
  soltarSchema,
  chatSchema,
  catalogoSchema,
  consejoSchema,
  descarteSchema,
  reordenarSchema,
  respuestaChatSchema,
  vacioSchema,
} from './contratos.ts';
import { proveedorIAMock } from './ia.ts';
import type { ProveedorIA } from './ia.ts';

export interface DatosRumbo {
  carreras: Carrera[];
  perfiles: Perfil[];
}

export interface RespuestaApi {
  status: number;
  cuerpo: unknown;
}

export interface RepositorioPartidas {
  obtener(id: string): PartidaRumbo | undefined;
  guardar(partida: PartidaRumbo): void;
}

/** El servidor guarda el estado; el cliente solo envía comandos. */
export function crearRepositorioMemoria(): RepositorioPartidas {
  const partidas = new Map<string, PartidaRumbo>();
  return {
    obtener: (id) => partidas.get(id),
    guardar: (partida) => {
      partidas.set(partida.id, partida);
    },
  };
}

export interface ServicioRumbo {
  handle(metodo: string, ruta: string, cuerpo: unknown): Promise<RespuestaApi>;
}

export interface OpcionesServicio {
  datos: DatosRumbo;
  config?: RumboConfig;
  repositorio?: RepositorioPartidas;
  proveedorIA?: ProveedorIA;
}

type Manejador = (contexto: { id?: string; cuerpo: unknown }) => RespuestaApi | Promise<RespuestaApi>;
interface Ruta {
  metodo: 'GET' | 'POST';
  patron: RegExp;
  manejador: Manejador;
}

function fallo(status: number, codigo: string, mensaje: string): RespuestaApi {
  return { status, cuerpo: { codigo, mensaje } };
}

function exito(status: number, cuerpo: unknown): RespuestaApi {
  return { status, cuerpo };
}

function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado.';
}

function validar<T>(
  esquema: z.ZodType<T>,
  cuerpo: unknown,
): { ok: true; valor: T } | { ok: false; respuesta: RespuestaApi } {
  const resultado = esquema.safeParse(cuerpo);
  if (resultado.success) return { ok: true, valor: resultado.data };
  const problema = resultado.error.issues[0];
  const campo = problema?.path.map(String).join('.') || 'cuerpo';
  return {
    ok: false,
    respuesta: fallo(400, 'VALIDACION', `${campo}: ${problema?.message ?? 'valor inválido'}`),
  };
}

/**
 * Handler transport-agnóstico: el mismo contrato sirve para el servidor Node
 * de esta fase y para un futuro adaptador Fastify. `GameEngine` es la única
 * fuente de verdad: la API no calcula fichas, combos ni transiciones.
 */
export function crearServicioRumbo(opciones: OpcionesServicio): ServicioRumbo {
  const config = opciones.config ?? RUMBO_CONFIG;
  const engine = new GameEngine({
    carreras: opciones.datos.carreras,
    calcularResultado: crearCalculadorRumbo(),
    config,
  });
  const repositorio = opciones.repositorio ?? crearRepositorioMemoria();
  const proveedorIA = opciones.proveedorIA ?? proveedorIAMock;

  /**
   * La IA evalúa las presiones confirmadas y el resultado se guarda en la
   * partida para que el informe lo muestre. Es contextual: no toca fichas,
   * metas ni finales.
   */
  async function conEvaluacionPresiones(partida: PartidaRumbo): Promise<PartidaRumbo> {
    const evaluacion = await proveedorIA.evaluarPresiones(partida, opciones.datos.carreras);
    const actualizada: PartidaRumbo = { ...partida, evaluacionPresiones: evaluacion };
    repositorio.guardar(actualizada);
    return actualizada;
  }

  function aplicar(
    id: string | undefined,
    evento: EventoRumbo,
  ): { ok: true; partida: PartidaRumbo } | { ok: false; respuesta: RespuestaApi } {
    if (!id) return { ok: false, respuesta: fallo(404, 'NO_ENCONTRADO', 'Falta el id de partida.') };
    const actual = repositorio.obtener(id);
    if (!actual) {
      return { ok: false, respuesta: fallo(404, 'NO_ENCONTRADO', 'No existe la partida solicitada.') };
    }
    try {
      const partida = engine.dispatch(actual, evento);
      repositorio.guardar(partida);
      return { ok: true, partida };
    } catch (error) {
      return { ok: false, respuesta: fallo(409, 'ESTADO_INVALIDO', mensajeDe(error)) };
    }
  }

  function estado(partida: PartidaRumbo, extra: Record<string, unknown> = {}): RespuestaApi {
    return exito(200, {
      partida,
      acciones: accionesValidas(partida, config),
      ...extra,
    });
  }

  const rutas: Ruta[] = [
    {
      metodo: 'GET',
      patron: /^\/api\/catalogo\/?$/,
      manejador: () => exito(200, { carreras: opciones.datos.carreras }),
    },
    {
      metodo: 'GET',
      patron: /^\/api\/perfiles\/?$/,
      manejador: () => exito(200, { perfiles: opciones.datos.perfiles }),
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/?$/,
      manejador: ({ cuerpo }) => {
        const validado = validar(crearPartidaSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const { perfilId, perfil, semilla, cartasIniciales } = validado.valor;
        const elegido = perfil ?? opciones.datos.perfiles.find((item) => item.id === perfilId);
        if (!elegido) {
          return fallo(404, 'NO_ENCONTRADO', 'No existe el perfil solicitado.');
        }
        try {
          const partida = engine.crearPartida(elegido, semilla, cartasIniciales);
          repositorio.guardar(partida);
          return exito(201, {
            partida,
            acciones: accionesValidas(partida, config),
          });
        } catch (error) {
          return fallo(409, 'ESTADO_INVALIDO', mensajeDe(error));
        }
      },
    },
    {
      metodo: 'GET',
      patron: /^\/api\/partidas\/([^/]+)\/?$/,
      manejador: ({ id }) => {
        const partida = id ? repositorio.obtener(id) : undefined;
        return partida ? estado(partida) : fallo(404, 'NO_ENCONTRADO', 'No existe la partida solicitada.');
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/robar\/?$/,
      manejador: ({ id, cuerpo }) => {
        const validado = validar(vacioSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const aplicado = aplicar(id, { tipo: 'ROBAR' });
        return aplicado.ok ? estado(aplicado.partida) : aplicado.respuesta;
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/comodin\/descarte\/?$/,
      manejador: ({ id, cuerpo }) => {
        const validado = validar(descarteSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const { cartaId, reponer } = validado.valor;
        const aplicado = aplicar(id, { tipo: 'USAR_COMODIN_DESCARTE', cartaId, reponer });
        return aplicado.ok ? estado(aplicado.partida) : aplicado.respuesta;
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/comodin\/catalogo\/?$/,
      manejador: ({ id, cuerpo }) => {
        const validado = validar(catalogoSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const aplicado = aplicar(id, { tipo: 'USAR_COMODIN_CATALOGO', carreraId: validado.valor.carreraId });
        return aplicado.ok ? estado(aplicado.partida) : aplicado.respuesta;
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/reordenar\/?$/,
      manejador: ({ id, cuerpo }) => {
        const validado = validar(reordenarSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const { cartaId, indiceDestino } = validado.valor;
        const aplicado = aplicar(id, { tipo: 'REORDENAR', cartaId, indiceDestino });
        return aplicado.ok ? estado(aplicado.partida) : aplicado.respuesta;
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/ronda\/jugar\/?$/,
      manejador: ({ id, cuerpo }) => {
        const validado = validar(vacioSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const aplicado = aplicar(id, { tipo: 'JUGAR_RONDA' });
        return aplicado.ok ? estado(aplicado.partida) : aplicado.respuesta;
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/ronda\/soltar\/?$/,
      manejador: ({ id, cuerpo }) => {
        const validado = validar(soltarSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const { accion, cartaId } = validado.valor;
        const evento: EventoRumbo =
          accion === 'soltar'
            ? { tipo: 'SOLTAR', cartaId }
            : { tipo: 'CONSERVAR', cartaId };
        const aplicado = aplicar(id, evento);
        return aplicado.ok ? estado(aplicado.partida) : aplicado.respuesta;
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/ronda\/siguiente\/?$/,
      manejador: async ({ id, cuerpo }) => {
        const validado = validar(vacioSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const aplicado = aplicar(id, { tipo: 'SIGUIENTE' });
        if (!aplicado.ok) return aplicado.respuesta;
        // El informe siempre llega con una lectura de presiones, aunque el
        // jugador no haya vuelto a confirmar señales al final de la Ronda 3.
        const partida =
          aplicado.partida.fase === 'REPORTE' && !aplicado.partida.evaluacionPresiones
            ? await conEvaluacionPresiones(aplicado.partida)
            : aplicado.partida;
        return estado(partida);
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/cerrar\/?$/,
      manejador: ({ id, cuerpo }) => {
        const validado = validar(vacioSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const aplicado = aplicar(id, { tipo: 'CERRAR' });
        return aplicado.ok ? estado(aplicado.partida) : aplicado.respuesta;
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/ia\/consejo\/?$/,
      manejador: async ({ id, cuerpo }) => {
        const validado = validar(vacioSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const aplicado = aplicar(id, { tipo: 'PEDIR_CONSEJO' });
        if (!aplicado.ok) return aplicado.respuesta;
        const indice =
          (aplicado.partida.consejosPorRonda[aplicado.partida.ronda] ?? 1) - 1;
        const consejo = consejoSchema.parse(
          await proveedorIA.consejo(aplicado.partida, opciones.datos.carreras, indice),
        );
        return estado(aplicado.partida, { consejo });
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/ia\/chat\/?$/,
      manejador: async ({ id, cuerpo }) => {
        const validado = validar(chatSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const mensaje = validado.valor.mensaje;
        if (mensaje.length > config.maxLongitudMensaje) {
          return fallo(400, 'VALIDACION', `mensaje: no puede superar ${config.maxLongitudMensaje} caracteres.`);
        }
        const aplicado = aplicar(id, { tipo: 'ENVIAR_CHAT', mensaje });
        if (!aplicado.ok) return aplicado.respuesta;
        // En el informe final el agente conoce finales, rondas y evaluación.
        const respuesta = respuestaChatSchema.parse(
          aplicado.partida.fase === 'REPORTE'
            ? await proveedorIA.responderInforme(
                aplicado.partida,
                mensaje,
                opciones.datos.carreras,
              )
            : await proveedorIA.responder(aplicado.partida, mensaje, opciones.datos.carreras),
        );
        return estado(aplicado.partida, { respuesta });
      },
    },
    {
      metodo: 'POST',
      patron: /^\/api\/partidas\/([^/]+)\/ia\/senales\/?$/,
      manejador: async ({ id, cuerpo }) => {
        const validado = validar(senalesSchema, cuerpo);
        if (!validado.ok) return validado.respuesta;
        const ids = validado.valor.ids as SenalContexto[];
        const aplicado = aplicar(id, { tipo: 'CONFIRMAR_SENALES', ids });
        if (!aplicado.ok) return aplicado.respuesta;
        const partida = await conEvaluacionPresiones(aplicado.partida);
        return estado(partida);
      },
    },
  ];

  return {
    async handle(metodo: string, ruta: string, cuerpo: unknown): Promise<RespuestaApi> {
      try {
        const normalizada = ruta.length > 1 ? ruta.replace(/\/+$/, '') : ruta;
        const coincidentes = rutas.filter((item) => item.patron.test(normalizada));
        if (coincidentes.length === 0) {
          return fallo(404, 'RUTA_NO_ENCONTRADA', 'Ruta no encontrada.');
        }
        const metodoNormalizado = metodo.toUpperCase();
        const rutaApi = coincidentes.find((item) => item.metodo === metodoNormalizado);
        if (!rutaApi) {
          return fallo(405, 'METODO_NO_PERMITIDO', 'Método no permitido para esta ruta.');
        }
        const coincidencia = rutaApi.patron.exec(normalizada);
        return await rutaApi.manejador({ id: coincidencia?.[1], cuerpo });
      } catch {
        return fallo(500, 'ERROR_INTERNO', 'Error interno del servidor.');
      }
    },
  };
}
