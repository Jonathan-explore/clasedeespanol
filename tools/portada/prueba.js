// Prueba de la portada (index.html). Uso: node prueba.js [url]
// Necesita el servidor local: python -m http.server 8765 --bind 127.0.0.1
// (ver README.md de esta carpeta: se lanza desde una carpeta temporal con playwright-core)
const { chromium } = require('playwright-core');

const BASE = (process.argv[2] || 'http://127.0.0.1:8765/').replace(/\/?$/, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

let fallos = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK    ' : 'FALLO ') + msg); if (!cond) fallos++; };

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });

  for (const dev of ['móvil', 'escritorio']) {
    const opts = dev === 'móvil'
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1366, height: 900 } };
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', e => errores.push(String(e)));
    console.log('\n== ' + dev);

    await page.goto(BASE + 'index.html', { waitUntil: 'load' });
    await page.waitForTimeout(1500);

    // 1. Tema de la semana = el de número más alto; los demás, en orden, debajo
    const t = await page.evaluate(() => {
      const num = c => {
        const n = c.querySelector('.card-num');
        return n ? parseInt(n.textContent.replace(/\D+/g, ''), 10) : null;
      };
      const hero = document.querySelector('#tema-semana .mc-hero');
      const lista = [...document.querySelectorAll('#temas-grid .menu-card')];
      return {
        hero: hero ? num(hero) : null,
        heroHref: hero ? hero.getAttribute('href') : null,
        snart: !!document.querySelector('#tema-semana .card-soon'),
        lista: lista.map(num),
        soonEnLista: lista.some(c => c.classList.contains('card-soon')),
      };
    });
    ok(t.hero !== null && t.lista.every(n => n < t.hero), 'tema de la semana = el más alto (Tema ' + t.hero + ')');
    ok(t.lista.every((n, i, a) => i === 0 || a[i - 1] < n), 'temas anteriores en orden: ' + t.lista.join(', '));
    ok(t.snart && !t.soonEnLista, '«Snart» debajo del tema de la semana');

    // 2. Estructura
    const e = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map(x => x.id);
      return {
        secciones: [...document.querySelectorAll('#main-nav .hs-sec')].map(s => s.id),
        repetidos: ids.filter((v, i, a) => a.indexOf(v) !== i),
        juegosSinEtiqueta: [...document.querySelectorAll('.hs-grid-juegos .menu-card')]
          .filter(c => !c.querySelector('.hs-tag')).map(c => c.id),
        vistasFuera: [...document.querySelectorAll('section.view')]
          .filter(v => v.parentElement.id !== 'app-shell').map(v => v.id),
      };
    });
    ok(e.secciones.join() === 'sec-temas,sec-juegos,sec-herramientas', 'tres secciones: ' + e.secciones.join(', '));
    ok(e.repetidos.length === 0, 'sin ids repetidos ' + e.repetidos.join(' '));
    ok(e.juegosSinEtiqueta.length === 0, 'cada juego con su etiqueta ' + e.juegosSinEtiqueta.join(' '));
    ok(e.vistasFuera.length === 0, 'HTML bien cerrado: las vistas siguen en #app-shell ' + e.vistasFuera.join(' '));

    // 3. Todos los enlaces de las tarjetas existen
    const enlaces = await page.evaluate(() => Promise.all(
      [...document.querySelectorAll('#main-nav a.menu-card[href]')].map(a => a.getAttribute('href'))
        .map(h => fetch(h, { method: 'HEAD' }).then(r => h + ':' + r.status).catch(() => h + ':ERR'))
    ));
    ok(enlaces.length > 0 && enlaces.every(s => s.endsWith(':200')), 'enlaces: ' + enlaces.join(' '));

    // 4. Maquetación: filas de igual altura y nada se sale por los lados
    const filas = await page.evaluate(() => {
      const r = {};
      document.querySelectorAll('.hs-grid .menu-card .card-inner').forEach(el => {
        const b = el.getBoundingClientRect();
        const k = el.closest('.hs-grid').className + '@' + Math.round(b.top);
        (r[k] = r[k] || []).push(Math.round(b.height));
      });
      return Object.values(r).filter(h => h.length > 1).map(h => Math.max(...h) - Math.min(...h));
    });
    ok(filas.every(d => d <= 1), 'tarjetas de una misma fila con la misma altura');
    const lateral = await page.evaluate(() => {
      const v = document.querySelector('#view-home');
      return v.scrollWidth - v.clientWidth;
    });
    ok(lateral <= 0, 'sin scroll horizontal');

    // 5. Atajo «Juegos»: baja hasta la sección (o hasta el final, si no da para más)
    await page.click('.hs-jump a[href="#sec-juegos"]');
    await page.waitForTimeout(1200);
    const pos = await page.evaluate(() => {
      const v = document.querySelector('#view-home');
      const h = document.querySelector('#sec-juegos .hs-head').getBoundingClientRect();
      const bar = document.querySelector('.top-bar').getBoundingClientRect();
      return {
        top: Math.round(h.top), bar: Math.round(bar.bottom),
        alFinal: v.scrollTop >= v.scrollHeight - v.clientHeight - 2,
        hash: location.hash,
      };
    });
    ok(pos.top >= pos.bar && (pos.top < pos.bar + 120 || pos.alFinal),
      'atajo Juegos (cabecera a ' + pos.top + ' px, barra ' + pos.bar + (pos.alFinal ? ', final de página' : '') + ')');
    ok(pos.hash === '', 'el atajo no cambia la URL');

    // 6. Vistas de la SPA (data-view): abren y «Menu» vuelve
    for (const [card, vista] of [['card-spil', 'view-spil'], ['card-ordbog', 'view-ordbog']]) {
      await page.evaluate(id => document.getElementById(id).scrollIntoView(), card);
      await page.click('#' + card);
      await page.waitForTimeout(900);
      ok(await page.evaluate(id => document.getElementById(id).classList.contains('active'), vista), card + ' abre ' + vista);
      await page.evaluate(() => document.getElementById('back-btn').click());
      await page.waitForTimeout(900);
      ok(await page.evaluate(() => document.getElementById('view-home').classList.contains('active')), 'Menu vuelve a la portada');
    }

    // 7. Triple clic en el título: login de admin
    await page.evaluate(() => document.getElementById('view-home').scrollTo(0, 0));
    await page.click('#title-trigger .main-title', { clickCount: 3 });
    await page.waitForTimeout(500);
    ok(await page.evaluate(() => !document.getElementById('admin-modal').hidden), 'triple clic en el título abre el admin');
    await page.evaluate(() => document.getElementById('modal-close').click());
    await page.waitForTimeout(300);

    // 8. El tema de la semana navega a su página
    await page.click('#tema-semana .mc-hero');
    await page.waitForLoadState('load');
    ok(page.url().endsWith('/' + t.heroHref), 'el tema de la semana abre ' + t.heroHref);

    ok(errores.length === 0, 'sin errores de JS ' + errores.join(' | '));
    await ctx.close();
  }

  await browser.close();
  console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo bien');
  process.exit(fallos ? 1 : 0);
})();
