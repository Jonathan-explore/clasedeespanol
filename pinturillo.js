/* ════════════════════════════════════════════════════════════════
   PINTURILLO · Tegn og gæt (dibuja y adivina) — español A1
   Dos modos:
     1) "Én enhed pr. gruppe"  → local, sin internet (1 dispositivo por grupo).
     2) "Rum med kode (WiFi)"  → multijugador entre dispositivos vía Supabase Realtime.
   Vocabulario A1: animales/comida, acciones/naturaleza, cuerpo/ropa, colores.
   Expone window.renderPinturillo(), llamado por el router de script.js.
   ════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Helpers ─────────────────────────────────────────────────── */
  function h(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function say(t) { try { if (window.speakSpanish) window.speakSpanish(t); } catch (e) {} }
  function fmt(s) { const m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  // Normaliza para comparar respuestas (sin acentos, sin artículo, minúsculas)
  function norm(s) {
    return String(s).toLowerCase().trim()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/^(el|la|los|las|un|una|unos|unas)\s+/, '')
      .replace(/[^a-zñ0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function roomCode() { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; }

  // Distancia de edición (para detectar "casi": perrro → perro)
  function lev(a, b) {
    if (a === b) return 0;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  // 'ok' | 'close' | 'da' (lo escribió en danés) | 'no'
  // "es un perro" o "perros" cuentan como acierto: si no, el texto saldría en el chat
  // y le daría la respuesta a toda la sala.
  function judgeGuess(text, word) {
    const g = norm(text), a = norm(word.es);
    if (!g || !a) return 'no';
    const forms = [a, a + 's', a + 'es'];
    if (forms.includes(g)) return 'ok';
    const toks = g.split(' ');
    if (toks.some(t => forms.includes(t)) || (a.includes(' ') && g.includes(a))) return 'ok';
    const tol = a.length >= 6 ? 2 : 1;
    if (toks.concat([g]).some(t => lev(t, a) <= tol)) return 'close';
    const da = norm(String(word.da || '').replace(/^at\s+/i, ''));
    if (da && (g === da || g === norm(word.da || ''))) return 'da';
    return 'no';
  }
  // Cuántas letras se destapan como pista: 1 en palabras cortas, como mucho 2
  function maxReveals(nLetters) { return Math.min(2, Math.max(1, Math.floor(nLetters / 3)), nLetters - 1); }

  // Clasificación con empates: mismo marcador = mismo puesto, y título "Uafgjort"
  function rankList(players) {
    const sorted = players.slice().sort((a, b) => b.score - a.score);
    return sorted.map((p, i) => ({ p, pos: sorted.findIndex(q => q.score === p.score) + 1, top: p.score === sorted[0].score }));
  }
  function winnerTitle(players) {
    const r = rankList(players);
    if (!r.length) return 'Spillet er slut!';
    const tops = r.filter(x => x.top).map(x => x.p.name);
    if (tops.length === 1) return esc(tops[0]) + ' vinder!';
    return 'Uafgjort! ' + tops.map(esc).join(' & ');
  }

  // Trazos por red, comprimidos: segmentos seguidos del mismo color/grosor se unen en
  // una polilínea [color, grosor, x0,y0,x1,y1,…] con coordenadas enteras 0..10000.
  // Un lienzo detallado cabe así en un solo mensaje de Realtime. ['c'] = borrar todo.
  function packOps(ops) {
    const out = []; let cur = null, lx = null, ly = null;
    const q = v => Math.round(v * 1e4);
    ops.forEach(op => {
      if (op.t === 'clear') { out.push(['c']); cur = null; return; }
      if (op.t !== 'seg') return;
      const a = q(op.a), b = q(op.b), c = q(op.c), d = q(op.d);
      if (cur && cur[0] === op.k && cur[1] === op.s && lx === a && ly === b) cur.push(c, d);
      else { cur = [op.k, op.s, a, b, c, d]; out.push(cur); }
      lx = c; ly = d;
    });
    return out;
  }
  function unpackOps(items) {
    const ops = [];
    (Array.isArray(items) ? items : []).forEach(it => {
      if (!Array.isArray(it)) return;
      if (it[0] === 'c') { ops.push({ t: 'clear' }); return; }
      const k = String(it[0]), s = +it[1];
      for (let i = 2; i + 3 < it.length; i += 2) ops.push({ t: 'seg', a: it[i] / 1e4, b: it[i + 1] / 1e4, c: it[i + 2] / 1e4, d: it[i + 3] / 1e4, k, s });
    });
    return ops;
  }

  /* ── Banco de palabras A1 ────────────────────────────────────── */
  // cat = etiqueta de categoría en danés (pista para quien adivina)
  const THEMES = {
    dyrmad:  { label: 'Dyr & mad',        cat: 'Dyr / mad' },
    natur:   { label: 'Handlinger & natur', cat: 'Handling / natur' },
    kroptoj: { label: 'Krop & tøj',       cat: 'Krop / tøj' },
    farver:  { label: 'Farver',           cat: 'Farve' }
  };
  const WORDS = {
    dyrmad: [
      { es: 'perro', da: 'hund' }, { es: 'gato', da: 'kat' }, { es: 'pez', da: 'fisk' },
      { es: 'pájaro', da: 'fugl' }, { es: 'caballo', da: 'hest' }, { es: 'vaca', da: 'ko' },
      { es: 'pan', da: 'brød' }, { es: 'manzana', da: 'æble' }, { es: 'plátano', da: 'banan' },
      { es: 'queso', da: 'ost' }, { es: 'leche', da: 'mælk' }, { es: 'pizza', da: 'pizza' },
      { es: 'huevo', da: 'æg' }, { es: 'pollo', da: 'kylling' }, { es: 'helado', da: 'is' },
      { es: 'pastel', da: 'kage' }
    ],
    natur: [
      { es: 'correr', da: 'at løbe' }, { es: 'dormir', da: 'at sove' }, { es: 'comer', da: 'at spise' },
      { es: 'beber', da: 'at drikke' }, { es: 'bailar', da: 'at danse' }, { es: 'saltar', da: 'at hoppe' },
      { es: 'llorar', da: 'at græde' }, { es: 'sol', da: 'sol' }, { es: 'luna', da: 'måne' },
      { es: 'árbol', da: 'træ' }, { es: 'flor', da: 'blomst' }, { es: 'lluvia', da: 'regn' },
      { es: 'estrella', da: 'stjerne' }, { es: 'montaña', da: 'bjerg' }, { es: 'nube', da: 'sky' },
      { es: 'mar', da: 'hav' }
    ],
    kroptoj: [
      { es: 'ojo', da: 'øje' }, { es: 'mano', da: 'hånd' }, { es: 'pie', da: 'fod' },
      { es: 'cabeza', da: 'hoved' }, { es: 'boca', da: 'mund' }, { es: 'nariz', da: 'næse' },
      { es: 'pelo', da: 'hår' }, { es: 'diente', da: 'tand' }, { es: 'camiseta', da: 'T-shirt' },
      { es: 'zapato', da: 'sko' }, { es: 'pantalón', da: 'bukser' }, { es: 'gorro', da: 'hue' },
      { es: 'vestido', da: 'kjole' }, { es: 'falda', da: 'nederdel' }, { es: 'gafas', da: 'briller' },
      { es: 'calcetín', da: 'sok' }
    ],
    farver: [
      { es: 'rojo', da: 'rød' }, { es: 'azul', da: 'blå' }, { es: 'verde', da: 'grøn' },
      { es: 'amarillo', da: 'gul' }, { es: 'negro', da: 'sort' }, { es: 'blanco', da: 'hvid' },
      { es: 'naranja', da: 'orange' }, { es: 'rosa', da: 'lyserød' }, { es: 'morado', da: 'lilla' },
      { es: 'marrón', da: 'brun' }, { es: 'gris', da: 'grå' }
    ]
  };
  function buildDeck(themeKeys) {
    let pool = [];
    themeKeys.forEach(k => { if (WORDS[k]) pool = pool.concat(WORDS[k].map(w => Object.assign({ theme: k, cat: THEMES[k].cat }, w))); });
    if (!pool.length) Object.keys(WORDS).forEach(k => pool = pool.concat(WORDS[k].map(w => Object.assign({ theme: k, cat: THEMES[k].cat }, w))));
    return shuffle(pool);
  }

  /* ── Máscara de pista: "_ a _ a" con letras reveladas ─────────── */
  function maskWord(word, revealSet) {
    return word.split('').map((ch, i) => {
      if (ch === ' ') return '&nbsp;&nbsp;';
      if (revealSet && revealSet.has(i)) return '<b>' + esc(ch) + '</b>';
      return '<span class="pn-blank">_</span>';
    }).join(' ');
  }
  // Devuelve índices de letras (no espacios) para revelar progresivamente
  function letterIndices(word) {
    const idx = []; for (let i = 0; i < word.length; i++) if (word[i] !== ' ') idx.push(i); return idx;
  }

  /* ── Motor de dibujo (canvas) ────────────────────────────────── */
  function DrawBoard(opts) {
    opts = opts || {};
    const wrap = h('div', 'pn-board');
    const canvas = h('canvas', 'pn-canvas');
    wrap.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    let enabled = false, down = false, last = null, activeId = null, activeType = null;
    let color = '#1a1a2e', size = 6, eraser = false;
    const ops = []; // log normalizado para repintar / sincronizar

    function cssSize() {
      const r = canvas.getBoundingClientRect();
      return { w: r.width || 600, h: r.height || 450 };
    }
    function resize(replay) {
      const { w, h: hh } = cssSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      paintBg();
      if (replay !== false) ops.forEach(drawOp);
    }
    function paintBg() { const { w, h: hh } = cssSize(); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore(); }
    // El grosor va en "píxeles de un lienzo de 600 px de ancho" y se escala al lienzo
    // real: así una línea gruesa en un móvil sale igual de gruesa en el portátil.
    function drawSeg(x0, y0, x1, y1, col, sz) {
      const { w, h: hh } = cssSize();
      const lw = Math.max(1, sz * w / 600);
      if (x0 === x1 && y0 === y1) {
        // un toque (segmento de longitud 0): Chrome no pinta las puntas redondas de una
        // línea vacía, así que el punto se dibuja como círculo
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x0 * w, y0 * hh, lw / 2, 0, Math.PI * 2); ctx.fill();
        return;
      }
      ctx.strokeStyle = col; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x0 * w, y0 * hh); ctx.lineTo(x1 * w, y1 * hh); ctx.stroke();
    }
    function drawOp(op) {
      if (op.t === 'seg') drawSeg(op.a, op.b, op.c, op.d, op.k, op.s);
      else if (op.t === 'clear') { paintBg(); }
    }
    // API remota: aplica operación recibida por red
    function applyOp(op) { if (op.t === 'clear') ops.length = 0; ops.push(op); drawOp(op); }
    function loadOps(arr) { ops.length = 0; paintBg(); (arr || []).forEach(op => { ops.push(op); drawOp(op); }); }

    function pos(e) {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / (r.width || 1);
      const y = (e.clientY - r.top) / (r.height || 1);
      // 4 decimales sobran (0,1 px en un lienzo de 1000 px) y aligeran lo que va por red
      const r4 = v => Math.round(Math.max(0, Math.min(1, v)) * 1e4) / 1e4;
      return { x: r4(x), y: r4(y) };
    }
    function onDown(e) {
      if (!enabled) return;
      // Un solo puntero a la vez: un segundo dedo (no primario) o la palma junto al lápiz
      // (otro tipo) no deben mover el trazo. Un nuevo puntero primario del mismo tipo sí
      // toma el relevo, por si el anterior se quedó colgado sin pointerup.
      if (down && e.pointerId !== activeId && !(e.isPrimary && e.pointerType === activeType)) return;
      e.preventDefault(); down = true; activeId = e.pointerId; activeType = e.pointerType; last = pos(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
      // un toque sin arrastrar también pinta (un punto: ojos, botones…)
      addSeg(last, last);
    }
    function addSeg(p0, p1) {
      const col = eraser ? '#ffffff' : color;
      const sz = eraser ? size * 3 : size;
      const op = { t: 'seg', a: p0.x, b: p0.y, c: p1.x, d: p1.y, k: col, s: sz };
      ops.push(op); drawOp(op);
      if (opts.onOp) opts.onOp(op);
    }
    function onMove(e) {
      if (!enabled || !down || e.pointerId !== activeId) return;
      e.preventDefault();
      const p = pos(e);
      if (p.x === last.x && p.y === last.y) return;
      addSeg(last, p);
      last = p;
    }
    function onUp(e) {
      if (activeId !== null && e && e.pointerId !== activeId) return;
      down = false; last = null; activeId = null;
    }
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    // pointercancel (gesto del sistema, rechazo de palma) no lanza pointerup:
    // sin esto el trazo se queda "pegado" y un lápiz dibuja solo con pasar por encima
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('lostpointercapture', onUp);
    window.addEventListener('pointerup', onUp);

    function clear(emit) {
      const op = { t: 'clear' };
      ops.length = 0; ops.push(op); drawOp(op);
      if (emit && opts.onOp) opts.onOp(op);
    }

    // Barra de herramientas (solo para quien dibuja)
    const palette = ['#1a1a2e', '#ef4444', '#fb923c', '#f59e0b', '#22c55e', '#0ea5e9', '#6366f1', '#ec4899', '#7c4a1e', '#9ca3af', '#ffffff'];
    const toolbar = h('div', 'pn-tools');
    const colorsWrap = h('div', 'pn-colors');
    palette.forEach((c, i) => {
      const b = h('button', 'pn-color' + (i === 0 ? ' active' : ''));
      b.style.background = c; b.dataset.c = c;
      if (c === '#ffffff') b.classList.add('pn-color-white');
      b.addEventListener('click', () => {
        eraser = false; color = c;
        colorsWrap.querySelectorAll('.pn-color').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        toolbar.querySelector('#pn-eraser').classList.remove('active');
      });
      colorsWrap.appendChild(b);
    });
    toolbar.appendChild(colorsWrap);
    const sizesWrap = h('div', 'pn-sizes');
    [[3, 'S'], [6, 'M'], [12, 'L'], [22, 'XL']].forEach((s, i) => {
      const b = h('button', 'pn-size' + (i === 1 ? ' active' : ''), '<span style="width:' + Math.min(s[0], 16) + 'px;height:' + Math.min(s[0], 16) + 'px"></span>');
      b.addEventListener('click', () => { size = s[0]; sizesWrap.querySelectorAll('.pn-size').forEach(x => x.classList.remove('active')); b.classList.add('active'); });
      sizesWrap.appendChild(b);
    });
    toolbar.appendChild(sizesWrap);
    const eraserBtn = h('button', 'pn-tool', '🩹 Viskelæder'); eraserBtn.id = 'pn-eraser';
    eraserBtn.addEventListener('click', () => { eraser = !eraser; eraserBtn.classList.toggle('active', eraser); });
    toolbar.appendChild(eraserBtn);
    const clearBtn = h('button', 'pn-tool', '🗑️ Ryd');
    clearBtn.addEventListener('click', () => clear(true));
    toolbar.appendChild(clearBtn);

    return {
      wrap, toolbar,
      setEnabled(v) { enabled = v; wrap.classList.toggle('pn-board--draw', v); },
      resize, clear, applyOp, loadOps,
      snapshot() { return ops.slice(); },
      mountResize() {
        // primer layout
        requestAnimationFrame(() => resize(true));
        const ro = new ResizeObserver(() => resize(true));
        ro.observe(wrap);
        this._ro = ro;
      },
      destroy() { try { this._ro && this._ro.disconnect(); } catch (e) {} window.removeEventListener('pointerup', onUp); }
    };
  }

  /* ── Estado global del módulo ────────────────────────────────── */
  let VIEW = null;     // sección DOM
  let CUR = null;      // controlador activo (local o wifi), con .destroy()

  function teardown() {
    if (CUR && CUR.destroy) { try { CUR.destroy(); } catch (e) {} }
    CUR = null;
  }

  /* ════════════════════════════════════════════════════════════
     MODO LOCAL — un dispositivo por grupo
     ════════════════════════════════════════════════════════════ */
  function startLocal(players, settings) {
    teardown();
    const deck = buildDeck(settings.themes);
    let deckPos = 0;
    const totalTurns = players.length * settings.rounds;
    let turn = 0;          // 0..totalTurns-1
    let drawerIdx = 0;     // índice en players
    let timer = null;
    let board = null;
    const G = { destroy() { if (timer) clearInterval(timer); if (board) board.destroy(); } };
    CUR = G;

    // Siempre 3 opciones: si quedan menos de 3 en la baraja, se baraja de nuevo
    function nextWordChoices() {
      if (deck.length - deckPos < 3) { const d2 = shuffle(deck); deck.length = 0; deck.push(...d2); deckPos = 0; }
      return deck.slice(deckPos, deckPos += 3);
    }

    function handoff() {
      if (turn >= totalTurns) return results();
      const drawer = players[drawerIdx];
      const round = Math.floor(turn / players.length) + 1;
      VIEW.innerHTML = `
<div class="pn-wrap">
  <div class="pn-handoff">
    <div class="pn-round-pill">Runde ${round} / ${settings.rounds}</div>
    <div class="pn-handoff-ico">🙈➡️✏️</div>
    <h2 class="pn-h2">Giv enheden til<br><span class="pn-drawer-name">${esc(drawer.name)}</span></h2>
    <p class="pn-sub">De andre må ikke kigge! ${esc(drawer.name)} vælger et ord og tegner det.</p>
    <button class="pn-btn pn-btn-go" id="pn-see">Jeg er ${esc(drawer.name)} — vis mit ord</button>
  </div>
</div>`;
      VIEW.querySelector('#pn-see').addEventListener('click', chooseWord);
    }

    function chooseWord() {
      const choices = nextWordChoices();
      const drawer = players[drawerIdx];
      VIEW.innerHTML = `
<div class="pn-wrap">
  <div class="pn-choose">
    <p class="pn-sub">${esc(drawer.name)}, vælg et ord at tegne:</p>
    <div class="pn-choice-cards">
      ${choices.map((w, i) => `<button class="pn-choice" data-i="${i}">
        <span class="pn-choice-es">${esc(w.es)}</span>
        <span class="pn-choice-da">${esc(w.da)} · ${esc(w.cat)}</span>
      </button>`).join('')}
    </div>
  </div>
</div>`;
      VIEW.querySelectorAll('.pn-choice').forEach(b => {
        b.addEventListener('click', () => playTurn(choices[+b.dataset.i]));
      });
    }

    function playTurn(word) {
      const drawer = players[drawerIdx];
      const T = settings.secs;
      let timeLeft = T;
      const letters = letterIndices(word.es);
      const reveal = new Set();
      const round = Math.floor(turn / players.length) + 1;

      VIEW.innerHTML = `
<div class="pn-wrap pn-play">
  <div class="pn-topbar">
    <div class="pn-tb-left"><span class="pn-tb-round">R${round}/${settings.rounds}</span> ✏️ <b>${esc(drawer.name)}</b> tegner</div>
    <div class="pn-tb-word"><span class="pn-cat">${esc(word.cat)}</span> <span id="pn-mask">${maskWord(word.es, reveal)}</span></div>
    <div class="pn-tb-timer" id="pn-timer">${fmt(timeLeft)}</div>
  </div>
  <div class="pn-secret pn-secret--hidden" id="pn-secret">Dit ord: <span class="pn-secret-w"><b>${esc(word.es)}</b> <span class="pn-secret-da">(${esc(word.da)})</span></span> · <button id="pn-hide" class="pn-mini">vis</button></div>
  <div id="pn-boardslot"></div>
  <div class="pn-guesspanel">
    <p class="pn-gp-title">Hvem gættede ordet rigtigt?</p>
    <div class="pn-winners">
      ${players.map((p, i) => i === drawerIdx ? '' : `<button class="pn-winner" data-i="${i}">${esc(p.name)}</button>`).join('')}
      <button class="pn-winner pn-winner-none" data-none="1">⏱️ Ingen / tiden er gået</button>
    </div>
  </div>
</div>`;

      board = DrawBoard({});
      const slot = VIEW.querySelector('#pn-boardslot');
      slot.appendChild(board.wrap);
      slot.appendChild(board.toolbar);
      board.setEnabled(true);
      board.mountResize();

      // Sin botón "hør" aquí: el dispositivo es de todo el grupo y lo oirían los que adivinan.
      // La pronunciación suena al final del turno, en la pantalla del resultado.
      // El ordenador está a la vista de todos: la palabra empieza tapada (ya la vio al elegirla)
      const secret = VIEW.querySelector('#pn-secret');
      const hideBtn = VIEW.querySelector('#pn-hide');
      hideBtn.addEventListener('click', () => {
        const hidden = secret.classList.toggle('pn-secret--hidden');
        hideBtn.textContent = hidden ? 'vis' : 'skjul';
      });

      // Revelado progresivo de letras: 2 pistas durante el turno
      const revealAt = [Math.floor(T * 0.55), Math.floor(T * 0.30)];

      function updateMask() { const m = VIEW.querySelector('#pn-mask'); if (m) m.innerHTML = maskWord(word.es, reveal); }
      // Por índice, no por nombre: dos "Emma" en el grupo no deben llevarse los puntos de la otra
      function endTurn(winnerIdx) {
        clearInterval(timer); timer = null;
        let pts = 0;
        const wp = winnerIdx != null ? players[winnerIdx] : null;
        if (wp) {
          pts = 30 + Math.round(70 * timeLeft / T);
          wp.score += pts;
          drawer.score += 25; // bonus al dibujante
        }
        showResult(word, wp ? wp.name : null, pts);
      }

      timer = setInterval(() => {
        timeLeft--;
        const tEl = VIEW.querySelector('#pn-timer');
        if (tEl) { tEl.textContent = fmt(timeLeft); tEl.classList.toggle('pn-low', timeLeft <= 10); }
        if (revealAt.includes(timeLeft) && reveal.size < maxReveals(letters.length)) {
          const hidden = letters.filter(i => !reveal.has(i));
          if (hidden.length > 1) { reveal.add(hidden[Math.floor(Math.random() * hidden.length)]); updateMask(); }
        }
        if (timeLeft <= 0) endTurn(null);
      }, 1000);

      VIEW.querySelectorAll('.pn-winner').forEach(b => {
        b.addEventListener('click', () => endTurn(b.dataset.none ? null : +b.dataset.i));
      });
    }

    function showResult(word, winnerName, pts) {
      if (board) { board.destroy(); board = null; }
      say(word.es);
      const sorted = players.slice().sort((a, b) => b.score - a.score);
      VIEW.innerHTML = `
<div class="pn-wrap">
  <div class="pn-result">
    <div class="pn-result-word">Ordet var: <b>${esc(word.es)}</b> <span class="pn-secret-da">(${esc(word.da)})</span></div>
    ${winnerName
        ? `<div class="pn-result-win">🎉 <b>${esc(winnerName)}</b> gættede rigtigt! +${pts} point<br><span class="pn-sub">${esc(players[drawerIdx].name)} (tegner) +25</span></div>`
        : `<div class="pn-result-win">⏱️ Ingen gættede ordet denne gang.</div>`}
    <div class="pn-mini-scores">
      ${sorted.map(p => `<div class="pn-ms-row"><span>${esc(p.name)}</span><b>${p.score}</b></div>`).join('')}
    </div>
    <button class="pn-btn pn-btn-go" id="pn-next">Næste tur →</button>
  </div>
</div>`;
      VIEW.querySelector('#pn-next').addEventListener('click', () => {
        turn++; drawerIdx = (drawerIdx + 1) % players.length;
        handoff();
      });
    }

    function results() {
      VIEW.innerHTML = `
<div class="pn-wrap">
  <div class="pn-final">
    <div class="pn-logo">PINTURILLO</div>
    <div class="pn-trophy">🏆</div>
    <h2 class="pn-h2">${winnerTitle(players)}</h2>
    <div class="pn-final-scores">
      ${rankList(players).map(r => `<div class="pn-fs-row ${r.top ? 'pn-fs-1' : ''}"><span class="pn-fs-pos">${r.pos}</span><span class="pn-fs-name">${esc(r.p.name)}</span><b>${r.p.score}</b></div>`).join('')}
    </div>
    <button class="pn-btn pn-btn-go" id="pn-again">↺ Spil igen</button>
  </div>
</div>`;
      VIEW.querySelector('#pn-again').addEventListener('click', () => renderEntry());
    }

    handoff();
  }

  /* ── Pantalla de configuración del modo local ────────────────── */
  function setupLocal() {
    let players = ['', '', ''];
    // draw() repinta todo el formulario: guarda aquí lo elegido para no perderlo
    // al añadir o quitar un jugador
    const cfg = { rounds: 2, secs: 60, themes: null };
    function draw() {
      VIEW.innerHTML = `
<div class="pn-wrap">
  <div class="pn-setup">
    <button class="pn-back" id="pn-back">← Tilbage</button>
    <div class="pn-logo">PINTURILLO</div>
    <h2 class="pn-h2">Én enhed pr. gruppe</h2>
    <p class="pn-sub">Skriv navnene på spillerne i gruppen. Én tegner, resten gætter højt — tryk så på hvem der gættede rigtigt.</p>

    <div class="pn-field"><span class="pn-field-lbl">Spillere</span>
      <div id="pn-players">
        ${players.map((p, i) => `<div class="pn-prow"><input class="pn-input pn-pname" data-i="${i}" maxlength="14" placeholder="Spiller ${i + 1}" value="${esc(p)}"/>${players.length > 2 ? `<button class="pn-del" data-i="${i}">✕</button>` : ''}</div>`).join('')}
      </div>
      <button class="pn-add" id="pn-add">+ Tilføj spiller</button>
    </div>

    <div class="pn-field"><span class="pn-field-lbl">Runder (hver spiller tegner pr. runde) <small id="pn-rounds-lbl">${cfg.rounds}</small></span>
      <input type="range" id="pn-rounds" class="pn-range" min="1" max="5" step="1" value="${cfg.rounds}"/></div>
    <div class="pn-field"><span class="pn-field-lbl">Tid pr. tur <small id="pn-secs-lbl">${fmt(cfg.secs)}</small></span>
      <input type="range" id="pn-secs" class="pn-range" min="40" max="120" step="10" value="${cfg.secs}"/></div>

    ${themePicker(cfg.themes)}

    <p class="pn-err" id="pn-err"></p>
    <button class="pn-btn pn-btn-go" id="pn-start">▶ Start spillet</button>
  </div>
</div>`;
      bindThemePicker();
      VIEW.querySelector('#pn-back').addEventListener('click', renderEntry);
      const rR = VIEW.querySelector('#pn-rounds'), rL = VIEW.querySelector('#pn-rounds-lbl');
      rR.addEventListener('input', () => rL.textContent = rR.value);
      const sR = VIEW.querySelector('#pn-secs'), sL = VIEW.querySelector('#pn-secs-lbl');
      sR.addEventListener('input', () => sL.textContent = fmt(+sR.value));
      const sync = () => {
        VIEW.querySelectorAll('.pn-pname').forEach(inp => { players[+inp.dataset.i] = inp.value; });
        cfg.rounds = +rR.value; cfg.secs = +sR.value;
        cfg.themes = Array.from(VIEW.querySelectorAll('.pn-theme.active')).map(b => b.dataset.k);
      };
      VIEW.querySelectorAll('.pn-pname').forEach(inp => inp.addEventListener('input', () => { players[+inp.dataset.i] = inp.value; }));
      VIEW.querySelectorAll('.pn-del').forEach(b => b.addEventListener('click', () => { sync(); players.splice(+b.dataset.i, 1); draw(); }));
      VIEW.querySelector('#pn-add').addEventListener('click', () => { sync(); if (players.length < 8) players.push(''); draw(); });
      VIEW.querySelector('#pn-start').addEventListener('click', () => {
        sync();
        const names = players.map(p => p.trim()).filter(Boolean);
        const err = VIEW.querySelector('#pn-err');
        if (names.length < 2) { err.textContent = 'Skriv mindst 2 spillere.'; return; }
        const themes = getPickedThemes();
        startLocal(names.map(n => ({ name: n, score: 0 })), { rounds: +rR.value, secs: +sR.value, themes });
      });
    }
    draw();
  }

  /* ── Selector de temas (compartido) ──────────────────────────── */
  function themePicker(picked) {
    return `<div class="pn-field"><span class="pn-field-lbl">Temaer</span>
      <div class="pn-themes" id="pn-themes">
        ${Object.keys(THEMES).map(k => `<button class="pn-theme${!picked || picked.includes(k) ? ' active' : ''}" data-k="${k}">${esc(THEMES[k].label)}</button>`).join('')}
      </div></div>`;
  }
  function bindThemePicker() {
    VIEW.querySelectorAll('.pn-theme').forEach(b => b.addEventListener('click', () => b.classList.toggle('active')));
  }
  function getPickedThemes() {
    const ks = Array.from(VIEW.querySelectorAll('.pn-theme.active')).map(b => b.dataset.k);
    return ks.length ? ks : Object.keys(THEMES);
  }

  /* ════════════════════════════════════════════════════════════
     MODO WiFi — salas en tiempo real (Supabase Realtime)
     ════════════════════════════════════════════════════════════ */
  function getClient() {
    if (window._sbClient) return window._sbClient;
    if (window.getDb) { try { return window.getDb(); } catch (e) {} }
    return null;
  }

  function maskFromPattern(pattern, revealed) {
    const rev = {}; (revealed || []).forEach(r => { rev[r.i] = r.ch; });
    return pattern.split('').map((ch, i) => {
      if (ch === ' ') return '&nbsp;&nbsp;';
      if (rev[i] != null) return '<b>' + esc(rev[i]) + '</b>';
      return '<span class="pn-blank">_</span>';
    }).join(' ');
  }

  /* ── Lobby / configuración WiFi ──────────────────────────────── */
  function setupWifi() {
    const client = getClient();
    VIEW.innerHTML = `
<div class="pn-wrap">
  <div class="pn-setup">
    <button class="pn-back" id="pn-back">← Tilbage</button>
    <div class="pn-logo">PINTURILLO</div>
    <h2 class="pn-h2">Rum med kode (WiFi)</h2>
    ${client ? '' : '<p class="pn-err">⚠ Kan ikke forbinde til serveren. Tjek internet/WiFi og prøv igen.</p>'}
    <p class="pn-sub">Lav et rum og del koden, eller skriv en kode for at deltage. Alle skal være på internet/WiFi.</p>

    <div class="pn-field"><span class="pn-field-lbl">Dit navn</span>
      <input class="pn-input" id="pn-name" maxlength="14" placeholder="F.eks. Sofie"/></div>

    <button class="pn-btn pn-btn-go" id="pn-create">➕ Opret nyt rum</button>

    <div class="pn-or">eller</div>

    <div class="pn-field"><span class="pn-field-lbl">Deltag med kode</span>
      <div class="pn-joinrow">
        <input class="pn-input pn-code-in" id="pn-code" maxlength="4" placeholder="ABCD" style="text-transform:uppercase"/>
        <button class="pn-btn pn-btn-join" id="pn-join">Deltag</button>
      </div></div>

    ${themePicker()}
    <p class="pn-sub" style="opacity:.6;font-size:.74rem">Temaer vælges af den, der opretter rummet.</p>
    <p class="pn-err" id="pn-err"></p>
  </div>
</div>`;
    bindThemePicker();
    VIEW.querySelector('#pn-back').addEventListener('click', renderEntry);
    const nameI = VIEW.querySelector('#pn-name');
    const errEl = VIEW.querySelector('#pn-err');
    function need() {
      if (!getClient()) { errEl.textContent = 'Ingen forbindelse til serveren.'; return null; }
      const n = nameI.value.trim();
      if (!n) { errEl.textContent = 'Skriv dit navn først.'; return null; }
      return n;
    }
    VIEW.querySelector('#pn-create').addEventListener('click', () => {
      const n = need(); if (!n) return;
      startWifi(n, roomCode(), true, getPickedThemes());
    });
    VIEW.querySelector('#pn-join').addEventListener('click', () => {
      const n = need(); if (!n) return;
      const code = (VIEW.querySelector('#pn-code').value || '').replace(/\s+/g, '').toUpperCase();
      // las salas siempre son 4 caracteres de CODE_CHARS (sin I, O, 0 ni 1)
      if (code.length !== 4 || [...code].some(c => !CODE_CHARS.includes(c))) { errEl.textContent = 'Rumkoden er 4 tegn, f.eks. K7PX. Tjek den igen.'; return; }
      startWifi(n, code, false, null);
    });
  }

  /* ── Partida WiFi ────────────────────────────────────────────── */
  // Un "host" lleva la partida (reloj, palabra, puntos) y los demás pintan su estado.
  // Si el host desaparece (sale, se le bloquea el móvil, pierde la WiFi), el jugador con
  // el id más bajo toma el relevo a los ~6 s. "epoch" sube con cada relevo: si el host
  // antiguo vuelve, sus mensajes (epoch menor) se ignoran y él pasa a ser jugador normal.
  function startWifi(myName, code, isHost, themes, tries) {
    teardown();
    const client = getClient();
    if (!client) { renderEntry(); return; }

    // Salir y volver a la MISMA sala enseguida: el canal anterior aún se está cerrando y
    // client.channel() devolvería ese canal moribundo. Se espera a que termine de cerrarse.
    const topic = 'realtime:pinturillo:' + code;
    const stale = (client.getChannels ? client.getChannels() : []).filter(c => c.topic === topic);
    if (stale.length && (tries || 0) < 3) {
      const waiting = { dead: false, destroy() { this.dead = true; } };
      CUR = waiting;
      VIEW.innerHTML = `<div class="pn-wrap"><div class="pn-lobby"><div class="pn-logo">PINTURILLO</div><p class="pn-sub">Forbinder til rum <b>${esc(code)}</b>…</p><div class="pn-spin"></div></div></div>`;
      Promise.all(stale.map(c => Promise.resolve().then(() => client.removeChannel(c)).catch(() => {})))
        .then(() => new Promise(r => setTimeout(r, 250)))
        .then(() => { if (!waiting.dead && CUR === waiting) startWifi(myName, code, isHost, themes, (tries || 0) + 1); });
      return;
    }

    const myId = uid();
    const settings = { rounds: 3, secs: 70, themes: themes || Object.keys(THEMES) };

    let STATE = null;          // estado de la partida (el host guarda además _word, secreto)
    let myWord = null;         // {es,da,turn} solo si soy el dibujante
    let board = null;
    let boardTurn = null;      // turno del lienzo actual (para no perder el dibujo al repintar)
    let ticker = null, endsAt = 0;
    let watchdog = null;
    let revealTO = null;       // pausa de 5,5 s entre turnos (host)
    let pendOps = [], pendTurn = null, flushT = null; // trazos pendientes de enviar (se agrupan)
    let syncT = null, stateT = null; // respuestas agrupadas a "needsync" / "needstate"
    let early = null;          // trazos que llegan antes que el estado de su turno
    let chatLog = [];
    let gameId = null;
    let renderKey = '';
    let deck = isHost ? buildDeck(settings.themes) : [];
    let deckPos = 0;
    let presence = {};         // id -> nombre
    let hostFlags = {};        // id -> epoch, de quien se anuncia como host en la presencia
    let hostThemes = null;     // temas del host (se heredan si hay relevo en el lobby)
    let alive = true;          // false tras destroy(): ningún temporizador ni callback debe tocar nada
    let joined = false, subscribedOnce = false;
    let turnSeq = 0;           // id de turno: nunca se repite, tampoco tras un relevo
    let epoch = 0;             // nº de relevos de host
    let lastStateAt = 0;       // último "state" recibido: si deja de llegar, el host está dormido
    let hostGoneSince = 0;
    const scoreBook = {};      // id -> puntos: sobrevive a una caída de conexión
    const nameBook = {};       // id -> nombre, para la clasificación de quien se fue

    const channel = client.channel('pinturillo:' + code, {
      config: { broadcast: { self: false }, presence: { key: myId } }
    });

    const G = {
      destroy() {
        alive = false;
        clearInterval(ticker); clearInterval(watchdog);
        [revealTO, flushT, syncT, stateT].forEach(t => { if (t) clearTimeout(t); });
        if (board) board.destroy();
        try { Promise.resolve(client.removeChannel(channel)).catch(() => {}); } catch (e) {}
      }
    };
    CUR = G;

    // Tras destroy() no se envía nada: channel.send en un canal cerrado cae a la API REST
    // y seguiría emitiendo a la sala.
    function bc(event, payload) {
      if (!alive) return;
      try { Promise.resolve(channel.send({ type: 'broadcast', event, payload: payload || {} })).catch(() => {}); } catch (e) {}
    }
    function track() {
      try { return Promise.resolve(channel.track({ name: myName, id: myId, host: isHost, ep: epoch, th: isHost ? settings.themes : null })).catch(() => {}); }
      catch (e) { return Promise.resolve(); }
    }

    // Un mensaje por pointermove satura la cuota de Realtime: se agrupan cada 80 ms.
    // Cada lote lleva su turno, para que un trazo rezagado no caiga en el dibujo siguiente.
    function queueOp(op) {
      const t = STATE ? STATE.turn : null;
      if (pendOps.length && pendTurn !== t) flushOps();
      pendTurn = t; pendOps.push(op);
      if (!flushT) flushT = setTimeout(flushOps, 80);
    }
    function flushOps() {
      if (flushT) { clearTimeout(flushT); flushT = null; }
      if (!pendOps.length) return;
      const ops = pendOps; pendOps = [];
      bc('draw', { turn: pendTurn, p: packOps(ops) });
    }
    // El dibujante manda el lienzo entero (a quien entra tarde o vuelve tras un corte)
    function sendSync() {
      if (syncT) return;
      syncT = setTimeout(() => {
        syncT = null;
        if (!alive || !board || !STATE || !amDrawer(STATE) || STATE.phase !== 'draw') return;
        flushOps();
        bc('sync', { turn: STATE.turn, p: packOps(board.snapshot()) });
      }, 300);
    }
    function curWord(s) { return myWord && s && myWord.turn === s.turn ? myWord : null; }
    function amDrawer(s) { return !!s && s.drawerId === myId; }

    /* ---------- HOST: lógica del juego ---------- */
    function presentIds() { return Object.keys(presence); }
    function pickWord() {
      if (deckPos >= deck.length) { deck = shuffle(buildDeck(settings.themes)); deckPos = 0; }
      return deck[deckPos++];
    }
    function hostStartGame() {
      const ids = presentIds();
      if (ids.length < 2) return false;
      Object.keys(scoreBook).forEach(k => { delete scoreBook[k]; });
      STATE = {
        hostId: myId, epoch, game: uid(), phase: 'draw', round: 1, totalRounds: settings.rounds, secs: settings.secs,
        themes: settings.themes, order: shuffle(ids), di: 0, turn: 0,
        drawerId: null, drawerName: '', cat: '', pattern: '', revealed: [], timeLeft: settings.secs,
        players: ids.map(id => ({ id, name: presence[id] || '?', score: 0 })),
        correctIds: [], result: null
      };
      hostBeginTurn();
      return true;
    }
    function hostBeginTurn() {
      if (!alive || !isHost || !STATE) return;
      // limpiar jugadores que se fueron del orden; di apunta al siguiente dibujante,
      // así que hay que restarle los que se fueron ANTES de él o se salta a alguien
      const prevOrder = STATE.order || [];
      const goneBefore = prevOrder.slice(0, STATE.di).filter(id => !presence[id]).length;
      STATE.order = prevOrder.filter(id => presence[id]);
      STATE.di = Math.max(0, STATE.di - goneBefore);
      // quien entra tarde (o vuelve tras perder la conexión) se apunta al final del orden
      presentIds().forEach(id => { if (!STATE.order.includes(id)) STATE.order.push(id); });
      if (STATE.order.length < 2) { hostEndGame(); return; }
      if (STATE.di >= STATE.order.length) { STATE.di = 0; STATE.round++; }
      if (STATE.round > STATE.totalRounds) { hostEndGame(); return; }
      const w = pickWord();
      myWord = null;
      STATE.turn = ++turnSeq;
      STATE.phase = 'draw';
      STATE.drawerId = STATE.order[STATE.di];
      STATE.drawerName = presence[STATE.drawerId] || '?';
      STATE.cat = w.cat;
      STATE.pattern = w.es.replace(/[^ ]/g, '_');
      STATE.revealed = [];
      STATE.timeLeft = STATE.secs;
      STATE.correctIds = [];
      STATE.result = null;
      STATE._word = { es: w.es, da: w.da }; // privado del host, se quita al difundir
      syncPlayers();
      // enviar palabra solo al dibujante
      if (STATE.drawerId === myId) myWord = { es: w.es, da: w.da, turn: STATE.turn };
      else sendWord();
      pushState();
      hostTick();
    }
    // Ojo: es un broadcast, le llega a toda la sala (cada cliente filtra por "to")
    function sendWord() {
      if (!isHost || !STATE || !STATE._word || STATE.phase !== 'draw' || STATE.drawerId === myId) return;
      bc('yourword', { to: STATE.drawerId, es: STATE._word.es, da: STATE._word.da, turn: STATE.turn });
    }
    // Lista de jugadores = los conectados + los que se fueron con puntos (para la clasificación)
    function syncPlayers() {
      (STATE.players || []).forEach(p => { scoreBook[p.id] = p.score; nameBook[p.id] = p.name; });
      const ids = presentIds();
      ids.forEach(id => { nameBook[id] = presence[id] || nameBook[id] || '?'; });
      const gone = Object.keys(scoreBook).filter(id => !presence[id] && scoreBook[id] > 0);
      STATE.players = ids.map(id => ({ id, name: nameBook[id], score: scoreBook[id] || 0 }))
        .concat(gone.map(id => ({ id, name: nameBook[id] || '?', score: scoreBook[id], off: true })));
    }
    function hostTick() {
      clearInterval(ticker);
      endsAt = Date.now() + STATE.timeLeft * 1000;
      ticker = setInterval(() => {
        if (!alive || !isHost || !STATE || STATE.phase !== 'draw' || !STATE._word) return;
        // Por reloj, no contando ticks: un navegador en segundo plano retrasa los
        // setInterval y el turno se alargaría
        const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
        if (left === STATE.timeLeft) return;
        STATE.timeLeft = left;
        const letters = letterIndices(STATE.pattern);
        const T = STATE.secs;
        const want = Math.min(maxReveals(letters.length), left <= Math.floor(T * 0.30) ? 2 : left <= Math.floor(T * 0.55) ? 1 : 0);
        while (STATE.revealed.length < want) {
          const hidden = letters.filter(i => !STATE.revealed.some(r => r.i === i));
          if (hidden.length <= 1) break;
          const i = hidden[Math.floor(Math.random() * hidden.length)];
          STATE.revealed.push({ i, ch: STATE._word.es[i] });
        }
        if (left <= 0) { hostEndTurn(false); return; }
        pushState();
      }, 250);
    }
    function hostHandleGuess(g) {
      if (!isHost || !STATE || STATE.phase !== 'draw' || !STATE._word) return;
      if (!g || typeof g.text !== 'string' || !g.id) return;
      if (g.id === STATE.drawerId) return;
      if (STATE.correctIds.includes(g.id)) return;
      const name = String(g.name || '?').slice(0, 14);
      const text = g.text.slice(0, 40);
      const verdict = judgeGuess(text, STATE._word);
      if (verdict === 'ok') {
        STATE.correctIds.push(g.id);
        const pts = 30 + Math.round(70 * Math.max(0, STATE.timeLeft) / STATE.secs);
        const gp = STATE.players.find(p => p.id === g.id); if (gp) gp.score += pts;
        const dp = STATE.players.find(p => p.id === STATE.drawerId); if (dp) dp.score += 20;
        hostChat({ kind: 'good', name, text: 'gættede rigtigt! +' + pts });
        const guessers = STATE.order.filter(id => id !== STATE.drawerId && presence[id]);
        if (guessers.every(id => STATE.correctIds.includes(id))) { hostEndTurn(true); return; }
        pushState();
      } else if (verdict === 'close') {
        // el texto no se enseña: "perrro" le daría la respuesta a todos
        hostChat({ kind: 'close', name, text: 'er tæt på! 🔥' });
      } else if (verdict === 'da') {
        // solo lo ve quien lo escribió
        hostChat({ kind: 'sys', to: g.id, text: '🇩🇰 Rigtigt ord — men skriv det på spansk!' });
      } else {
        hostChat({ kind: 'try', name, text });
      }
    }
    function hostEndTurn(allGuessed) {
      if (!STATE || !STATE._word) return;
      STATE.phase = 'reveal';
      STATE.result = { es: STATE._word.es, da: STATE._word.da, allGuessed: !!allGuessed };
      clearInterval(ticker); ticker = null;
      pushState();
      // guardado en revealTO para que destroy() lo cancele: si no, un host que sale
      // durante la pausa sigue jugando "fantasma" (ticker nuevo, pinta en VIEW, emite a la sala)
      if (revealTO) clearTimeout(revealTO);
      revealTO = setTimeout(() => { revealTO = null; if (!alive || !isHost || !STATE) return; STATE.di++; hostBeginTurn(); }, 5500);
    }
    function hostEndGame() {
      STATE.phase = 'over';
      clearInterval(ticker); ticker = null;
      syncPlayers();
      pushState();
    }
    function addChat(m) {
      if (!m || typeof m !== 'object') return;
      if (m.to && m.to !== myId) return; // mensaje privado para otro
      chatLog.push(m); if (chatLog.length > 40) chatLog.shift();
      appendChat(m);
    }
    function hostChat(msg) { bc('chat', msg); addChat(msg); }
    function pushState() {
      if (!STATE) return;
      const pub = Object.assign({}, STATE); delete pub._word;
      bc('state', pub);
      applyState(pub); // el host también se pinta
    }
    // Respuesta agrupada a quien pide el estado (recién llegado o reconectado)
    function answerState() {
      if (stateT) return;
      stateT = setTimeout(() => { stateT = null; if (alive && isHost && STATE) { sendWord(); pushState(); } }, 300);
    }

    /* ---------- Relevo de host ---------- */
    function currentHostId() {
      if (STATE) return STATE.hostId;
      let best = null;
      Object.keys(hostFlags).forEach(id => {
        if (best === null || hostFlags[id] > hostFlags[best] || (hostFlags[id] === hostFlags[best] && id < best)) best = id;
      });
      return best;
    }
    function hostNote(show) {
      const n = VIEW.querySelector('#pn-hostnote');
      if (!show) { if (n) n.remove(); return; }
      if (n) return;
      const p = h('p', 'pn-err', '⏳ Værten er væk — en anden overtager om lidt…'); p.id = 'pn-hostnote';
      const w = VIEW.querySelector('.pn-wrap'); if (w) w.prepend(p);
    }
    function watch() {
      if (!alive || isHost || !joined) { hostGoneSince = 0; return; }
      const hid = currentHostId();
      const busy = STATE && (STATE.phase === 'draw' || STATE.phase === 'reveal');
      // en juego el host manda el estado cada segundo (la pausa entre turnos dura 5,5 s)
      const ok = hid && presence[hid] && (!busy || Date.now() - lastStateAt < 10000);
      if (ok) { hostGoneSince = 0; hostNote(false); return; }
      if (!hostGoneSince) { hostGoneSince = Date.now(); return; }
      hostNote(true);
      if (Date.now() - hostGoneSince < 5000) return;
      const cands = presentIds().filter(id => id !== hid).sort();
      if (cands[0] === myId) takeOver();
    }
    function takeOver() {
      if (!alive || isHost) return;
      isHost = true; hostGoneSince = 0;
      epoch = Math.max(epoch, (STATE && +STATE.epoch) || 0, ...Object.values(hostFlags)) + 1;
      const th = (STATE && Array.isArray(STATE.themes) && STATE.themes) || hostThemes || settings.themes;
      settings.themes = th.filter(k => THEMES[k]);
      if (!settings.themes.length) settings.themes = Object.keys(THEMES);
      deck = buildDeck(settings.themes); deckPos = 0;
      track();
      renderKey = '';
      if (!STATE) { renderLobby(); return; }
      turnSeq = Math.max(turnSeq, +STATE.turn || 0);
      STATE = Object.assign({}, STATE, { hostId: myId, epoch });
      if (STATE.secs) settings.secs = STATE.secs;
      if (STATE.totalRounds) settings.rounds = STATE.totalRounds;
      (STATE.players || []).forEach(p => { scoreBook[p.id] = p.score; nameBook[p.id] = p.name; });
      hostChat({ kind: 'sys', text: '👑 ' + myName + ' er ny vært' });
      if (STATE.phase === 'over') { pushState(); return; }
      const mw = curWord(STATE);
      if (STATE.phase === 'draw' && amDrawer(STATE) && mw) {
        // soy yo quien dibuja: sé la palabra, el turno sigue donde iba
        STATE._word = { es: mw.es, da: mw.da };
        syncPlayers(); pushState(); hostTick();
        return;
      }
      // La palabra de este turno se fue con el host anterior: el mismo dibujante
      // empieza otra vez con una palabra nueva (o, si ya estaba en la pausa, el siguiente)
      if (STATE.phase === 'reveal') STATE.di++;
      hostBeginTurn();
    }
    function demote() {
      if (!isHost) return;
      isHost = false;
      clearInterval(ticker); ticker = null;
      if (revealTO) { clearTimeout(revealTO); revealTO = null; }
      renderKey = '';
      track();
    }

    /* ---------- CLIENTE: pintar desde el estado ---------- */
    function applyState(s) {
      if (!alive || !s) return;
      if (!isHost) STATE = s; // el host conserva su STATE (con _word secreto)
      if (s.game && s.game !== gameId) { gameId = s.game; chatLog = []; }
      const key = s.phase + '|' + s.turn + '|' + s.drawerId + '|' + s.round;
      if (key !== renderKey) { renderKey = key; fullRender(s); }
      else { patch(s); }
    }

    function fullRender(s) {
      // Mismo turno (draw → reveal, o repintado tras reconectar): conservar el dibujo
      const keep = board && s.turn === boardTurn ? board.snapshot() : null;
      flushOps();
      if (board) { board.destroy(); board = null; }
      if (s.phase === 'over') return renderOver(s);
      if (s.phase === 'reveal' || s.phase === 'draw') { boardTurn = s.turn; return renderPlay(s, keep); }
      renderLobby();
    }

    function renderPlay(s, keep) {
      const drawer = amDrawer(s);
      const canDraw = drawer && s.phase === 'draw';
      const mw = curWord(s);
      VIEW.innerHTML = `
<div class="pn-wrap pn-play">
  <div class="pn-topbar">
    <div class="pn-tb-left"><span class="pn-tb-round">R${esc(s.round)}/${esc(s.totalRounds)}</span> ✏️ <b>${esc(s.drawerName)}</b></div>
    <div class="pn-tb-word"><span class="pn-cat">${esc(s.cat)}</span> <span id="pn-mask">${maskFromPattern(String(s.pattern || ''), s.revealed)}</span></div>
    <div class="pn-tb-timer" id="pn-timer">${fmt(s.timeLeft)}</div>
  </div>
  ${drawer ? `<div class="pn-secret" id="pn-secret">Dit ord: <b id="pn-myword">${mw ? esc(mw.es) : '…'}</b> <span class="pn-secret-da" id="pn-myword-da">${mw ? '(' + esc(mw.da) + ')' : ''}</span> · <button id="pn-hear" class="pn-mini">🔊 hør</button></div>` : ''}
  <div class="pn-game2col">
    <div id="pn-boardslot" class="pn-boardcol"></div>
    <div class="pn-sidecol">
      <div class="pn-scorebox" id="pn-scores">${scoresHtml(s)}</div>
      <div class="pn-chat" id="pn-chat">${chatLog.map(chatRow).join('')}</div>
      ${drawer ? '<div class="pn-drawer-note">Du tegner — de andre gætter 🎨</div>'
        : `<form class="pn-guessform" id="pn-gform"><input class="pn-input" id="pn-guess" maxlength="20" placeholder="Skriv dit gæt på spansk…" autocomplete="off" autocapitalize="off" spellcheck="false"/><button class="pn-btn pn-btn-join" type="submit">Gæt</button></form>`}
    </div>
  </div>
  <div class="pn-roomtag">Rum: <b>${esc(code)}</b></div>
</div>`;
      const chatEl = VIEW.querySelector('#pn-chat'); if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;

      board = DrawBoard({ onOp: queueOp });
      const slot = VIEW.querySelector('#pn-boardslot');
      slot.appendChild(board.wrap);
      // En la pausa (reveal) ya no se dibuja: se ve el dibujo terminado junto a la solución
      if (canDraw) { slot.appendChild(board.toolbar); board.setEnabled(true); }
      else board.setEnabled(false);
      const had = keep && keep.length;
      if (had) board.loadOps(keep);
      if (early && early.turn === s.turn && !drawer) { early.ops.forEach(op => board.applyOp(op)); }
      if (early && early.turn <= s.turn) early = null;
      board.mountResize();

      if (drawer) {
        // tras reconectar, los demás pueden haberse perdido trazos: se reenvía todo
        if (canDraw && had) sendSync();
        if (canDraw && !mw && !isHost) bc('needword', { turn: s.turn });
        const hb = VIEW.querySelector('#pn-hear');
        if (hb) hb.addEventListener('click', () => { const w = curWord(STATE || s); if (w) say(w.es); });
      } else {
        // entra a mitad de turno: pedir el dibujo al dibujante
        if (s.phase === 'draw' && !had && s.timeLeft < s.secs - 1) bc('needsync', { turn: s.turn });
        const f = VIEW.querySelector('#pn-gform');
        if (f) f.addEventListener('submit', (e) => {
          e.preventDefault();
          const inp = VIEW.querySelector('#pn-guess'); const t = inp.value.trim(); if (!t || inp.disabled) return; inp.value = '';
          submitGuess(t);
        });
        updateGuessForm(s);
      }
      if (s.phase === 'reveal' && s.result) showRevealOverlay(s);
    }

    function updateGuessForm(s) {
      const inp = VIEW.querySelector('#pn-guess'); if (!inp) return;
      const btn = VIEW.querySelector('#pn-gform button');
      const done = Array.isArray(s.correctIds) && s.correctIds.includes(myId);
      const off = done || s.phase !== 'draw';
      inp.disabled = off; if (btn) btn.disabled = off;
      inp.placeholder = done ? '✅ Du har gættet ordet!' : s.phase !== 'draw' ? 'Næste tur starter snart…' : 'Skriv dit gæt på spansk…';
    }

    function showRevealOverlay(s) {
      const note = h('div', 'pn-reveal-banner');
      note.innerHTML = `Ordet var: <b>${esc(s.result.es)}</b> <span class="pn-secret-da">(${esc(s.result.da)})</span>`;
      // arriba, bajo la barra: al final de la página quedaba fuera de la pantalla en el móvil
      const top = VIEW.querySelector('.pn-topbar');
      if (top) top.insertAdjacentElement('afterend', note);
      say(s.result.es);
    }

    function renderOver(s) {
      const players = Array.isArray(s.players) ? s.players : [];
      VIEW.innerHTML = `
<div class="pn-wrap"><div class="pn-final">
  <div class="pn-logo">PINTURILLO</div><div class="pn-trophy">🏆</div>
  <h2 class="pn-h2">${winnerTitle(players)}</h2>
  <div class="pn-final-scores">
    ${rankList(players).map(r => `<div class="pn-fs-row ${r.top ? 'pn-fs-1' : ''}"><span class="pn-fs-pos">${r.pos}</span><span class="pn-fs-name">${esc(r.p.name)}</span><b>${esc(r.p.score)}</b></div>`).join('')}
  </div>
  ${isHost ? '<button class="pn-btn pn-btn-go" id="pn-restart">↺ Spil igen</button><p class="pn-err" id="pn-err"></p>' : '<p class="pn-sub">Venter på at værten starter igen…</p>'}
  <button class="pn-leave" id="pn-leave">Forlad rum</button>
</div></div>`;
      const rb = VIEW.querySelector('#pn-restart');
      if (rb) rb.addEventListener('click', () => {
        deck = shuffle(buildDeck(settings.themes)); deckPos = 0;
        if (!hostStartGame()) { const e = VIEW.querySelector('#pn-err'); if (e) e.textContent = 'Der skal være mindst 2 spillere i rummet.'; }
      });
      VIEW.querySelector('#pn-leave').addEventListener('click', renderEntry);
    }

    function scoresHtml(s) {
      const players = Array.isArray(s.players) ? s.players : [];
      const sorted = players.slice().sort((a, b) => b.score - a.score);
      return sorted.map(p => `<div class="pn-sc-row ${p.id === s.drawerId ? 'pn-sc-draw' : ''} ${s.correctIds && s.correctIds.includes(p.id) ? 'pn-sc-ok' : ''} ${p.off ? 'pn-sc-off' : ''}">
        <span>${p.id === s.drawerId ? '✏️ ' : ''}${esc(p.name)}${p.id === myId ? ' (dig)' : ''}${p.off ? ' 💤' : ''}</span><b>${esc(p.score)}</b></div>`).join('');
    }
    function chatRow(m) {
      if (m.kind === 'good') return `<div class="pn-chat-row pn-chat-good"><b>${esc(m.name)}</b> ${esc(m.text)}</div>`;
      if (m.kind === 'close') return `<div class="pn-chat-row pn-chat-close"><b>${esc(m.name)}</b> ${esc(m.text)}</div>`;
      if (m.kind === 'sys') return `<div class="pn-chat-row pn-chat-sys">${esc(m.text)}</div>`;
      return `<div class="pn-chat-row"><b>${esc(m.name)}:</b> ${esc(m.text)}</div>`;
    }
    function appendChat(m) {
      const c = VIEW.querySelector('#pn-chat'); if (!c) return;
      c.insertAdjacentHTML('beforeend', chatRow(m)); c.scrollTop = c.scrollHeight;
    }
    function patch(s) {
      const t = VIEW.querySelector('#pn-timer'); if (t) { t.textContent = fmt(s.timeLeft); t.classList.toggle('pn-low', s.timeLeft <= 10); }
      const m = VIEW.querySelector('#pn-mask'); if (m) m.innerHTML = maskFromPattern(String(s.pattern || ''), s.revealed);
      const sc = VIEW.querySelector('#pn-scores'); if (sc) sc.innerHTML = scoresHtml(s);
      updateGuessForm(s);
    }

    function submitGuess(text) {
      const g = { id: myId, name: myName, text };
      if (isHost) hostHandleGuess(g);
      else bc('guess', g);
    }

    function renderLobby() {
      const ids = presentIds();
      const hid = isHost ? myId : currentHostId();
      VIEW.innerHTML = `
<div class="pn-wrap"><div class="pn-lobby">
  <div class="pn-logo">PINTURILLO</div>
  <h2 class="pn-h2">Venterum</h2>
  <div class="pn-codebox">Rumkode<br><span class="pn-codebig">${esc(code)}</span><small>Del koden med din gruppe</small></div>
  <div class="pn-field"><span class="pn-field-lbl">Spillere (${ids.length})</span>
    <div class="pn-lobby-players">${ids.map(id => `<div class="pn-lp">${esc(presence[id] || '?')}${id === myId ? ' (dig)' : ''}${id === hid ? ' 👑' : ''}</div>`).join('')}</div>
  </div>
  ${isHost
        ? `<button class="pn-btn pn-btn-go" id="pn-startwifi" ${ids.length < 2 ? 'disabled' : ''}>${ids.length < 2 ? 'Venter på flere spillere…' : '▶ Start spillet'}</button>`
        : '<p class="pn-sub">Venter på, at værten starter spillet…</p>'}
  ${ids.length < 2 && !isHost ? '<p class="pn-sub">Der er ingen andre i rummet. Er koden rigtig?</p>' : ''}
  <button class="pn-leave" id="pn-leave">Forlad rum</button>
</div></div>`;
      const sb = VIEW.querySelector('#pn-startwifi');
      if (sb) sb.addEventListener('click', () => { if (!STATE) hostStartGame(); });
      VIEW.querySelector('#pn-leave').addEventListener('click', renderEntry);
    }

    /* ---------- Eventos del canal ---------- */
    channel.on('broadcast', { event: 'state' }, ({ payload: s }) => {
      if (!alive || !s || typeof s !== 'object') return;
      const se = +s.epoch || 0;
      if (se < epoch) return; // host antiguo que ha vuelto: ya no manda
      if (isHost) {
        if (s.hostId === myId) return;
        if (se === epoch && String(s.hostId) > myId) return; // dos hosts a la vez: se queda el id menor
        demote();
      }
      epoch = se; lastStateAt = Date.now(); hostGoneSince = 0;
      applyState(s);
    });
    channel.on('broadcast', { event: 'draw' }, ({ payload }) => {
      if (!payload) return;
      // lotes comprimidos ({p}); {ops} o un op suelto son de versiones anteriores
      const ops = payload.p ? unpackOps(payload.p) : Array.isArray(payload.ops) ? payload.ops : (payload.t ? [payload] : []);
      const t = payload.turn;
      if (t != null && STATE && t > (+STATE.turn || 0)) {
        // el trazo llegó antes que el estado de su turno: se guarda para ese lienzo
        if (!early || early.turn !== t) early = { turn: t, ops: [] };
        early.ops.push(...ops);
        return;
      }
      if (!STATE || amDrawer(STATE) || !board) return;
      if (t != null && t !== STATE.turn) return; // trazo rezagado de un turno anterior
      ops.forEach(op => board.applyOp(op));
    });
    channel.on('broadcast', { event: 'sync' }, ({ payload }) => {
      if (!payload || !STATE || amDrawer(STATE) || !board) return;
      if (payload.turn != null && payload.turn !== STATE.turn) return;
      board.loadOps(payload.p ? unpackOps(payload.p) : payload.ops);
    });
    channel.on('broadcast', { event: 'needsync' }, ({ payload }) => {
      if (STATE && amDrawer(STATE) && payload && payload.turn === STATE.turn) sendSync();
    });
    channel.on('broadcast', { event: 'needword' }, ({ payload }) => {
      if (isHost && STATE && payload && payload.turn === STATE.turn) sendWord();
    });
    channel.on('broadcast', { event: 'needstate' }, () => { if (isHost) answerState(); });
    channel.on('broadcast', { event: 'yourword' }, ({ payload }) => {
      if (!payload || payload.to !== myId) return;
      myWord = { es: String(payload.es), da: String(payload.da), turn: payload.turn };
      // solo se enseña si es la palabra de ESTE turno (no la de un turno anterior)
      const mw = curWord(STATE);
      if (!mw) return;
      const w = VIEW.querySelector('#pn-myword'); if (w) w.textContent = mw.es;
      const wd = VIEW.querySelector('#pn-myword-da'); if (wd) wd.textContent = '(' + mw.da + ')';
    });
    channel.on('broadcast', { event: 'guess' }, ({ payload }) => { if (isHost) hostHandleGuess(payload); });
    channel.on('broadcast', { event: 'chat' }, ({ payload }) => { addChat(payload); });

    channel.on('presence', { event: 'sync' }, () => {
      if (!alive) return;
      const st = channel.presenceState();
      presence = {}; hostFlags = {};
      Object.keys(st).forEach(k => {
        const metas = Array.isArray(st[k]) ? st[k] : [];
        const meta = metas[metas.length - 1] || {};
        presence[k] = String(meta.name || '?').slice(0, 14);
        const hm = metas.find(m => m && m.host);
        if (hm) { hostFlags[k] = +hm.ep || 0; if (Array.isArray(hm.th)) hostThemes = hm.th; }
      });
      if (isHost) {
        // otro host con más autoridad (relevo más reciente, o empate e id menor): le cedo el puesto
        const rival = Object.keys(hostFlags).find(id => id !== myId && (hostFlags[id] > epoch || (hostFlags[id] === epoch && id < myId)));
        if (rival) { demote(); bc('needstate'); }
      }
      if (!STATE) { renderLobby(); return; }
      if (isHost && STATE.phase !== 'over') {
        syncPlayers();
        // si el dibujante se cayó y ha vuelto, se perdió el "yourword": se lo reenvía
        sendWord();
        pushState();
      }
    });

    // Aviso de conexión perdida sin tirar la partida (realtime-js reintenta solo)
    function connNote() {
      if (VIEW.querySelector('#pn-conn')) return;
      const n = h('p', 'pn-err', '⚠ Forbindelsen blev afbrudt — prøver igen…'); n.id = 'pn-conn';
      const w = VIEW.querySelector('.pn-wrap'); if (w) w.prepend(n);
    }

    // Pantalla de "conectando…"
    VIEW.innerHTML = `<div class="pn-wrap"><div class="pn-lobby"><div class="pn-logo">PINTURILLO</div><p class="pn-sub">Forbinder til rum <b>${esc(code)}</b>…</p><div class="pn-spin"></div></div></div>`;

    watchdog = setInterval(watch, 1000);

    // Ojo: este callback se vuelve a llamar con SUBSCRIBED en cada reconexión del socket
    // (y con CHANNEL_ERROR en cada corte). En plena partida no hay que volver al lobby.
    channel.subscribe(async (status) => {
      if (!alive) return;
      if (status === 'SUBSCRIBED') {
        joined = true; subscribedOnce = true;
        await track();
        if (!alive) return;
        // partida en curso, o vuelta tras un corte: pedir el estado al host
        if (!isHost) bc('needstate');
        if (!STATE) { renderLobby(); return; }
        renderKey = ''; // repintar el estado actual (quita el aviso #pn-conn)
        if (isHost) pushState();
        else {
          applyState(STATE);
          if (STATE.phase === 'draw' && !amDrawer(STATE)) bc('needsync', { turn: STATE.turn });
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        // (al salir con removeChannel también llega CLOSED, pero entonces alive ya es false)
        joined = false;
        if (subscribedOnce) { connNote(); return; }
        VIEW.innerHTML = `<div class="pn-wrap"><div class="pn-lobby"><div class="pn-logo">PINTURILLO</div><p class="pn-err">⚠ Kunne ikke forbinde til rummet.<br>Tjek WiFi og prøv igen.</p><button class="pn-btn pn-btn-go" id="pn-retry">← Tilbage</button></div></div>`;
        const r = VIEW.querySelector('#pn-retry'); if (r) r.addEventListener('click', renderEntry);
      }
    });
  }

  /* ── Pantalla de entrada (elección de modo) ──────────────────── */
  function renderEntry() {
    teardown();
    VIEW.innerHTML = `
<div class="pn-wrap">
  <div class="pn-entry">
    <div class="pn-logo">PINTURILLO</div>
    <h2 class="pn-title">Tegn & gæt på spansk</h2>
    <p class="pn-sub">Én tegner et ord, resten gætter. Hurtige gæt giver flere point! ✏️🎨</p>
    <div class="pn-modes">
      <button class="pn-mode" id="pn-mode-local">
        <span class="pn-mode-ico">📱</span>
        <span class="pn-mode-name">Én enhed pr. gruppe</span>
        <span class="pn-mode-desc">Uden internet. Én telefon/tablet pr. gruppe — giv den videre på skift.</span>
      </button>
      <button class="pn-mode" id="pn-mode-wifi">
        <span class="pn-mode-ico">🌐</span>
        <span class="pn-mode-name">Rum med kode (WiFi)</span>
        <span class="pn-mode-desc">Hver elev på sin egen enhed. Lav et rum og del koden. Kræver WiFi.</span>
      </button>
    </div>
  </div>
</div>`;
    VIEW.querySelector('#pn-mode-local').addEventListener('click', setupLocal);
    VIEW.querySelector('#pn-mode-wifi').addEventListener('click', setupWifi);
  }

  /* ── Entrada pública (router) ────────────────────────────────── */
  window.renderPinturillo = function () {
    VIEW = document.getElementById('view-pinturillo');
    if (!VIEW) return;
    renderEntry();
  };
  window.__pinturilloTeardown = teardown;

  // Exponer utilidades para tests / modo wifi
  window.__pinturillo = { norm, maskWord, letterIndices, buildDeck, DrawBoard, WORDS, THEMES, fmt };
})();
