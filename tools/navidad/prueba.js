// Casos de la Navidad: apagado, fechas, ☀️/🌙, LinguaStrike, reducir movimiento y fiesta. Uso: node prueba.js [carpeta]
// Necesita el servidor local: python -m http.server 8765 --bind 127.0.0.1
const fs0 = require('fs'); fs0.mkdirSync(process.argv[2] || 'cap', { recursive: true });
const { chromium } = require('playwright-core');
const B = 'http://127.0.0.1:8765/';
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const nuevo = async (extra = {}) => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...extra });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(String(e)));
    return { ctx, p, errs };
  };
  // 1 · apagado
  let { ctx, p, errs } = await nuevo();
  await p.goto(B + 'index.html?jul=0', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  console.log('APAGADO', await p.evaluate(() => ({ cls: document.documentElement.className, theme: document.documentElement.dataset.theme, jul: document.querySelectorAll('[class*="jul-"]').length, logo: document.querySelector('.logo-icon').textContent, JUL: !!window.JUL })), errs);
  await p.screenshot({ path: (process.argv[2] || 'cap') + '/apagado-360.png', fullPage: false });
  await p.goto(B + 'tema3.html', { waitUntil: 'load' }); await p.waitForTimeout(800);
  console.log('APAGADO sigue en otra página (sessionStorage):', await p.evaluate(() => document.documentElement.className));
  await ctx.close();
  // 2 · fechas
  ({ ctx, p, errs } = await nuevo());
  for (const f of ['2026-12-01', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-27', '2026-12-31', '2027-01-03', '2027-01-06', '2027-01-07', '2026-11-30']) {
    await p.goto(B + 'index.html?jul-fecha=' + f, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(300);
    console.log(f, await p.evaluate(() => { const h = document.querySelector('.jul-hilsen'); const v = document.querySelector('.jul-lys-voks'); return (document.documentElement.classList.contains('jul') ? 'ON ' : 'OFF ') + (h ? h.innerText.replace(/\n/g, ' | ') : '-') + (v ? ' vela=' + getComputedStyle(v).height : ''); }));
  }
  await ctx.close();
  // 3 · botón claro/oscuro en temporada
  ({ ctx, p, errs } = await nuevo());
  await p.addInitScript(() => { if (!sessionStorage.getItem('x')) { localStorage.setItem('theme', 'light'); sessionStorage.setItem('x', 1); } });
  await p.goto(B + 'index.html', { waitUntil: 'load' }); await p.waitForTimeout(1200);
  console.log('Con theme=light guardado de antes ->', await p.evaluate(() => document.documentElement.dataset.theme === 'light' ? 'claro' : 'oscuro (Hyggeaften)'));
  await p.tap('#theme-toggle'); await p.waitForTimeout(200);
  console.log('Tras pulsar ☀️:', await p.evaluate(() => ({ theme: document.documentElement.dataset.theme, themeJul: localStorage.getItem('theme-jul'), theme_: localStorage.getItem('theme') })));
  await p.goto(B + 'tema2.html', { waitUntil: 'load' }); await p.waitForTimeout(600);
  console.log('En tema2 sigue:', await p.evaluate(() => document.documentElement.dataset.theme));
  // 4 · LinguaStrike oculta la nieve
  await p.goto(B + 'index.html', { waitUntil: 'load' }); await p.waitForTimeout(1200);
  await p.evaluate(() => document.getElementById('card-spil').click()); await p.waitForTimeout(800);
  console.log('En LinguaStrike:', await p.evaluate(() => ({ spil: document.body.classList.contains('spil-active'), nieve: getComputedStyle(document.querySelector('.jul-nieve')).display, cont: getComputedStyle(document.querySelector('.jul-contador')).display })), errs);
  await ctx.close();
  // 5 · menos movimiento
  ({ ctx, p, errs } = await nuevo({ reducedMotion: 'reduce' }));
  await p.goto(B + 'index.html', { waitUntil: 'load' }); await p.waitForTimeout(1000);
  console.log('Reduce motion: nieve=', await p.evaluate(() => !!document.querySelector('.jul-nieve')), 'llama anim=', await p.evaluate(() => getComputedStyle(document.querySelector('.jul-llama')).animationName));
  await ctx.close();
  // 6 · los 10 nisser -> fiesta
  ({ ctx, p, errs } = await nuevo());
  await p.addInitScript(() => localStorage.setItem('jul-nisser-2026', JSON.stringify(['tema1','tema2','tema3','tema4','tema5','tema6','tema7','bingo','pasarela'])));
  await p.goto(B + 'index.html', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  const n = await p.$('.jul-escondido'); await n.scrollIntoViewIfNeeded(); await n.tap(); await p.waitForTimeout(1300);
  await p.screenshot({ path: (process.argv[2] || 'cap') + '/fiesta-360.png' });
  console.log('Fiesta:', await p.evaluate(() => ({ panel: !!document.querySelector('.jul-fiesta'), cont: document.querySelector('.jul-contador').textContent })), errs);
  await p.tap('.jul-boton'); await p.waitForTimeout(300);
  console.log('Cerrada:', await p.evaluate(() => !document.querySelector('.jul-fondo')));
  await ctx.close();
  await b.close();
})();
