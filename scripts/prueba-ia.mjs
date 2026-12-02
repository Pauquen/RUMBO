import { chromium } from 'playwright-core';

/** Por defecto, Vite en 5173 con la API en 3001. El build de producción sirve ambos en el mismo origen. */
const API = (process.env.RUMBO_API ?? 'http://localhost:3001').replace(/\/+$/, '');
const BASE = `${(process.env.RUMBO_WEB ?? 'http://localhost:5173').replace(/\/+$/, '')}/`;
const fallos = [];

function comprobar(nombre, condicion, detalle = '') {
  console.log(`${condicion ? 'OK ' : 'FALLA'} · ${nombre}${detalle ? ` · ${detalle}` : ''}`);
  if (!condicion) fallos.push(nombre);
}

async function crearPartida(cartas = 5) {
  const catalogo = await (await fetch(`${API}/api/catalogo`)).json();
  const ids = catalogo.carreras.slice(0, cartas).map((carrera) => carrera.id);
  const respuesta = await fetch(`${API}/api/partidas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ perfilId: 'P01', cartasIniciales: ids }),
  });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw new Error(JSON.stringify(datos));
  return datos.partida.id;
}

async function post(id, ruta, cuerpo = {}) {
  const respuesta = await fetch(`${API}/api/partidas/${id}/${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw new Error(`${ruta}: ${JSON.stringify(datos)}`);
  return datos;
}

async function jugarHastaReporte(id) {
  let datos = { partida: { fase: 'R1_AJUSTE' } };
  for (let i = 0; i < 12 && datos.partida.fase !== 'REPORTE'; i += 1) {
    const fase = datos.partida.fase;
    if (fase.endsWith('_AJUSTE')) datos = await post(id, 'ronda/jugar');
    else if (fase.endsWith('_RESULTADO')) datos = await post(id, 'ronda/siguiente');
    else if (fase.endsWith('_SOLTAR')) {
      const sugerida = datos.partida.resultados.at(-1)?.sugerenciaSoltar;
      if (sugerida) await post(id, 'ronda/soltar', { accion: 'conservar', cartaId: sugerida });
      datos = await post(id, 'ronda/siguiente');
    } else break;
  }
  if (datos.partida.fase !== 'REPORTE') throw new Error('No llegó a REPORTE');
}

const navegador = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox'],
});

async function nuevaPagina(viewport) {
  const contexto = await navegador.newContext({ viewport });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('console', (mensaje) => {
    if (mensaje.type() === 'error') errores.push(mensaje.text());
  });
  pagina.on('pageerror', (error) => errores.push(String(error)));
  return { contexto, pagina, errores };
}

