/* ============================================================
   navidad.js — la Navidad «hygge» de toda la web
   ------------------------------------------------------------
   Se enciende sola del 1 de diciembre al 6 de enero (Día de
   Reyes) y se apaga sola el 7 de enero: no hay que quitar nada.

   Va en el <head> de cada página, SIN defer, después de los CSS:
       <link rel="stylesheet" href="navidad.css" />
       <script src="navidad.js"></script>
   pasarela.html lo carga con data-modo="mini": solo nieve y su
   nisse escondido, sin tocar sus colores.

   Para probar:
     ?jul=1 / ?jul=0           encender / apagar (se recuerda en la pestaña)
     ?jul-fecha=2026-12-24     hacer como si fuera otro día

   Qué hace:
   · pone la clase «jul» en <html>; navidad.css solo actúa con ella
   · tema de temporada «Hyggeaften» (oscuro) por defecto. Se guarda
     aparte, en localStorage 'theme-jul', para no pisar 'theme'
     (script.js y mini.js miran window.JUL para saber cuál leer)
   · nieve, guirnalda de luces y julehjerter
   · portada: kalenderlys con «N dage til jul», el logo 🎄 y el
     nisse guía sentado encima del tema de la semana
   · «Find nissen»: un nisse escondido en cada página de NISSER;
     los encontrados se guardan en localStorage 'jul-nisser-AÑO'
   · campanita suave (WebAudio), solo cuando se toca algo
   Notas y pruebas: tools/navidad/README.md
   ============================================================ */
