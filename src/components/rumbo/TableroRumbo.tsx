import { useEffect, useState } from 'react';
import type { EstadoRumbo } from '../../state/useRumbo.ts';
import type { SenalContexto } from '../../lib/rumbo/types.ts';
import { RUMBO_CONFIG } from '../../lib/rumbo/rumbo.config.ts';
import { calcularDesglose } from '../../lib/engine/score.ts';
import { BarraScore } from './BarraScore.tsx';
import { FichaCarta } from './FichaCarta.tsx';
import { ManoAbanico } from './ManoAbanico.tsx';
import type { CartaVista } from './ManoAbanico.tsx';
import { ComodinesPanel } from './ComodinesPanel.tsx';
import { ResultadoRonda } from './ResultadoRonda.tsx';
import { ModalSoltar } from './ModalSoltar.tsx';
import { CartaIA } from './CartaIA.tsx';
import { CatalogoComodin } from './CatalogoComodin.tsx';
import { DescarteComodin } from './DescarteComodin.tsx';
import { Carta } from '../Carta.tsx';
import { BottomSheet } from '../BottomSheet.tsx';

export type FocoIA = 'hablar' | 'consejo' | null;

export function TableroRumbo({
  api,
  onInicio,
  onNueva,
}: {
  api: EstadoRumbo;
  onInicio: () => void;
  onNueva: () => void;
}) {
  const partida = api.partida;
  const [seleccionId, setSeleccionId] = useState<string | null>(null);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [catalogoAbierto, setCatalogoAbierto] = useState(false);
  const [descarteAbierto, setDescarteAbierto] = useState(false);
  const [soltarAbierto, setSoltarAbierto] = useState(false);
  const [iaAbierto, setIaAbierto] = useState(false);
  const [iaFoco, setIaFoco] = useState<FocoIA>(null);
  const [compatibilidadVisible, setCompatibilidadVisible] = useState(false);

  const fase = partida?.fase ?? 'R1_AJUSTE';
  const ronda = partida?.ronda ?? 1;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [partida?.id, fase]);

  useEffect(() => {
    document.body.classList.toggle('rumbo-chat-abierto', iaAbierto);
    return () => document.body.classList.remove('rumbo-chat-abierto');
  }, [iaAbierto]);
  const esAjuste = fase.endsWith('_AJUSTE');
  const esFaseSoltar = fase.endsWith('_SOLTAR');

  if (!partida) return null;

  const acciones = new Set(api.acciones);
  const resultado = partida.resultados.find((item) => item.ronda === ronda);
  const resultadoVisible = fase.endsWith('_RESULTADO') ? resultado : undefined;
  const mostrarFichas = Boolean(resultado) && (fase.endsWith('_RESULTADO') || esFaseSoltar);
  const aportes = new Map(resultado?.porCarta.map((item) => [item.carreraId, item]) ?? []);
  const fichas = new Map(resultado?.porCarta.map((item) => [item.carreraId, item.fichas]) ?? []);
  const carrerasPorId = new Map(api.catalogo.map((carrera) => [carrera.id, carrera]));

  const cartas: CartaVista[] = partida.mano.flatMap<CartaVista>((carta) => {
    const carrera = carrerasPorId.get(carta.carreraId);
    const aporte = aportes.get(carta.carreraId);
    return carrera
      ? [
          {
            carta,
            carrera,
            fichas: aporte?.fichas,
            bonoPlano: aporte?.bonoPlano,
            multiplicador: aporte?.multiplicador,
            combos: aporte?.combos,
          },
        ]
      : [];
  });

  const seleccionEfectiva = partida.mano.some((carta) => carta.carreraId === seleccionId)
    ? seleccionId
    : partida.mano[0]?.carreraId ?? null;
  const indiceSeleccion = partida.mano.findIndex((carta) => carta.carreraId === seleccionEfectiva);
  const seleccionada = indiceSeleccion >= 0 ? partida.mano[indiceSeleccion] : null;
  const carreraSeleccionada = seleccionEfectiva ? carrerasPorId.get(seleccionEfectiva) : undefined;
  const desgloseSeleccion = carreraSeleccionada
    ? calcularDesglose(carreraSeleccionada, partida.perfil)
    : undefined;
  const carreraDetalle = detalleId ? carrerasPorId.get(detalleId) : undefined;

  const sugeridaId = esFaseSoltar ? resultado?.sugerenciaSoltar : undefined;
  const decidido = Boolean(partida.resueltaSoltar[partida.ronda]);
  const puedeAvanzar = esFaseSoltar && decidido && acciones.has('SIGUIENTE');

  function abrirIA(foco: FocoIA = null) {
    setIaFoco(foco);
    setIaAbierto(true);
  }

  function cerrarIA() {
    setIaAbierto(false);
    setIaFoco(null);
  }

  function alternarSeleccion(carreraId: string) {
    if (seleccionId === carreraId) {
      setDetalleId(carreraId);
      return;
    }
    setSeleccionId(carreraId);
    setCompatibilidadVisible(false);
  }

  async function avanzar() {
    const respuesta = await api.ejecutar({ tipo: 'SIGUIENTE' });
    if (respuesta?.partida.fase.endsWith('_SOLTAR')) setSoltarAbierto(true);
  }

  function mover(delta: number) {
    if (!seleccionEfectiva) return;
    const destino = indiceSeleccion + delta;
    if (destino < 0 || destino >= cartas.length) return;
    void api.ejecutar({ tipo: 'REORDENAR', cartaId: seleccionEfectiva, indiceDestino: destino });
  }

  async function descartar(carreraId: string, reponer: boolean) {
    const respuesta = await api.ejecutar({ tipo: 'USAR_COMODIN_DESCARTE', cartaId: carreraId, reponer });
    if (respuesta) setDescarteAbierto(false);
  }

  async function elegirDelCatalogo(carreraId: string) {
    const respuesta = await api.ejecutar({ tipo: 'USAR_COMODIN_CATALOGO', carreraId });
    if (respuesta) setCatalogoAbierto(false);
  }

  async function soltar(carreraId: string) {
    const respuesta = await api.ejecutar({ tipo: 'SOLTAR', cartaId: carreraId });
    if (respuesta) setSoltarAbierto(false);
  }

  async function conservar(carreraId: string) {
    const respuesta = await api.ejecutar({ tipo: 'CONSERVAR', cartaId: carreraId });
    if (respuesta) setSoltarAbierto(false);
  }

  return (
    <div className="rumbo-pantalla">
      <BarraScore
        ronda={ronda}
        resultado={resultado}
        onInicio={onInicio}
        onNueva={onNueva}
        onAbrirIA={() => abrirIA('hablar')}
      />

      <main className="rumbo-tablero">
        {api.error && (
          <div className="rumbo-aviso rumbo-aviso--error" role="alert">
            <p>{api.error}</p>
            <button type="button" className="btn btn--pequeno btn--fantasma" onClick={api.limpiarError}>
              Entendido
            </button>
          </div>
        )}

        <section className="rumbo-zona-mano" aria-label="Mano">
          <ManoAbanico
            cartas={cartas}
            seleccionadaId={seleccionEfectiva}
            sugeridaId={sugeridaId}
            onSeleccionar={alternarSeleccion}
            conFichas={mostrarFichas}
            conMultiplicador={mostrarFichas}
          />

          <p className="rumbo-pista">
            {esAjuste
              ? `${cartas.length} cartas en tu mano. Toca una para ver su desglose; el mazo suma otra.`
              : esFaseSoltar
                ? 'Elige con calma: puedes soltar la sugerida o conservarla como lastre.'
                : 'La ronda ya está calculada. Revisa cómo aportó cada carta.'}
          </p>

          {esAjuste && seleccionada && (
            <div className="rumbo-controles" aria-label="Acciones sobre la carta seleccionada">
              <button
                type="button"
                className="btn btn--pequeno btn--fantasma"
                onClick={() => mover(-1)}
                disabled={api.ocupado || !acciones.has('REORDENAR') || indiceSeleccion <= 0}
              >
                ◀ Mover
              </button>
              <button
                type="button"
                className="btn btn--pequeno btn--secundario"
                onClick={() => setDetalleId(seleccionada.carreraId)}
              >
                Ver detalle
              </button>
              <button
                type="button"
                className="btn btn--pequeno btn--fantasma"
                onClick={() => mover(1)}
                disabled={
                  api.ocupado ||
                  !acciones.has('REORDENAR') ||
                  indiceSeleccion >= partida.mano.length - 1
                }
              >
                Mover ▶
              </button>
            </div>
          )}
        </section>

        {resultadoVisible && (
          <ResultadoRonda
            key={resultadoVisible.ronda}
            resultado={resultadoVisible}
            carreras={api.catalogo}
            esUltima={resultadoVisible.ronda === 3}
            ocupado={api.ocupado}
            onSiguiente={() => void avanzar()}
          />
        )}

        {esFaseSoltar && (
          <section className="rumbo-decision" aria-label="Decisión de soltar">
            {decidido ? (
              <>
                <p>
                  Decisión registrada.{' '}
                  {partida.conservadas.includes(sugeridaId ?? '')
                    ? 'La carta se queda como lastre y aportará el 25 % de sus fichas.'
                    : 'La carta volvió al mazo.'}
                </p>
                <button
                  type="button"
                  className="btn btn--primario btn--ancho"
                  disabled={api.ocupado || !puedeAvanzar}
                  onClick={() => void avanzar()}
                >
                  {ronda === 2 ? 'Empezar la Ronda 3' : `Empezar la Ronda ${ronda + 1}`}
                </button>
              </>
            ) : (
              <>
                <p>
                  Antes de seguir, decide si sueltas{' '}
                  <b>{sugeridaId ? carrerasPorId.get(sugeridaId)?.nombre ?? sugeridaId : 'una carta'}</b> o
                  la conservas.
                </p>
                <button
                  type="button"
                  className="btn btn--secundario btn--ancho"
                  onClick={() => setSoltarAbierto(true)}
                >
                  Revisar mi decisión
                </button>
              </>
            )}
          </section>
        )}

        {esAjuste && (
          <ComodinesPanel
            comodines={partida.comodines}
            mazo={partida.mazo.length}
            puedeRobar={acciones.has('ROBAR')}
            puedeDescarte={acciones.has('USAR_COMODIN_DESCARTE')}
            puedeCatalogo={acciones.has('USAR_COMODIN_CATALOGO')}
            puedeConsejo={acciones.has('PEDIR_CONSEJO')}
            ocupado={api.ocupado}
            onRobar={() => void api.ejecutar({ tipo: 'ROBAR' })}
            onDescarte={() => setDescarteAbierto(true)}
            onCatalogo={() => setCatalogoAbierto(true)}
            onIA={abrirIA}
          />
        )}

        <FichaCarta
          carrera={carreraSeleccionada}
          desglose={desgloseSeleccion}
          estado={seleccionada?.estado}
          fichas={seleccionEfectiva ? fichas.get(seleccionEfectiva) : undefined}
          ronda={ronda}
          mostrarCompatibilidad={compatibilidadVisible}
          onAlternarCompatibilidad={() => setCompatibilidadVisible((previo) => !previo)}
        />

        {esAjuste && (
          <>
            <button
              type="button"
              className="btn btn--primario btn--ancho rumbo-jugar"
              disabled={api.ocupado || !acciones.has('JUGAR_RONDA')}
              onClick={() => void api.ejecutar({ tipo: 'JUGAR_RONDA' })}
            >
              {api.ocupado ? 'Calculando…' : 'Jugar ronda'}
            </button>
            <p className="nota-pie">
              Meta de esta ronda: <b>{RUMBO_CONFIG.metas[ronda]}</b> puntos. Puntúan{' '}
              {RUMBO_CONFIG.scoringSlots[ronda]} cartas
              {ronda === 1 ? ' y el resto queda en banca.' : '; lo que exceda el tope pasa a lastre.'}
            </p>
          </>
        )}
      </main>


      <ModalSoltar
        open={soltarAbierto}
        partida={partida}
        resultado={resultado}
        carreras={api.catalogo}
        ocupado={api.ocupado}
        onCerrar={() => setSoltarAbierto(false)}
        onSoltar={(id) => void soltar(id)}
        onConservar={(id) => void conservar(id)}
      />

      <CartaIA
        open={iaAbierto}
        partida={partida}
        carreras={api.catalogo}
        consejo={api.consejo}
        foco={iaFoco}
        puedeConsejo={acciones.has('PEDIR_CONSEJO')}
        puedeChat={acciones.has('ENVIAR_CHAT')}
        ocupado={api.ocupado}
        onCerrar={cerrarIA}
        onPedirConsejo={async () => {
          const respuesta = await api.ejecutar({ tipo: 'PEDIR_CONSEJO' });
          return respuesta?.consejo ?? null;
        }}
        onEnviarChat={async (mensaje) => {
          const respuesta = await api.ejecutar({ tipo: 'ENVIAR_CHAT', mensaje });
          return respuesta?.respuesta ?? null;
        }}
        onConfirmarSenales={(ids: SenalContexto[]) => {
          void api.ejecutar({ tipo: 'CONFIRMAR_SENALES', ids });
        }}
      />

      <CatalogoComodin
        open={catalogoAbierto}
        partida={partida}
        carreras={api.catalogo}
        ocupado={api.ocupado}
        onCerrar={() => setCatalogoAbierto(false)}
        onElegir={(id) => void elegirDelCatalogo(id)}
      />

      <DescarteComodin
        open={descarteAbierto}
        partida={partida}
        carreras={api.catalogo}
        ocupado={api.ocupado}
        onCerrar={() => setDescarteAbierto(false)}
        onDescartar={(id, reponer) => void descartar(id, reponer)}
      />

      <BottomSheet
        open={Boolean(carreraDetalle)}
        title={carreraDetalle?.nombre ?? 'Detalle de la carta'}
        onClose={() => setDetalleId(null)}
      >
        {carreraDetalle && (
          <div className="detalle-carta">
            <div className="detalle-carta__carta">
              <Carta
                carrera={carreraDetalle}
                desglose={calcularDesglose(carreraDetalle, partida.perfil)}
                fase="DETALLE"
              />
            </div>
            {detalleId && fichas.has(detalleId) && (
              <p className="rumbo-detalle__fichas">
                En esta ronda aportó <b>{fichas.get(detalleId)?.toFixed(1)} fichas</b>.
              </p>
            )}
            <p className="nota-pie">Desglose de 12 puntos calculado con tus datos. Datos del catálogo Manantial.</p>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
