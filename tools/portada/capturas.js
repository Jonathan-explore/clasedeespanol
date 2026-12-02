// Capturas de la portada entera. Uso: node capturas.js [carpeta] [url]
// Móvil, tablet y escritorio, en tema claro y oscuro.
// Necesita el servidor local: python -m http.server 8765 --bind 127.0.0.1
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const out = process.argv[2] || 'capturas';
const BASE = (process.argv[3] || 'http://127.0.0.1:8765/').replace(/\/?$/, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(out, { recursive: true });

const devices = {
  movil: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  escritorio: { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 },
};

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  for (const theme of ['light', 'dark']) {
    for (const [name, opts] of Object.entries(devices)) {
      const ctx = await browser.newContext(opts);
      // el tema elegido se guarda en localStorage (por defecto, claro)
      await ctx.addInitScript(t => { try { localStorage.setItem('theme', t); } catch (e) {} }, theme);
      const page = await ctx.newPage();
      const errores = [];
      page.on('pageerror', e => errores.push(String(e)));
      await page.goto(BASE + 'index.html', { waitUntil: 'load' });
      await page.waitForTimeout(2200); // animaciones de entrada
      // la portada hace scroll dentro de #view-home: se agranda la ventana a todo su alto
      const h = await page.evaluate(() => document.getElementById('view-home').scrollHeight);
      await page.setViewportSize({ width: opts.viewport.width, height: Math.min(h + 10, 8000) });
      await page.waitForTimeout(500);
      const file = path.join(out, `portada-${name}-${theme === 'light' ? 'claro' : 'oscuro'}.png`);
      await page.screenshot({ path: file });
      console.log(file, `(${h} px)`, errores.length ? 'ERRORES: ' + errores.join(' | ') : '');
      await ctx.close();
    }
  }
  await browser.close();
})();
