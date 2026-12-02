import { chromium } from 'playwright-core';

const navegador = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const pagina = await contexto.newPage();
const errores = [];
pagina.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
pagina.on('pageerror', (e) => errores.push(String(e)));

await pagina.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await pagina.screenshot({ path: '/tmp/1-inicio.png', fullPage: true });

// Elegir el perfil P08 (debatir; leer; sociedad)
const perfil = pagina.locator('button.perfil', { hasText: 'P08' });
await perfil.click();
const jugar = pagina.getByRole('button', { name: /empezar con/i });
await jugar.click();
await pagina.waitForURL(/swipe/);
await pagina.waitForTimeout(600);
await pagina.screenshot({ path: '/tmp/2-swipe.png', fullPage: true });

// Simular arrastre para ver el estado de arrastre
const deck = pagina.locator('.deck');
const caja = await deck.boundingBox();
if (caja) {
  await pagina.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await pagina.mouse.down();
  await pagina.mouse.move(caja.x + caja.width / 2 + 90, caja.y + caja.height / 2 - 10, { steps: 8 });
  await pagina.screenshot({ path: '/tmp/3-arrastre.png', fullPage: false });
  await pagina.mouse.move(caja.x + caja.width / 2 - 10, caja.y + caja.height / 2, { steps: 4 });
  await pagina.mouse.up();
}

// Jugar como estudiante de sociales: conservar lo que le atrae (Derecho,
// Comunicación, Educación, Trabajo Social, Economía) y descartar el resto.
const atractivas = [
  'Derecho',
  'Ciencias de la Comunicación',
  'Educación',
  'Trabajo Social',
  'Economía',
  'Psicología',
];
let conservadas = 0;
for (let i = 0; i < 40 && conservadas < 5; i += 1) {
  const boton = pagina.getByRole('button', { name: /^conservar/i });
  if (!(await boton.isVisible().catch(() => false))) break;
  const alt = (await pagina.locator('.deck__actual img.carta__arte').getAttribute('alt').catch(() => '')) || '';
  const texto = alt.replace('Carta de ', '');
  const leGusta = atractivas.some((nombre) => texto.includes(nombre));
  const conservarBtn = pagina.getByRole('button', { name: /^conservar/i });
  const descartarBtn = pagina.getByRole('button', { name: /^descartar/i });
  const usarDescartar = !leGusta && !(await descartarBtn.isDisabled());
  await (usarDescartar ? descartarBtn : conservarBtn).click();
  if (!usarDescartar) conservadas += 1;
  console.log(`  ${i}: ${usarDescartar ? 'descarto' : 'conservo'} · ${texto} · mano ${conservadas}`);
  await pagina.waitForTimeout(420);
}
await pagina.waitForTimeout(1500);
await pagina.screenshot({ path: '/tmp/4-mesa.png', fullPage: true });

// Abrir el desglose de compatibilidad de la carta seleccionada.
const compat = pagina.getByRole('button', { name: /ver compatibilidad/i });
if (await compat.isVisible().catch(() => false)) {
  await compat.click();
  await pagina.waitForTimeout(700);
  await pagina.locator('.rumbo-ficha').screenshot({ path: '/tmp/4b-compat.png' });
}

async function jugarRonda(numero) {
  const boton = pagina.getByRole('button', { name: /jugar ronda/i });
  if (!(await boton.isVisible().catch(() => false))) return false;
  await boton.click();
  await pagina.waitForTimeout(1400);
  await pagina.screenshot({ path: `/tmp/5-ronda-${numero}.png`, fullPage: true });
  const meta = pagina.locator('.rumbo-resultado').first();
  const texto = await meta.innerText().catch(() => '');
  console.log(`Ronda ${numero}:`, texto.split('\n').slice(0, 8).join(' | '));
  const clase = await meta.getAttribute('class');
  console.log('  clase:', clase);

  // Continuar a la fase de soltar
  const continuar = pagina.getByRole('button', { name: /continuar|ver mi reporte/i });
  if (await continuar.isVisible().catch(() => false)) {
    await continuar.click();
    await pagina.waitForTimeout(700);
  }
  // La hoja de soltar se abre sola al entrar en la fase de decisión.
  const hoja = pagina.locator('.sheet-overlay');
  await hoja.waitFor({ state: 'visible', timeout: 4000 }).catch(() => {});
  if ((await hoja.count()) > 0) {
    await pagina.screenshot({ path: `/tmp/5b-hoja-${numero}.png` });
    const soltar = hoja.getByRole('button', { name: /sí, soltarla/i });
    if (await soltar.isVisible().catch(() => false)) await soltar.click();
    await pagina.waitForTimeout(900);
    if ((await hoja.count()) > 0) await pagina.keyboard.press('Escape');
    await pagina.waitForTimeout(400);
  }
  const siguiente = pagina.getByRole('button', { name: /empezar la ronda|ver mi reporte/i });
  if (await siguiente.isVisible().catch(() => false)) {
    await siguiente.click();
    await pagina.waitForTimeout(900);
  }
  return true;
}

for (const r of [1, 2, 3]) {
  if (!(await jugarRonda(r))) break;
  await pagina.screenshot({ path: `/tmp/6-fin-${r}.png`, fullPage: true });
}

await pagina.waitForTimeout(800);
await pagina.screenshot({ path: '/tmp/7-final.png', fullPage: true });
console.log('URL final:', pagina.url());
console.log('Errores consola:', errores.length ? errores.slice(0, 6) : 'ninguno');
await navegador.close();