(function(){
'use strict';

/* ── ¿Es temporada? ─────────────────────────────────────── */
var hoy = new Date();
var qf = /[?&]jul-fecha=(\d{4})-(\d{2})-(\d{2})/.exec(location.search);
if(qf) hoy = new Date(+qf[1], +qf[2]-1, +qf[3]);
var MES = hoy.getMonth(), DIA = hoy.getDate();
var on = MES === 11 || (MES === 0 && DIA <= 6);
var q = /[?&]jul=([01])/.exec(location.search);
try{
  if(q) sessionStorage.setItem('jul', q[1]);
  var s = sessionStorage.getItem('jul');
  if(s) on = s === '1';
}catch(e){}
if(!on) return;

var raiz = document.documentElement;
var yo = document.currentScript;
var MINI = !!(yo && yo.getAttribute('data-modo') === 'mini');
window.JUL = true;
raiz.classList.add('jul');
if(MINI) raiz.classList.add('jul-mini');
else{
  var t = null;
  try{ t = localStorage.getItem('theme-jul'); }catch(e){}
  raiz.dataset.theme = t === 'light' ? 'light' : '';
}

var QUIETO = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
var MOVIL = Math.min(innerWidth || 9999, (screen && screen.width) || 9999) <= 640;

/* ── Los nisser de «Find nissen»: uno por página ───────────
   Para añadir una página: ponle navidad.css + navidad.js y
   añádela aquí. El id es el nombre del archivo sin .html     */
var NISSER = [
  { id:'portada',  navn:'Forsiden', href:'index.html' },
  { id:'tema1',    navn:'Tema 1',   href:'tema1.html' },
  { id:'tema2',    navn:'Tema 2',   href:'tema2.html' },
  { id:'tema3',    navn:'Tema 3',   href:'tema3.html' },
  { id:'tema4',    navn:'Tema 4',   href:'tema4.html' },
  { id:'tema5',    navn:'Tema 5',   href:'tema5.html' },
  { id:'tema6',    navn:'Tema 6',   href:'tema6.html' },
  { id:'tema7',    navn:'Tema 7',   href:'tema7.html' },
  { id:'bingo',    navn:'Bingo',    href:'bingo.html' },
  { id:'pasarela', navn:'Pasarela', href:'pasarela.html' }
];
var TOTAL = NISSER.length;
/* Dónde se puede esconder (el primero que exista en la página
   no manda: se elige uno al azar entre todos los que haya)   */
var ESCONDITES = [
  '#sec-juegos .hs-head', '#sec-herramientas .hs-head', '.hs-sub', '.home-footer',
  '.bloque', '.tema-hero', '.tema-footer',
  '.bingo-h1', '.roles',
  '#p-inicio .lema', '#p-inicio .dos'
].join(',');

var archivo = (location.pathname.split('/').pop() || '').replace(/\.html?$/i, '');
var PAGINA = (!archivo || archivo === 'index') ? 'portada' : archivo;
var CLAVE = 'jul-nisser-' + (MES === 0 ? hoy.getFullYear() - 1 : hoy.getFullYear());

function encontrados(){
  try{
    var a = JSON.parse(localStorage.getItem(CLAVE) || '[]');
    return NISSER.filter(function(n){ return a.indexOf(n.id) >= 0; }).map(function(n){ return n.id; });
  }catch(e){ return []; }
}
function apuntar(id){
  var a = encontrados();
  if(a.indexOf(id) < 0) a.push(id);
  try{ localStorage.setItem(CLAVE, JSON.stringify(a)); }catch(e){}
  return a.length;
}

/* ── Dibujos ────────────────────────────────────────────────
   El nisse está sentado en un borde: la línea y=56 del dibujo
   coincide con el borde de arriba de lo que tiene debajo, y las
   piernas cuelgan por delante.
   guia = julenisse con barba y ropa roja (el de la portada);
   si no, un nisse pequeño con ropa gris, como los kravlenisser. */
function svgNisse(guia, caja){
  var ropa = guia ? '#c62f3d' : '#8b8f9c';
  var ropaOsc = guia ? '#9e1f2c' : '#6c7080';
  var piel = '#f6c9a8';
  return '<svg viewBox="' + (caja || '0 0 60 72') + '" aria-hidden="true" focusable="false">' +
    '<g class="piernas">' +
      '<rect x="23" y="52" width="5" height="13" rx="2.5" fill="' + ropaOsc + '"/>' +
      '<rect x="32" y="52" width="5" height="13" rx="2.5" fill="' + ropaOsc + '"/>' +
      '<ellipse cx="25" cy="66.5" rx="4.6" ry="2.8" fill="#8a5a2b"/>' +
      '<ellipse cx="35" cy="66.5" rx="4.6" ry="2.8" fill="#8a5a2b"/>' +
    '</g>' +
    '<path d="M19 57 C19 47 23.5 43 30 43 C36.5 43 41 47 41 57 Z" fill="' + ropa + '"/>' +
    (guia
      ? '<rect x="19.4" y="51" width="21.2" height="2.6" fill="#3a2a1a"/><rect x="28.3" y="50.5" width="3.4" height="3.6" rx=".6" fill="#f6c94f"/>'
      : '<circle cx="30" cy="48.5" r="1" fill="#5b5f6c"/><circle cx="30" cy="52.5" r="1" fill="#5b5f6c"/>') +
    '<path d="M20.5 47 Q15 51 16 56" stroke="' + ropa + '" stroke-width="4.5" stroke-linecap="round" fill="none"/>' +
    '<circle cx="16" cy="56.5" r="2.6" fill="' + piel + '"/>' +
    '<g class="brazo">' +
      '<path d="M39.5 47 Q45 51 44 56" stroke="' + ropa + '" stroke-width="4.5" stroke-linecap="round" fill="none"/>' +
      '<circle cx="44" cy="56.5" r="2.6" fill="' + piel + '"/>' +
    '</g>' +
    '<circle cx="30" cy="35" r="9.5" fill="' + piel + '"/>' +
    '<circle cx="24.6" cy="38" r="2" fill="#f19c9c" opacity=".75"/>' +
    '<circle cx="35.4" cy="38" r="2" fill="#f19c9c" opacity=".75"/>' +
    '<ellipse cx="26.6" cy="34.4" rx="1.2" ry="1.5" fill="#2a1a12"/>' +
    '<ellipse cx="33.4" cy="34.4" rx="1.2" ry="1.5" fill="#2a1a12"/>' +
    (guia
      ? '<path d="M21.5 37.5 C21 49.5 39 49.5 38.5 37.5 C36 41.5 24 41.5 21.5 37.5Z" fill="#fff"/>' +
        '<path d="M25 39.8 Q27.6 37.9 30 39.5 Q32.4 37.9 35 39.8 Q32.4 41.5 30 40.5 Q27.6 41.5 25 39.8Z" fill="#fff"/>'
      : '<path d="M27.3 40.3 Q30 42.8 32.7 40.3" stroke="#7a3a2a" stroke-width="1.1" fill="none" stroke-linecap="round"/>') +
    '<circle cx="30" cy="37.7" r="2.1" fill="#e88f7c"/>' +
    '<path d="M19.5 30 C19 17 28 7 42 5 C48 4.4 52 8.5 50.5 13 C45 11.5 41 16 41.5 30 Z" fill="#d6303f"/>' +
    '<circle cx="50.5" cy="13" r="3.8" fill="#fff"/>' +
    '<rect x="18" y="27.5" width="24" height="5.5" rx="2.75" fill="#fff"/>' +
  '</svg>';
}
function htmlNisse(guia){ return '<span class="jul-nisse">' + svgNisse(guia) + '</span>'; }
var CARA = '<span class="cara">' + svgNisse(false, '15 2 40 40') + '</span>';

/* ── Campanita (WebAudio, sin archivos) ─────────────────── */
var audio = null;
function campanita(grande){
  try{
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    audio = audio || new AC();
    if(audio.state === 'suspended') audio.resume();
    var t = audio.currentTime + .01;
    var notas = grande ? [1568, 2093, 2637, 3136] : [1760, 2637];
    notas.forEach(function(f, i){
      var t0 = t + i * (grande ? .11 : .09);
      [[1, .05, .9], [2.76, .012, .35]].forEach(function(p){
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = 'sine'; o.frequency.value = f * p[0];
        g.gain.setValueAtTime(.0001, t0);
        g.gain.exponentialRampToValueAtTime(p[1], t0 + .008);
        g.gain.exponentialRampToValueAtTime(.0001, t0 + p[2]);
        o.connect(g); g.connect(audio.destination);
        o.start(t0); o.stop(t0 + p[2] + .05);
      });
    });
  }catch(e){}
}

/* ── Chispas: corazones, estrellas y copos ──────────────── */
var SIMBOLOS = ['♥', '★', '❄︎', '✦'];
var COLORES = ['#ff5d6c', '#ffd166', '#ffffff', '#7fd99a'];
function chispas(x, y, cuantas){
  if(QUIETO || !document.body.animate) return;
  for(var i = 0; i < cuantas; i++){
    var s = document.createElement('span');
    s.className = 'jul-chispa';
    s.textContent = SIMBOLOS[i % 4];
    s.style.color = COLORES[i % 4];
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.fontSize = (11 + Math.random() * 11) + 'px';
    document.body.appendChild(s);
    var ang = Math.random() * Math.PI * 2, dist = 45 + Math.random() * 75;
    var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 35;
    var a = s.animate([
      { transform:'translate(0,0) scale(.3)', opacity:1 },
      { transform:'translate(' + dx + 'px,' + dy + 'px) scale(1)', opacity:1, offset:.55 },
      { transform:'translate(' + dx * 1.1 + 'px,' + (dy + 55) + 'px) scale(.8) rotate(40deg)', opacity:0 }
    ], { duration:950 + Math.random() * 450, easing:'cubic-bezier(.2,.7,.3,1)' });
    a.onfinish = (function(el){ return function(){ el.remove(); }; })(s);
  }
}
function chispasDe(el, cuantas){
  var r = el.getBoundingClientRect();
  chispas(r.left + r.width / 2, r.top + r.height * .4, cuantas);
}
function salta(el){
  el.classList.remove('salta'); void el.offsetWidth; el.classList.add('salta');
}

/* ── Aviso pequeño abajo ────────────────────────────────── */
var avisoEl = null, avisoT = 0;
function aviso(titulo, texto){
  if(!avisoEl){
    avisoEl = document.createElement('div');
    avisoEl.className = 'jul-aviso';
    avisoEl.setAttribute('role', 'status');
    document.body.appendChild(avisoEl);
  }
  avisoEl.innerHTML = htmlNisse(false) + '<div><b>' + titulo + '</b><span>' + texto + '</span></div>';
  requestAnimationFrame(function(){ avisoEl.classList.add('ver'); });
  clearTimeout(avisoT);
  avisoT = setTimeout(function(){ avisoEl.classList.remove('ver'); }, 3200);
}

/* ── Nieve ──────────────────────────────────────────────── */
function nieve(){
  if(QUIETO) return;
  var capa = document.createElement('div');
  capa.className = 'jul-nieve';
  capa.setAttribute('aria-hidden', 'true');
  var n = MOVIL ? 18 : 32;
  for(var i = 0; i < n; i++){
    var c = document.createElement('i');
    var tam = 3 + Math.random() * 5, dur = 10 + Math.random() * 10;
    c.style.cssText = 'left:' + (Math.random() * 100) + '%;width:' + tam + 'px;height:' + tam + 'px;' +
      'animation-duration:' + dur + 's;animation-delay:' + (-Math.random() * dur) + 's;' +
      '--deriva:' + Math.round((Math.random() - .5) * 90) + 'px;opacity:' + (.45 + Math.random() * .5).toFixed(2);
    capa.appendChild(c);
  }
  document.body.appendChild(capa);
}

/* ── Guirnalda: bombillas y julehjerter ─────────────────── */
var CORAZON = '<svg viewBox="0 0 20 22" aria-hidden="true"><path d="M10 21 L2.5 13.5 A5.3 5.3 0 0 1 10 6 A5.3 5.3 0 0 1 17.5 13.5 Z" fill="url(#jul-trenza)" stroke="#a51d2a" stroke-width=".9"/></svg>';
function guirnalda(){
  var defs = document.createElement('div');
  defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  defs.setAttribute('aria-hidden', 'true');
  defs.innerHTML = '<svg width="0" height="0"><defs><pattern id="jul-trenza" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45 10 13)">' +
    '<rect width="5" height="5" fill="#fff"/><rect width="2.5" height="2.5" fill="#d42b3a"/><rect x="2.5" y="2.5" width="2.5" height="2.5" fill="#d42b3a"/>' +
    '</pattern></defs></svg>';
  document.body.appendChild(defs);

  var g = document.createElement('div');
  g.className = 'jul-guirnalda';
  g.setAttribute('aria-hidden', 'true');
  var ancho = Math.max(innerWidth, (screen && screen.width) || 0, (screen && screen.height) || 0, 400);
  var n = Math.ceil(ancho / 34) + 1, html = '';
  for(var i = 0; i < n; i++){
    var x = 17 + i * 34;
    if(i % 4 === 2){
      html += '<span class="jul-corazon" style="left:' + x + 'px;animation-delay:' + (-Math.random() * 3).toFixed(2) + 's">' + CORAZON + '</span>';
    }else{
      html += '<i class="jul-bombilla c' + (i % 4 === 3 ? 3 : (i >> 2) % 3) + '" style="left:' + x + 'px;' +
        'animation-duration:' + (1.8 + Math.random() * 1.4).toFixed(2) + 's;animation-delay:' + (-Math.random() * 3).toFixed(2) + 's"></i>';
    }
  }
  g.innerHTML = html;
  var barra = document.querySelector('.top-bar');
  (barra || document.body).appendChild(g);
}

/* ── Portada: logo, saludo con kalenderlys y nisse guía ─── */
function textoDelDia(){
  if(MES === 11 && DIA < 23){
    var n = 24 - DIA;
    return { lys:true, linea:'Kun <strong>' + n + '</strong> ' + (n === 1 ? 'dag' : 'dage') + ' til juleaften ✨' };
  }
  if(MES === 11 && DIA === 23) return { lys:true, linea:'I dag er det <strong>lillejuleaften</strong> ✨' };
  if(MES === 11 && DIA === 24) return { lys:true, linea:'I aften er det <strong>juleaften</strong>! 🎄' };
  if(MES === 11 && DIA < 31) return { emoji:'☃️', linea:'<strong>God juleferie!</strong> Hyg dig ❤️' };
  if(MES === 11) return { emoji:'🎆', es:'¡Feliz Año Nuevo!', da:'Godt nytår', linea:'I aften er det <strong>nytårsaften</strong> 🎆' };
  if(DIA < 6) return { emoji:'🎆', es:'¡Feliz Año Nuevo!', da:'Godt nytår', linea:'<strong>Godt nytår!</strong> Vi ses snart ✨' };
  return { emoji:'👑', es:'¡Felices Reyes!', da:'Helligtrekonger', linea:'I dag kommer <strong>de tre vise mænd</strong> 👑' };
}
function portada(){
  var logo = document.querySelector('.top-bar-logo .logo-icon');
  if(logo){
    logo.textContent = '🎄';
    logo.addEventListener('click', function(){
      salta(logo); campanita(false); chispasDe(logo, 14);
    });
  }

  var cab = document.querySelector('.home-header .title-wrap');
  if(cab){
    var d = textoDelDia();
    var resto = MES === 11 ? Math.max(0, Math.min(1, (24 - DIA) / 24)) : 0;
    var caja = document.createElement('div');
    caja.className = 'jul-hilsen';
    caja.innerHTML =
      (d.lys
        ? '<div class="jul-lys" aria-hidden="true"><span class="jul-llama"></span><span class="jul-lys-mecha"></span>' +
          '<span class="jul-lys-voks" style="--resto:' + resto.toFixed(3) + '"></span><span class="jul-lys-plato"></span></div>'
        : '<span class="jul-hilsen-emoji" aria-hidden="true">' + d.emoji + '</span>') +
      '<div class="jul-hilsen-txt">' +
        '<span class="es"><span lang="es">' + (d.es || '¡Feliz Navidad!') + '</span> <span class="hs-da">· ' + (d.da || 'Glædelig jul') + '</span></span>' +
        '<span class="dage">' + d.linea + '</span>' +
      '</div>';
    cab.parentNode.insertBefore(caja, cab.nextSibling);
  }

  var semana = document.getElementById('tema-semana');
  if(semana){
    var sitio = document.createElement('div');
    sitio.className = 'jul-guia-caja';
    sitio.innerHTML =
      '<button type="button" class="jul-guia jul-nisse" aria-label="Nissen. Tryk på ham!">' + svgNisse(true) + '</button>' +
      '<div class="jul-bocadillo" role="status" aria-live="polite"></div>';
    semana.appendChild(sitio);
    var boton = sitio.querySelector('.jul-guia'), bocadillo = sitio.querySelector('.jul-bocadillo');
    var FRASES = [
      function(){ return 'Hej! 👋 Mine små nisser er stukket af… Der gemmer sig <b>én på hver side</b>. Kan du finde dem?'; },
      function(){
        var x = encontrados().length;
        return x >= TOTAL ? 'Du fandt dem <b>alle sammen</b>! Tusind tak ❤️' : 'Du har fundet <b>' + x + ' af ' + TOTAL + '</b>. Bliv ved! 🔎';
      },
      function(){ return '<span lang="es">¡Feliz Navidad!</span> 🎄 Glædelig jul!'; },
      function(){ return 'Psst… prøv at trykke på juletræet helt oppe i hjørnet 🎄'; },
      function(){ return 'Jeg glæder mig til risalamande! 🍒'; },
      function(){ return 'Ho ho ho! ☃️'; }
    ];
    var frase = 0, tFrase = 0;
    boton.addEventListener('click', function(){
      salta(boton); campanita(false); chispasDe(boton, 12);
      bocadillo.innerHTML = FRASES[frase % FRASES.length]();
      frase++;
      bocadillo.classList.add('ver');
      clearTimeout(tFrase);
      tFrase = setTimeout(function(){ bocadillo.classList.remove('ver'); }, 4200);
    });
  }
}

/* ── Contador «Find nissen» y su panel ──────────────────── */
var contador = null;
function pintarContador(){
  if(!contador) return;
  var x = encontrados().length;
  contador.innerHTML = CARA + '<span>' + (x >= TOTAL ? '⭐ ' : '') + x + '/' + TOTAL + '</span>';
  contador.classList.toggle('todos', x >= TOTAL);
  contador.setAttribute('aria-label', 'Find nissen: ' + x + ' af ' + TOTAL + ' fundet');
}
function crearContador(){
  if(MINI) return;
  contador = document.createElement('button');
  contador.type = 'button';
  contador.className = 'jul-contador';
  /* En la portada va en la barra, al lado de ☀️ y ⚙️ */
  var grupo = document.querySelector('.top-bar > div:not(.top-bar-logo):not(.jul-guirnalda)');
  if(grupo) grupo.insertBefore(contador, grupo.firstChild);
  else{ contador.classList.add('flota'); document.body.appendChild(contador); }
  pintarContador();
  contador.addEventListener('click', function(){ abrirPanel(false); });
}

var fondo = null;
function cerrarPanel(){
  if(fondo){ fondo.remove(); fondo = null; }
  document.removeEventListener('keydown', alEscape);
}
function alEscape(e){ if(e.key === 'Escape') cerrarPanel(); }
function abrirPanel(fiesta){
  cerrarPanel();
  var lista = encontrados(), x = lista.length;
  fondo = document.createElement('div');
  fondo.className = 'jul-fondo';
  var html = '<div class="jul-panel' + (fiesta ? ' jul-fiesta' : '') + '" role="dialog" aria-modal="true" aria-label="Find nissen">' +
    '<button type="button" class="jul-panel-cierra" aria-label="Luk">✕</button>';
  if(fiesta){
    html += htmlNisse(true) +
      '<h2>Du fandt alle nisserne! 🎉</h2>' +
      '<p>Nu kan de holde jul sammen med dig. Tusind tak — og <span lang="es">¡Feliz Navidad!</span> ❤️</p>' +
      '<button type="button" class="jul-boton">Juhuu! ✨</button>';
  }else{
    html += '<div class="jul-panel-cab">' + htmlNisse(true) +
      '<div><h2>Find nissen!</h2><p>Mine små nisser har gemt sig — der sidder én på hver side. Kan du finde dem alle sammen?</p></div></div>' +
      '<div class="jul-barra"><i style="width:' + Math.round(x / TOTAL * 100) + '%"></i></div>' +
      '<p class="jul-cuenta">' + (x >= TOTAL ? 'Du har fundet dem alle sammen! ⭐' : 'Du har fundet ' + x + ' af ' + TOTAL) + '</p>' +
      '<ul class="jul-lista">' + NISSER.map(function(n){
        var aqui = n.id === PAGINA ? ' aqui' : '';
        if(lista.indexOf(n.id) >= 0) return '<li><span class="hecho' + aqui + '"><span class="ico">✓</span>' + n.navn + '</span></li>';
        return '<li><a class="' + aqui.trim() + '" href="' + n.href + '"><span class="ico">🔎</span>' + n.navn + '</a></li>';
      }).join('') + '</ul>';
  }
  html += '</div>';
  fondo.innerHTML = html;
  document.body.appendChild(fondo);
  fondo.addEventListener('click', function(e){
    if(e.target === fondo || e.target.closest('.jul-panel-cierra') || e.target.closest('.jul-boton')) cerrarPanel();
  });
  document.addEventListener('keydown', alEscape);
  var cierra = fondo.querySelector('.jul-boton') || fondo.querySelector('.jul-panel-cierra');
  if(cierra) cierra.focus({ preventScroll:true });
}
function fiesta(){
  campanita(true);
  abrirPanel(true);
  var veces = 0;
  (function ronda(){
    chispas(innerWidth * (.15 + Math.random() * .7), innerHeight * (.2 + Math.random() * .4), 16);
    if(++veces < 5) setTimeout(ronda, 260);
  })();
}

/* ── El nisse escondido de esta página ──────────────────── */
function esconderNisse(){
  if(!NISSER.some(function(n){ return n.id === PAGINA; })) return;
  var boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'jul-escondido jul-nisse';
  boton.innerHTML = svgNisse(false);
  boton.style.left = (14 + Math.random() * 68).toFixed(1) + '%';

  function marcar(){
    var ya = encontrados().indexOf(PAGINA) >= 0;
    boton.classList.toggle('ya', ya);
    boton.setAttribute('aria-label', ya ? 'Nissen, som du allerede har fundet' : 'En lille nisse! Tryk for at finde den');
  }
  function colocar(){
    var sitios = [].slice.call(document.querySelectorAll(ESCONDITES)).filter(function(el){
      if(el.closest('a,button,[role="button"],.view:not(.active),[hidden]')) return false;
      var r = el.getBoundingClientRect();
      return r.width > 140 && r.height > 18;
    });
    if(!sitios.length) return false;
    var sitio = sitios[Math.floor(Math.random() * sitios.length)];
    sitio.classList.add('jul-escondite');
    sitio.appendChild(boton);
    return true;
  }
  marcar();
  if(!colocar()) return;

  boton.addEventListener('click', function(e){
    e.preventDefault(); e.stopPropagation();
    salta(boton);
    chispasDe(boton, 14);
    if(encontrados().indexOf(PAGINA) >= 0){
      campanita(false);
      aviso('Hej igen! 😊', 'Mig har du allerede fundet.');
      return;
    }
    var x = apuntar(PAGINA);
    marcar(); pintarContador();
    if(x >= TOTAL){ setTimeout(fiesta, 650); campanita(false); }
    else{ campanita(true); aviso('Du fandt en nisse! 🎉', x + ' af ' + TOTAL + ' — find resten på de andre sider'); }
  });

  /* Si la página vuelve a pintar ese trozo (el bingo lo hace al
     elegir un papel), el nisse se busca otro sitio. */
  if(window.MutationObserver){
    var pendiente = false;
    new MutationObserver(function(){
      if(pendiente || boton.isConnected) return;
      pendiente = true;
      requestAnimationFrame(function(){ pendiente = false; if(!boton.isConnected) colocar(); });
    }).observe(document.body, { childList:true, subtree:true });
  }
}

/* ── Arranque ───────────────────────────────────────────── */
function listo(fn){
  if(document.readyState !== 'loading') fn();
  else document.addEventListener('DOMContentLoaded', fn);
}
listo(function(){
  nieve();
  if(!MINI){
    guirnalda();
    if(PAGINA === 'portada') portada();
    crearContador();
  }
  /* Un poco después, para que las páginas que se pintan con JS
     (temas, bingo) ya tengan sus bloques */
  setTimeout(esconderNisse, 350);
});

})();
