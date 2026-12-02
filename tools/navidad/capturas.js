// Capturas de la Navidad en el móvil + comprobaciones. Uso: node capturas.js <carpeta> [pagina] [light] [ancho]
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const out = process.argv[2] || 'cap';
const pagina = process.argv[3] || 'index.html';
const tema = process.argv[4] || '';          // '' = por defecto de temporada, 'light' = claro
const ancho = +(process.argv[5] || 390);
const BASE = 'http://127.0.0.1:8765/';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  if (tema) await ctx.addInitScript(t => { try { localStorage.setItem('theme-jul', t); } catch (e) {} }, tema);
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errores.push('console: ' + m.text()); });
  await page.goto(BASE + pagina, { waitUntil: 'load' });
  await page.waitForTimeout(2300);
  const base = pagina.replace('.html', '') + (tema ? '-' + tema : '') + '-' + ancho;
  await page.screenshot({ path: path.join(out, base + '-arriba.png') });
  const info = await page.evaluate(() => {
    const sc = document.querySelector('.view.active') || document.scrollingElement;
    const r = {
      jul: document.documentElement.className, theme: document.documentElement.dataset.theme,
      anchoDoc: document.documentElement.scrollWidth, anchoVista: innerWidth,
      scrollW: sc.scrollWidth, clientW: sc.clientWidth,
      nisse: !!document.querySelector('.jul-escondido'),
      nisseEn: (document.querySelector('.jul-escondido') || {}).parentElement ? document.querySelector('.jul-escondido').parentElement.className : null,
      contador: (document.querySelector('.jul-contador') || {}).textContent,
      alto: sc.scrollHeight,
    };
    return r;
  });
  console.log(base, JSON.stringify(info), errores.length ? 'ERRORES: ' + errores.join(' | ') : 'sin errores');
  // página entera
  const sc = await page.evaluateHandle(() => document.querySelector('.view.active') || document.scrollingElement);
  await page.setViewportSize({ width: ancho, height: Math.min(info.alto + 10, 9000) });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, base + '-entera.png') });
  await page.setViewportSize({ width: ancho, height: 844 });
  await page.waitForTimeout(300);
  // tocar el nisse escondido
  const n = await page.$('.jul-escondido');
  if (n) {
    await n.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await n.tap();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(out, base + '-nisse-tocado.png') });
    console.log('tras tocar:', await page.evaluate(() => (document.querySelector('.jul-contador') || {}).textContent), await page.evaluate(() => document.querySelector('.jul-aviso') && document.querySelector('.jul-aviso').textContent));
  }
  // guía de la portada
  const g = await page.$('.jul-guia');
  if (g) {
    await g.scrollIntoViewIfNeeded();
    await g.tap();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, base + '-guia.png') });
  }
  // panel del contador
  const c = await page.$('.jul-contador');
  if (c) {
    await c.tap();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, base + '-panel.png') });
  }
  console.log('errores finales:', errores.length ? errores.join(' | ') : 'ninguno');
  await browser.close();
})();
