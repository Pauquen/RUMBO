import { useMemo, useState } from 'react';
import type { Carrera, Nota, Perfil } from '../lib/types.ts';
import type { GameApi } from '../state/useGame.ts';
import type { Ruta } from '../state/useHashRoute.ts';
import { calcularDesglose } from '../lib/engine/score.ts';
import { etiquetasDisponibles, mapearIntereses } from '../lib/ai/mapear.ts';
import { formatSoles } from '../lib/utils/format.ts';
import { uniqueNormalized } from '../lib/data/normalize.ts';
import { Carta } from '../components/Carta.tsx';
import { Logo } from '../components/Logo.tsx';
import { CATALOGO_COMBOS } from '../lib/rumbo/combos.ts';

const NOTAS: Array<{ key: string; label: string }> = [
  { key: 'matematica', label: 'Matemática' },
  { key: 'comunicacion', label: 'Comunicación' },
  { key: 'ciencia_tecnologia', label: 'Ciencia y Tecnología' },
  { key: 'ciencias_sociales', label: 'Ciencias Sociales' },
  { key: 'ingles', label: 'Inglés' },
  { key: 'arte_cultura', label: 'Arte y Cultura' },
  { key: 'educacion_trabajo', label: 'Educación para el Trabajo' },
];

const PREFERENCIAS = [
  'todavía no sabe',
  'carrera corta para trabajar pronto',
  'programa técnico',
  'carrera universitaria',
  'opción pública o con beca',
  'algo creativo con salida laboral',
  'estudiar cerca de casa',
  'trabajar y estudiar a la vez',
];

const CLAVE_PRESENTACION = 'rumbo-presentacion-vista';

/** La presentación se ve una vez por pestaña; se puede reabrir desde la portada. */
function presentacionPendiente(): boolean {
  try {
    return sessionStorage.getItem(CLAVE_PRESENTACION) !== '1';
  } catch {
    return true;
  }
}

const NOTAS_INICIALES: Record<string, Nota> = {
  matematica: 'B',
  comunicacion: 'B',
  ciencia_tecnologia: 'B',
  ciencias_sociales: 'B',
  ingles: 'B',
  arte_cultura: 'B',
  educacion_trabajo: 'B',
};