async function abrirMesa(pagina, id, selector = '.rumbo-pantalla') {
  await pagina.goto(BASE, { waitUntil: 'domcontentloaded' });
  await pagina.evaluate((partidaId) => {
    sessionStorage.setItem('rumbo-dinamica-id', partidaId);
  }, id);
  await pagina.goto(`${BASE}#/rumbo`, { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector(selector, { timeout: 8000 });
  await pagina.waitForTimeout(400);
}

async function abrirIA(pagina) {
  const comodin = pagina.locator('.rumbo-ia-carta__boton');
  if (await comodin.count()) await comodin.first().click();
  else await pagina.locator('.rumbo-cabecera__ia').click();
  await pagina.waitForSelector('.sheet--lateral', { timeout: 5000 });
  await pagina.waitForTimeout(320);
}

// ---------- Escritorio ----------
{
  const { contexto, pagina, errores } = await nuevaPagina({ width: 1440, height: 900 });
  await abrirMesa(pagina, await crearPartida());
  await abrirIA(pagina);

  const caja = await pagina.locator('.sheet--lateral').boundingBox();
  comprobar('panel flotante, no ocupa la altura completa', Boolean(caja) && caja.height < 900 * 0.85, caja ? `${Math.round(caja.width)}x${Math.round(caja.height)}` : 'sin caja');
  comprobar('panel angosto a la derecha', Boolean(caja) && caja.width <= 400 && caja.x > 1440 / 2);

  const overflow = await pagina.evaluate(() => document.body.style.overflow);
  comprobar('la página no queda con scroll bloqueado', overflow !== 'hidden', `overflow="${overflow}"`);

  const scroll = await pagina.evaluate(async () => {
    const alto = document.documentElement.scrollHeight;
    window.scrollTo(0, 300);
    await new Promise((r) => setTimeout(r, 120));
    const y = window.scrollY;
    window.scrollTo(0, 0);
    return { alto, y };
  });
  comprobar('la página se puede desplazar', scroll.alto <= 900 ? true : scroll.y > 0, `alto=${scroll.alto} scrollY=${scroll.y}`);

  // El juego sigue respondiendo con el panel abierto.
  await pagina.getByRole('button', { name: /jugar ronda/i }).click({ timeout: 5000 });
  await pagina.waitForSelector('.rumbo-resultado', { timeout: 8000 });
  comprobar('el juego sigue jugable con el panel abierto', true);
  await pagina.screenshot({ path: '/tmp/ia-desktop-jugando.png', fullPage: false });

  // Arrastrar desde la cabecera.
  const antes = await pagina.locator('.sheet--lateral').boundingBox();
  const cabecera = await pagina.locator('.sheet--lateral .sheet__cabecera h2').boundingBox();
  if (cabecera && antes) {
    await pagina.mouse.move(cabecera.x + 60, cabecera.y + cabecera.height / 2);
    await pagina.mouse.down();
    await pagina.mouse.move(cabecera.x + 60 - 320, cabecera.y + cabecera.height / 2 - 240, { steps: 12 });
    await pagina.mouse.up();
    await pagina.waitForTimeout(250);
  }
  const despues = await pagina.locator('.sheet--lateral').boundingBox();
  comprobar(
    'el panel se puede arrastrar',
    Boolean(antes && despues) && Math.abs(despues.x - antes.x) > 150 && despues.y < antes.y - 100,
    despues ? `x=${Math.round(despues.x)} y=${Math.round(despues.y)}` : 'sin caja',
  );

  // Chat de la Carta IA durante el juego.
  await pagina.locator('.sheet--lateral textarea').fill('¿Qué carta me conviene?');
  await pagina.locator('.sheet--lateral textarea').press('Enter');
  await pagina.waitForSelector('.sheet--lateral .rumbo-ia__burbuja--ia', { timeout: 8000 });
  comprobar('el chat de la Carta IA responde', true);
  await pagina.screenshot({ path: '/tmp/ia-desktop-arrastrada.png', fullPage: false });

  // Minimizar y volver a abrir.
  await pagina.locator('.sheet__minimizar').click();
  await pagina.waitForTimeout(300);
  const colapsada = await pagina.locator('.sheet--lateral').boundingBox();
  comprobar('el panel se minimiza para seguir jugando', Boolean(colapsada) && colapsada.height < 120, colapsada ? `alto=${Math.round(colapsada.height)}` : 'sin caja');
  await pagina.screenshot({ path: '/tmp/ia-desktop-minimizada.png', fullPage: false });
  await pagina.locator('.sheet__minimizar').click();
  await pagina.waitForTimeout(300);

  await pagina.locator('.sheet--lateral .sheet__cabecera button[aria-label="Cerrar"]').click();
  await pagina.waitForTimeout(300);
  comprobar('se cierra y libera la página', (await pagina.locator('.sheet-overlay').count()) === 0);
  comprobar('sin errores de consola en escritorio', errores.length === 0, errores.slice(0, 3).join(' | '));
  await contexto.close();
}

// ---------- Móvil ----------
{
  const { contexto, pagina, errores } = await nuevaPagina({ width: 390, height: 844 });
  await abrirMesa(pagina, await crearPartida());
  await abrirIA(pagina);

  const caja = await pagina.locator('.sheet--lateral').boundingBox();
  comprobar('en móvil aparece como hoja al frente', Boolean(caja) && caja.y + caja.height >= 840 && caja.width <= 390, caja ? `${Math.round(caja.width)}x${Math.round(caja.height)}` : 'sin caja');
  const overflow = await pagina.evaluate(() => document.body.style.overflow);
  comprobar('en móvil la hoja sí bloquea el fondo', overflow === 'hidden', `overflow="${overflow}"`);

  const cabecera = await pagina.locator('.sheet--lateral .sheet__cabecera h2').boundingBox();
  if (cabecera) {
    await pagina.mouse.move(cabecera.x + 30, cabecera.y + cabecera.height / 2);
    await pagina.mouse.down();
    await pagina.mouse.move(cabecera.x + 30, cabecera.y - 200, { steps: 8 });
    await pagina.mouse.up();
    await pagina.waitForTimeout(250);
  }
  const despues = await pagina.locator('.sheet--lateral').boundingBox();
  comprobar('en móvil el arrastre no rompe la hoja', Boolean(despues) && despues.y + despues.height >= 840, despues ? `y=${Math.round(despues.y)}` : 'sin caja');
  await pagina.screenshot({ path: '/tmp/ia-movil.png', fullPage: false });
  comprobar('sin errores de consola en móvil', errores.length === 0, errores.slice(0, 3).join(' | '));
  await contexto.close();
}

// ---------- Informe final ----------
{
  const { contexto, pagina, errores } = await nuevaPagina({ width: 1280, height: 900 });
  const id = await crearPartida();
  await jugarHastaReporte(id);
  await abrirMesa(pagina, id, '.rumbo-reporte');

  const finalesCaja = await pagina.locator('.rumbo-reporte__bloque--finales').boundingBox();
  const asistenteCaja = await pagina.locator('.rumbo-reporte__asistente').boundingBox();
  comprobar(
    'el informe tiene 2 columnas en escritorio',
    Boolean(finalesCaja && asistenteCaja) &&
      asistenteCaja.x >= finalesCaja.x + finalesCaja.width - 8 &&
      Math.abs(asistenteCaja.y - finalesCaja.y) < 40,
    asistenteCaja ? `x=${Math.round(asistenteCaja.x)} y=${Math.round(asistenteCaja.y)}` : 'sin caja',
  );

  await pagina.evaluate(() => window.scrollTo(0, 600));
  await pagina.waitForTimeout(200);
  const asistenteScroll = await pagina.locator('.rumbo-reporte__asistente').boundingBox();
  comprobar(
    'la asistencia IA queda fija al leer los resultados',
    Boolean(asistenteScroll) && asistenteScroll.y >= 0 && asistenteScroll.y <= 40,
    asistenteScroll ? `y=${Math.round(asistenteScroll.y)}` : 'sin caja',
  );
  await pagina.screenshot({ path: '/tmp/ia-informe-2col.png', fullPage: false });
  await pagina.evaluate(() => window.scrollTo(0, 0));

  const contextoChat = pagina.locator('.rumbo-chat-informe__contexto');
  await contextoChat.scrollIntoViewIfNeeded();
  await pagina.waitForTimeout(300);
  comprobar('el chat muestra las rutas del informe', (await pagina.locator('.rumbo-chat-informe__ruta').count()) === 3);
  comprobar('el chat muestra los puntajes de las rondas', /Rondas:/.test(await pagina.locator('.rumbo-chat-informe__datos').innerText()));
  comprobar('el chat ofrece preguntas por ruta', (await pagina.getByRole('button', { name: /^Explícame / }).count()) >= 4);

  await pagina.getByRole('button', { name: 'Explícame mi informe' }).click();
  await pagina.waitForFunction(
    () =>
      document.querySelectorAll('.rumbo-chat-informe__mensaje--jugador').length >= 1 &&
      document.querySelectorAll('.rumbo-chat-informe__mensaje--ia').length >= 2,
    undefined,
    { timeout: 8000 },
  );
  comprobar('la IA responde sobre el informe', true);
  await pagina.waitForTimeout(700);
  await pagina.locator('.rumbo-reporte__bloque--chat').screenshot({ path: '/tmp/ia-informe.png' });

  await pagina.setViewportSize({ width: 390, height: 844 });
  await pagina.waitForTimeout(300);
  const finalesMovil = await pagina.locator('.rumbo-reporte__bloque--finales').boundingBox();
  const asistenteMovil = await pagina.locator('.rumbo-reporte__asistente').boundingBox();
  comprobar(
    'en móvil el informe vuelve a una columna',
    Boolean(finalesMovil && asistenteMovil) && asistenteMovil.y > finalesMovil.y + finalesMovil.height - 4,
    asistenteMovil ? `y=${Math.round(asistenteMovil.y)}` : 'sin caja',
  );
  await pagina.screenshot({ path: '/tmp/ia-informe-movil.png', fullPage: false });
  comprobar('sin errores de consola en el informe', errores.length === 0, errores.slice(0, 3).join(' | '));
  await contexto.close();
}

await navegador.close();

if (fallos.length) {
  console.log(`\n${fallos.length} comprobación(es) fallaron.`);
  process.exitCode = 1;
} else {
  console.log('\nTodas las comprobaciones pasaron.');
}