export function Inicio({
  carreras,
  perfiles,
  api,
  navegar,
}: {
  carreras: Carrera[];
  perfiles: Perfil[];
  api: GameApi;
  navegar: (ruta: Ruta) => void;
}) {
  const [seleccionado, setSeleccionado] = useState<string>(perfiles[0]?.id ?? '');
  const [modo, setModo] = useState<'demo' | 'propio'>('demo');
  const [nombre, setNombre] = useState('');
  const [edad, setEdad] = useState(16);
  const [ciudad, setCiudad] = useState('');
  const [presupuesto, setPresupuesto] = useState(800);
  const [preferencia, setPreferencia] = useState(PREFERENCIAS[0]);
  const [preocupacion, setPreocupacion] = useState('');
  const [notas, setNotas] = useState<Record<string, Nota>>(NOTAS_INICIALES);
  const [tags, setTags] = useState<string[]>([]);
  const [textoIntereses, setTextoIntereses] = useState('');
  const [presentando, setPresentando] = useState(presentacionPendiente);

  const perfil = perfiles.find((item) => item.id === seleccionado) ?? perfiles[0];
  const tagsDisponibles = useMemo(() => etiquetasDisponibles(carreras), [carreras]);
  const mapeadas = useMemo(
    () => mapearIntereses(textoIntereses, carreras).filter((tag) => !tags.includes(tag)),
    [textoIntereses, carreras, tags],
  );

  const cartaEjemplo = useMemo(() => {
    if (!perfil || carreras.length === 0) return null;
    const carrera = carreras[0];
    return { carrera, desglose: calcularDesglose(carrera, perfil) };
  }, [perfil, carreras]);

  function alternarTag(tag: string) {
    setTags((previo) => (previo.includes(tag) ? previo.filter((item) => item !== tag) : [...previo, tag]));
  }

  function comenzarDemo() {
    if (!perfil) return;
    const partida = api.iniciar(perfil);
    if (partida) navegar('/swipe');
  }

  function comenzarPropio() {
    const libres = textoIntereses
      .split(/[,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    const intereses = uniqueNormalized([...tags, ...libres]);
    const perfilPropio: Perfil = {
      id: `C-${Date.now().toString(36)}`,
      nombre: nombre.trim() || 'Mi perfil',
      edad: Math.max(12, Math.min(25, edad)),
      grado: 'Perfil personalizado',
      ciudad: ciudad.trim(),
      notas,
      intereses,
      fortalezas: [],
      preferencia,
      presupuesto: Math.max(0, presupuesto),
      preocupacion: preocupacion.trim() || 'Quiero elegir con más información y calma.',
    };
    const partida = api.iniciar(perfilPropio);
    if (partida) navegar('/swipe');
  }

  function continuarPartida() {
    const partida = api.partida;
    if (!partida) return;
    // El swipe es el único paso previo; después todo ocurre en la mesa de Rumbo.
    navegar(partida.fase === 'SWIPE' ? '/swipe' : '/rumbo');
  }

  function reiniciarPartida() {
    const confirmar = window.confirm(
      'Se borrará la partida guardada en este navegador. ¿Quieres empezar de nuevo?',
    );
    if (confirmar) api.reiniciar();
  }

  function entrarAlInicio() {
    setPresentando(false);
    try {
      sessionStorage.setItem(CLAVE_PRESENTACION, '1');
    } catch {
      // Sin sessionStorage la presentación vuelve en la próxima recarga.
    }
  }

  if (presentando) {
    return (
      <div className="inicio">
        <section className="intro-rumbo" aria-labelledby="intro-titulo">
          <div className="intro-rumbo__onda" aria-hidden="true" />
          <Logo alto={54} />
          <p className="sobrelinea">Orientación vocacional sin presión</p>
          <h1 id="intro-titulo" className="intro-rumbo__titulo">
            <span>Tu rumbo</span>
            <span>empieza con</span>
            <span>tres cartas</span>
          </h1>
          <p className="intro-rumbo__texto">
            Primero sientes qué te llama, después ves los datos y al final eliges con calma tres
            caminos para conversar en familia.
          </p>
          <div className="intro-rumbo__pasos">
            <span>1 · Descubre</span>
            <span>2 · Juega</span>
            <span>3 · Conversa</span>
          </div>
          <button
            type="button"
            className="btn btn--primario btn--ancho intro-rumbo__entrar"
            onClick={entrarAlInicio}
          >
            Entrar a Rumbo
          </button>
          <p className="intro-rumbo__nota">
            Tu partida guardada sigue aquí. Puedes volver a ver esta presentación desde la
            portada.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="inicio">
      <section className="hero">
        <div className="hero__ola" aria-hidden="true" />
        <Logo alto={42} />
        <h1>Descubre tres caminos para conversar en familia.</h1>
        <p className="hero__texto">
          Un juego de cartas para explorar carreras sin presión: primero sientes, después ves los
          datos y al final eliges con calma.
        </p>
        <div className="hero__datos">
          <span>{carreras.length} carreras</span>
          <span>{perfiles.length} perfiles demo</span>
          <span>3 rondas</span>
        </div>
        <p className="fuente">Datos del catálogo Rumbo · versión provisional</p>
      </section>

      <section className="seccion rumbo-cta">
        <div className="rumbo-cta__texto">
          <p className="sobrelinea">Cómo se juega</p>
          <h2>Primero eliges cartas, después vives 3 rondas</h2>
          <p>
            Conservas de 3 a 5 carreras en el swipe. Esa mano abre la mesa de Rumbo: tres rondas con
            metas, comodines y una Carta IA que aconseja sin puntuar.
          </p>
        </div>
        <div className="rumbo-cta__acciones">
          <button type="button" className="btn btn--primario" onClick={comenzarDemo}>
            Empezar el swipe
          </button>
          <button
            type="button"
            className="btn btn--fantasma"
            onClick={() => setPresentando(true)}
          >
            Ver presentación
          </button>
        </div>
      </section>

      <section className="seccion como-funciona">
        <div className="seccion__cabecera">
          <div>
            <p className="sobrelinea">Cómo funciona</p>
            <h2>Tres pasos, sin cifras al inicio</h2>
          </div>
        </div>
        <div className="pasos">
          <div>
            <span>1</span>
            <h3>Descubre sin cifras</h3>
            <p>Conservas hasta 5 cartas por lo que te atrae, no por el precio.</p>
          </div>
          <div>
            <span>2</span>
            <h3>Juega con tu mano</h3>
            <p>Las cartas del swipe abren la mesa. Comodines, mazo y Carta IA, ronda a ronda.</p>
          </div>
          <div>
            <span>3</span>
            <h3>Conversa el reporte</h3>
            <p>Al final recibes un reporte con tus tres caminos para conversar en casa.</p>
          </div>
        </div>
      </section>

      <section className="seccion combos-catalogo" aria-labelledby="combos-titulo">
        <div className="seccion__cabecera">
          <div>
            <p className="sobrelinea">Combos</p>
            <h2 id="combos-titulo">Combinaciones que potencian tu mano</h2>
          </div>
          <span className="chip chip--aqua">{CATALOGO_COMBOS.length} combos</span>
        </div>
        <p className="combos-catalogo__intro">
          Los combos se activan solos cuando tu mano cumple la condición. Suman fichas o
          multiplicadores a la ronda y quedan registrados en el informe final.
        </p>
        <div className="combos-catalogo__grid">
          {CATALOGO_COMBOS.map((combo) => (
            <article key={combo.id} className="combo-ficha">
              <div className="combo-ficha__cabecera">
                <span className="combo-ficha__icono" aria-hidden="true">
                  {combo.icono}
                </span>
                <div>
                  <h3>{combo.nombre}</h3>
                  <span className="combo-ficha__ronda">Ronda {combo.ronda}</span>
                </div>
              </div>
              <p className="combo-ficha__condicion">{combo.condicion}</p>
              <span className="combo-ficha__efecto">{combo.efecto}</span>
            </article>
          ))}
        </div>
      </section>

      {api.partida && (
        <section className="panel panel--continuar">
          <div>
            <p className="sobrelinea">Partida guardada</p>
            <h2>
              {api.partida.perfil.nombre || api.partida.perfil.id} ·{' '}
              {api.partida.fase === 'SWIPE'
                ? 'descubriendo cartas'
                : api.partida.fase === 'REPORTE'
                  ? 'reporte listo'
                  : 'armando tu ruta'}
            </h2>
          </div>
          <div className="panel__acciones">
            <button type="button" className="btn btn--primario" onClick={continuarPartida}>
              Continuar partida
            </button>
            <button type="button" className="btn btn--fantasma" onClick={reiniciarPartida}>
              Empezar de nuevo
            </button>
          </div>
        </section>
      )}

      <section className="seccion">
        <div className="seccion__cabecera">
          <div>
            <p className="sobrelinea">Perfiles demo</p>
            <h2>Elige con quién practicar</h2>
          </div>
          <span className="chip chip--aqua">{perfiles.length} disponibles</span>
        </div>

        <div className="perfiles" role="list">
          {perfiles.map((item) => (
            <button
              key={item.id}
              type="button"
              role="listitem"
              className={`perfil${seleccionado === item.id && modo === 'demo' ? ' perfil--activo' : ''}`}
              onClick={() => {
                setSeleccionado(item.id);
                setModo('demo');
              }}
              aria-pressed={seleccionado === item.id && modo === 'demo'}
            >
              <span className="perfil__id">{item.id}</span>
              <span className="perfil__edad">{item.edad} años</span>
              <span className="perfil__ciudad">{item.ciudad || 'Sin ciudad'}</span>
              <span className="perfil__intereses">{item.intereses.slice(0, 2).join(' · ')}</span>
              <span className="perfil__presupuesto">{formatSoles(item.presupuesto)}/mes</span>
            </button>
          ))}
        </div>

        {perfil && (
          <div className="panel perfil-detalle">
            <div className="perfil-detalle__cabecera">
              <div>
                <p className="sobrelinea">{perfil.id} · perfil demo</p>
                <h3>{perfil.intereses.slice(0, 3).join(' · ')}</h3>
                <p>
                  {perfil.edad} años · {perfil.grado || 'Secundaria'} · {perfil.ciudad || 'Ciudad no indicada'}
                </p>
              </div>
              {cartaEjemplo && (
                <div className="muestra-carta">
                  <Carta
                    carrera={cartaEjemplo.carrera}
                    desglose={cartaEjemplo.desglose}
                    fase="DETALLE"
                    variant="mini"
                  />
                  <small>Mayor afinidad</small>
                </div>
              )}
            </div>

            <dl className="perfil-detalle__datos">
              <div>
                <dt>Presupuesto</dt>
                <dd>{formatSoles(perfil.presupuesto)} al mes</dd>
              </div>
              <div>
                <dt>Preferencia</dt>
                <dd>{perfil.preferencia}</dd>
              </div>
              <div>
                <dt>Preocupación</dt>
                <dd>{perfil.preocupacion}</dd>
              </div>
            </dl>

            <div className="notas">
              {NOTAS.map((nota) => (
                <span key={nota.key} className={`nota nota--${perfil.notas[nota.key] ?? 'B'}`}>
                  <span>{nota.label}</span>
                  <b>{perfil.notas[nota.key] ?? 'B'}</b>
                </span>
              ))}
            </div>

            <button type="button" className="btn btn--primario btn--ancho" onClick={comenzarDemo}>
              Empezar con {perfil.id}
            </button>
          </div>
        )}

        <button
          type="button"
          className={`btn btn--ancho ${modo === 'propio' ? 'btn--secundario' : 'btn--fantasma'}`}
          onClick={() => setModo(modo === 'propio' ? 'demo' : 'propio')}
        >
          {modo === 'propio' ? 'Volver a los perfiles demo' : 'Crear mi propio perfil'}
        </button>

        {modo === 'propio' && (
          <div className="panel formulario">
            <div className="seccion__cabecera">
              <div>
                <p className="sobrelinea">Perfil propio</p>
                <h3>Cuéntanos lo justo para orientar</h3>
              </div>
            </div>

            <div className="form-grid">
              <label className="campo">
                <span>Nombre o apodo (opcional)</span>
                <input value={nombre} onChange={(event) => setNombre(event.target.value)} placeholder="Ej. Alex" />
              </label>
              <label className="campo">
                <span>Edad</span>
                <input
                  type="number"
                  min={12}
                  max={25}
                  value={edad}
                  onChange={(event) => setEdad(Number(event.target.value))}
                />
              </label>
              <label className="campo">
                <span>Ciudad (opcional)</span>
                <input value={ciudad} onChange={(event) => setCiudad(event.target.value)} placeholder="Ej. Arequipa" />
              </label>
              <label className="campo">
                <span>Presupuesto mensual en soles</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={presupuesto}
                  onChange={(event) => setPresupuesto(Number(event.target.value))}
                />
              </label>
            </div>

            <label className="campo">
              <span>¿Qué buscas?</span>
              <select value={preferencia} onChange={(event) => setPreferencia(event.target.value)}>
                {PREFERENCIAS.map((opcion) => (
                  <option key={opcion} value={opcion}>
                    {opcion}
                  </option>
                ))}
              </select>
            </label>

            <label className="campo">
              <span>¿Qué te preocupa de elegir?</span>
              <textarea
                value={preocupacion}
                onChange={(event) => setPreocupacion(event.target.value)}
                rows={2}
                placeholder="Ej. no poder pagar la pensión o elegir mal"
              />
            </label>

            <fieldset className="notas-editor">
              <legend>Tus notas en el colegio</legend>
              {NOTAS.map((nota) => (
                <label key={nota.key} className="nota-editor">
                  <span>{nota.label}</span>
                  <select
                    value={notas[nota.key] ?? 'B'}
                    onChange={(event) =>
                      setNotas((previo) => ({ ...previo, [nota.key]: event.target.value as Nota }))
                    }
                  >
                    {['AD', 'A', 'B', 'C'].map((valor) => (
                      <option key={valor} value={valor}>
                        {valor}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </fieldset>

            <div className="campo">
              <span>Intereses (elige etiquetas o escribe con tus palabras)</span>
              <div className="tags">
                {tagsDisponibles.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={`chip-filtro${tags.includes(tag) ? ' chip-filtro--activo' : ''}`}
                    onClick={() => alternarTag(tag)}
                    aria-pressed={tags.includes(tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <label className="campo">
              <span>Escríbelo con tus palabras</span>
              <textarea
                value={textoIntereses}
                onChange={(event) => setTextoIntereses(event.target.value)}
                rows={2}
                placeholder="Ej. me gusta programar y los videojuegos"
              />
            </label>

            {mapeadas.length > 0 && (
              <div className="mapeo">
                <p>Encontramos estas etiquetas del catálogo. Confírmalas si te representan:</p>
                <div className="tags">
                  {mapeadas.map((tag) => (
                    <button key={tag} type="button" className="chip-filtro" onClick={() => alternarTag(tag)}>
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button type="button" className="btn btn--primario btn--ancho" onClick={comenzarPropio}>
              Crear mi perfil y empezar
            </button>
            <p className="nota-pie">
              No pedimos datos personales reales. Lo que escribas se queda en este navegador.
            </p>
          </div>
        )}
      </section>

    </div>
  );
}
