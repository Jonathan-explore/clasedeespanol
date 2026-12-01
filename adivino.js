/* ── «Mobilen gætter» (quien-es.html): el alumno piensa en CUALQUIER famoso
   o dibujo animado y el juego lo adivina preguntando en español A1.
   · Famosos reales: assets/famosos.json (Wikidata, CC0), generado con
     tools/build-famosos.py. Va dentro de la web: nada de APIs ni pagos.
   · Dibujos animados: lista a mano aquí abajo. Sin fotos (tienen derechos
     de autor): solo emoji.
   Cómo piensa: cada candidato tiene un peso (lo famoso que es). Con cada
   respuesta, los que no encajan pierden peso — no desaparecen del todo, así
   que un error del alumno no rompe la partida. Siempre pregunta lo que
   parte el peso más cerca de la mitad. ── */
(function(){
const $ = id => document.getElementById(id);
const NOW = new Date().getFullYear();

/* Dibujos: [nombre en español, emoji, rasgos, nombre danés] */
const DIB = [
 ["Mickey Mouse","🐭","chico disney animal raton negro"],["Minnie Mouse","🐭","chica disney animal raton rosa"],
 ["Pato Donald","🦆","chico disney animal pato blanco","Anders And"],["Daisy","🦆","chica disney animal pato blanco","Andersine"],
 ["Goofy","🐶","chico disney animal perro","Fedtmule"],["Pluto","🐶","chico disney animal perro naranja"],
 ["Rico McPato","🦆","chico disney animal pato rico","Joakim von And"],
 ["Bob Esponja","🧽","chico amarillo mar tele","SvampeBob"],["Patricio Estrella","⭐","chico rosa mar tele","Patrick"],
 ["Homer Simpson","🍩","chico amarillo tele adulto"],["Bart Simpson","🛹","chico amarillo tele nino"],["Lisa Simpson","🎷","chica amarillo tele nino"],
 ["Peter Griffin","🍺","chico tele adulto"],
 ["Pikachu","⚡","chico amarillo animal japon juego"],["Mario","🍄","chico rojo juego bigote"],["Luigi","🍄","chico verde juego bigote"],
 ["Sonic","🦔","chico azul animal juego"],["Kirby","🌸","chico rosa juego"],["Steve (Minecraft)","⛏️","chico juego azul"],
 ["Peppa Pig","🐷","chica rosa animal cerdo tele nino","Gurli Gris"],["George Pig","🐷","chico rosa animal cerdo tele nino","Gustav Gris"],
 ["Bluey","🐶","chica azul animal perro tele nino"],["Pocoyó","👶","chico azul tele nino espana"],
 ["Elsa","❄️","chica disney princesa poderes azul rubio"],["Anna","👑","chica disney princesa"],["Olaf","⛄","chico disney blanco"],
 ["Simba","🦁","chico disney animal leon"],["Nemo","🐠","chico disney animal pez naranja mar"],["Dory","🐟","chica disney animal pez azul mar"],
 ["Ariel","🧜‍♀️","chica disney princesa mar rojo","Den lille havfrue (Ariel)"],["Rapunzel","👸","chica disney princesa rubio"],["Cenicienta","👠","chica disney princesa rubio","Askepot"],
 ["Blancanieves","🍎","chica disney princesa","Snehvide"],["Moana","🌊","chica disney princesa mar","Vaiana"],["Mulan","🗡️","chica disney princesa"],
 ["Stitch","👽","chico disney azul"],["Winnie the Pooh","🍯","chico disney animal oso amarillo","Peter Plys"],
 ["Buzz Lightyear","🚀","chico disney juguete"],["Woody","🤠","chico disney juguete"],["Rayo McQueen","🚗","chico disney coche rojo","Lynet McQueen"],
 ["Shrek","👹","chico verde"],["Burro (Shrek)","🫏","chico animal gris","Æsel"],["Po (Kung Fu Panda)","🐼","chico animal oso blanco"],
 ["Gru","🦹","chico adulto"],["Minion","💛","chico amarillo"],
 ["Spider-Man","🕷️","chico superheroe poderes rojo comic"],["Batman","🦇","chico superheroe negro comic"],["Superman","🦸","chico superheroe poderes azul comic"],
 ["Hulk","💪","chico superheroe poderes verde comic"],["Iron Man","🤖","chico superheroe rojo comic"],["Wonder Woman","⭐","chica superheroe poderes comic"],
 ["Bugs Bunny","🐰","chico animal conejo gris tele"],["Garfield","🐱","chico animal gato naranja comic"],
 ["Tom (Tom y Jerry)","🐱","chico animal gato gris tele"],["Jerry (Tom y Jerry)","🐭","chico animal raton tele"],
 ["Scooby-Doo","🐶","chico animal perro tele"],["Snoopy","🐶","chico animal perro blanco comic"],
 ["Doraemon","🐱","chico animal gato azul japon tele"],["Goku","🥋","chico japon poderes tele"],["Naruto","🍥","chico japon naranja poderes tele"],
 ["Rasmus Klump","🐻","chico animal oso dinamarca comic"],["Bamse","🧸","chico animal oso dinamarca tele"],
 ["Cykelmyggen Egon","🦟","chico animal dinamarca"],["Mumin","🤍","chico blanco tele","Mumitrolden"],
 ["Astérix","⚔️","chico comic bigote rubio"],["Tintín","🔎","chico comic"],["Pinocho","🤥","chico disney juguete nino","Pinocchio"],
 ["Pippi Calzaslargas","🧦","chica rojo nino","Pippi Langstrømpe"],
 ["Rick (Rick y Morty)","🧪","chico tele adulto"],["Totoro","🌳","chico animal japon gris"]
];
const ANIMAL = {raton:["un ratón","en mus"],perro:["un perro","en hund"],gato:["un gato","en kat"],pato:["un pato","en and"],oso:["un oso","en bjørn"],
  pez:["un pez","en fisk"],cerdo:["un cerdo","en gris"],conejo:["un conejo","en kanin"],leon:["un león","en løve"]};
const COLOR = {amarillo:["amarillo","amarilla","gul"],azul:["azul","azul","blå"],verde:["verde","verde","grøn"],rojo:["rojo","roja","rød"],
  rosa:["rosa","rosa","lyserød"],blanco:["blanco","blanca","hvid"],negro:["negro","negra","sort"],naranja:["naranja","naranja","orange"],gris:["gris","gris","grå"]};
const OFI = {futbolista:["futbolista","futbolista","fodboldspiller"],tenista:["tenista","tenista","tennisspiller"],baloncesto:["jugador de baloncesto","jugadora de baloncesto","basketballspiller"],
  piloto:["piloto","piloto","racerkører"],ciclista:["ciclista","ciclista","cykelrytter"],balonmano:["jugador de balonmano","jugadora de balonmano","håndboldspiller"],
  boxeador:["boxeador","boxeadora","bokser"],deportista:["deportista","deportista","sportsudøver"],cantante:["cantante","cantante","sanger"],rapero:["rapero","rapera","rapper"],
  musico:["músico","música","musiker"],actor:["actor","actriz","skuespiller"],politico:["político","política","politiker"],presidente:["presidente","presidenta","præsident / statsleder"],
  rey:["rey","reina","konge / dronning"],youtuber:["youtuber","youtuber","youtuber"],cientifico:["científico","científica","videnskabsperson"],escritor:["escritor","escritora","forfatter"],
  pintor:["pintor","pintora","maler"],empresario:["empresario","empresaria","forretningsperson"],modelo:["modelo","modelo","model"],comico:["humorista","humorista","komiker"],
  director:["director de cine","directora de cine","filminstruktør"],inventor:["inventor","inventora","opfinder"],astronauta:["astronauta","astronauta","astronaut"]};
const PREMIO = {oscar:["un Óscar","en Oscar"],grammy:["un Grammy","en Grammy"],nobel:["un Premio Nobel","en Nobelpris"],balondeoro:["un Balón de Oro","en Ballon d’Or"]};
const CONT = {eu:["Europa","Europa"],am:["América","Amerika"],as:["Asia","Asien"],af:["África","Afrika"],oc:["Oceanía","Oceanien"]};
const SPORTS = ['futbolista','tenista','baloncesto','piloto','ciclista','balonmano','boxeador'];

let Q = {}, ALL = [], ready = null;
/* Pregunta: v = verbo, m/f = resto en masculino/femenino, da = danés, pre = sujeto */
const add = (k, v, m, f, da, pre='') => Q[k] = {v, m, f: f ?? m, da, pre};
const letra = n => (n.normalize('NFD').replace(/[̀-ͯ]/g,'').match(/[A-Za-z]/)||['?'])[0].toUpperCase();

function build(data){
  Q = {};
  add('chico','es','un chico / un hombre','un chico / un hombre','Er det en dreng / mand?');
  add('chica','es','una chica / una mujer','una chica / una mujer','Er det en pige / kvinde?');
  add('dibujo','es','un dibujo animado',null,'Er det en tegnefilmsfigur?');
  add('vivo','está','vivo','viva','Er personen i live?');
  add('joven','es','joven (menos de 30 años)',null,'Er personen ung (under 30 år)?');
  add('mayor','es','mayor (más de 60 años)',null,'Er personen ældre (over 60 år)?');
  add('historia','es','una persona de la historia (antes de 1900)',null,'Er det en historisk person (før år 1900)?');
  [1950,1970,1980,1990,2000].forEach(y=>add('n'+y,'nació','antes de '+y,null,'Er personen født før '+y+'?'));
  Object.entries(CONT).forEach(([k,[es,da]])=>add('k:'+k,'es','de '+es,null,'Er personen fra '+da+'?'));
  Object.entries(data.paises).forEach(([k,[es,da]])=>add('c:'+k,'es','de '+es,null,'Er personen fra '+(da||es)+'?'));
  Object.entries(OFI).forEach(([k,[m,f,da]])=>add('o:'+k,'es',m,f,'Er personen '+da+'?'));
  Object.entries(PREMIO).forEach(([k,[es,da]])=>add('a:'+k,'tiene',es,null,'Har personen vundet '+da+'?'));
  Object.entries(data.equipos).forEach(([k,es])=>add('t:'+k,'ha jugado','en el '+es,null,'Har personen spillet for '+es+'?'));
  'ABCDEFGHIJKLMNOPRSTVWZ'.split('').forEach(l=>add('l:'+l,'empieza','por la letra '+l,null,'Starter navnet med '+l+'?','Su nombre '));
  Object.entries(ANIMAL).forEach(([k,[es,da]])=>add(k,'es',es,null,'Er det '+da+'?'));
  Object.entries(COLOR).forEach(([k,[m,f,da]])=>add(k,'es',m,f,'Er den '+da+'?'));
  add('animal','es','un animal',null,'Er det et dyr?');
  add('disney','es','de Disney',null,'Er den fra Disney?');
  add('juego','es','de un videojuego',null,'Er den fra et computerspil?');
  add('tele','es','de una serie de la tele',null,'Er den fra en tv-serie?');
  add('comic','es','de un cómic',null,'Er den fra en tegneserie?');
  add('princesa','es','una princesa',null,'Er det en prinsesse?');
  add('superheroe','es','un superhéroe','una superheroína','Er det en superhelt?');
  add('poderes','tiene','superpoderes',null,'Har den superkræfter?');
  add('mar','vive','en el mar',null,'Bor den i havet?');
  add('juguete','es','un juguete',null,'Er det et stykke legetøj?');
  add('coche','es','un coche',null,'Er det en bil?');
  add('nino','es','un niño','una niña','Er det et barn?');
  add('adulto','es','un adulto','una adulta','Er det en voksen?');
  add('bigote','tiene','bigote',null,'Har den overskæg?');
  add('rico','es','rico','rica','Er den rig?');
  add('rubio','es','rubio','rubia','Er den lyshåret?');
  add('japon','es','de Japón',null,'Er den fra Japan?');
  add('dinamarca','es','de Dinamarca',null,'Er den fra Danmark?');

  ALL = data.p.map(p=>{
    const f = new Set([p.g==='f'?'chica':'chico']);
    const age = NOW - p.y, alive = !p.dead && age < 105;
    if(alive) f.add('vivo');
    if(alive && age<=30) f.add('joven');
    if(alive && age>=60) f.add('mayor');
    if(p.y<1900) f.add('historia');
    [1950,1970,1980,1990,2000].forEach(y=>{ if(p.y<y) f.add('n'+y); });
    (p.k||[]).forEach(k=>f.add('k:'+k)); (p.c||[]).forEach(k=>f.add('c:'+k));
    (p.o||[]).forEach(k=>OFI[k]&&f.add('o:'+k)); (p.a||[]).forEach(k=>f.add('a:'+k)); (p.t||[]).forEach(k=>f.add('t:'+k));
    if(SPORTS.some(k=>f.has('o:'+k))) f.add('o:deportista');
    if(f.has('o:rapero')) f.add('o:cantante');
    f.add('l:'+letra(p.n));
    const dk = (p.c||[]).includes('Q35');
    /* Peso: lo conocido que es. Los daneses cuentan más: los alumnos son daneses */
    return {n:p.n, nd:p.nd, img:p.img, f, w: Math.pow(p.s,1.6) * (dk?6:1) * (p.y<1900?.35:1)};
  });
  const top = Math.max(...ALL.map(x=>x.w));
  DIB.forEach(([n,e,t,nd])=>{
    const f = new Set(['dibujo',...t.split(' ')]);
    if(f.has('dinamarca')) f.add('c:Q35'); if(f.has('espana')) f.add('c:Q29'); if(f.has('japon')) f.add('c:Q17');
    f.add('l:'+letra(n));
    ALL.push({n, nd, emoji:e, f, w: top*0.15, dib:true});
  });
}
const ONLY_REAL = k => /^(vivo|joven|mayor|historia|n\d|k:|o:|a:|t:)/.test(k);
const ONLY_DIB = k => k in ANIMAL || k in COLOR || /^(animal|disney|juego|tele|comic|princesa|superheroe|poderes|mar|juguete|coche|nino|adulto|bigote|rico|rubio|japon|dinamarca)$/.test(k);

function load(){
  if(!ready) ready = fetch('assets/famosos.json').then(r=>{ if(!r.ok) throw 0; return r.json(); }).then(build)
    .catch(e=>{ ready=null; throw e; });
  return ready;
}

/* ── Partida ── */
let G;
const EPS = 0.12;       // peso que conserva quien NO encaja con una respuesta (perdona errores)
const MAXQ = 30;
function gender(){
  if(G.ans.get('chico')===true || G.ans.get('chica')===false) return 'm';
  if(G.ans.get('chica')===true || G.ans.get('chico')===false) return 'f';
  return null;
}
function probs(){
  let tot = 0;
  const L = ALL.filter(x=>!G.no.has(x)).map(x=>{
    let p = x.w;
    for(const [k,y] of G.ans){ if(y===null) continue; if(x.f.has(k)!==y) p *= EPS; }
    tot += p; return [x,p];
  });
  L.forEach(e=>e[1]/=tot); L.sort((a,b)=>b[1]-a[1]);
  return L;
}
function pickQ(L){
  const isDib = G.ans.get('dibujo'), cand = L.slice(0,400);
  let best=null, bs=-1;
  for(const k in Q){
    if(G.ans.has(k)) continue;
    if(isDib===true && ONLY_REAL(k)) continue;
    if(isDib!==true && ONLY_DIB(k)) continue;
    if(k==='chica' && G.ans.has('chico')) continue;
    if(k==='chico' && G.ans.has('chica')) continue;
    if(k.startsWith('l:') && G.n < 8) continue;          // la letra, solo al final
    let py=0; for(const [x,p] of cand) if(x.f.has(k)) py+=p;
    let s = Math.min(py, 1-py);
    if(k.startsWith('l:')) s *= .8;
    if(k==='chico'||k==='dibujo') s *= 1.4;               // primero lo básico
    if(s>bs){ bs=s; best=k; }
  }
  return bs > 0.01 ? best : null;
}
const txt = (k,g) => { const q=Q[k]; const x = g==='f' ? q.f : g==='m' ? q.m : (q.m===q.f ? q.m : q.m+' / '+q.f); return [q.pre, q.v, x]; };
const cap = s => s.charAt(0).toUpperCase()+s.slice(1);
const qEs = (k,g) => { const [pre,v,x]=txt(k,g); return '¿'+(pre ? pre+v : cap(v))+' '+x+'?'; };
const aEs = (k,g,y) => { const [,v,x]=txt(k,g); return (y?'Sí, ':'No, no ')+v+' '+x+'.'; };
let lastQ='';
function speak(t){ lastQ=t; try{ if(!('speechSynthesis' in window)) return;
  const u=new SpeechSynthesisUtterance(t.replace(/ \/ /g,' o ').replace(/\(.*?\)/g,'')); u.lang='es-ES'; u.rate=.85;
  speechSynthesis.cancel(); speechSynthesis.speak(u);}catch(e){} }
const hear = () => 'speechSynthesis' in window ? `<div><button onclick="AKN.hear()" style="margin-top:.5rem">🔊 Hør igen</button></div>` : '';
const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const foto = x => x.img
  ? `<img class="foto winfoto" src="https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(x.img)}?width=330" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{textContent:'👤',style:'font-size:5rem'}))">`
  : `<div style="font-size:5rem;line-height:1.2">${x.emoji||'👤'}</div>`;

function start(){
  $('ak-body').innerHTML = `<div style="font-size:3rem">🔮</div><h2>Tænk på en kendt person</h2>
    <p>… eller en tegnefilmsfigur! 🐭⚽🎤🎬 Fra Danmark eller hele verden.</p>
    <p class="note">Mobilen spørger på spansk. Læs spørgsmålet højt, og svar højt med hele sætningen: <span class="es">Sí, es…</span> / <span class="es">No, no es…</span></p>
    <p class="note">Ikke sikker? Tryk <b>No lo sé</b>. Mobilen kan godt tåle et forkert svar.</p>
    <div class="askbar"><button class="btn-main" id="ak-go">⏳ Indlæser…</button></div>`;
  load().then(()=>{ const g=$('ak-go'); g.textContent='✅ Jeg er klar! · ¡Estoy listo!'; g.onclick=()=>{ G={ans:new Map(), no:new Set(), n:0, guesses:0, last:[]}; step(); }; })
        .catch(()=>{ $('ak-go').textContent='❌ Kunne ikke indlæse listen — prøv igen'; $('ak-go').onclick=start; });
}
function step(){
  const L = probs();
  if(G.guesses>=4 || !L.length) return lose();
  const [top,tp] = L[0];
  const k = (tp>0.7 && G.n>=4) || G.n>=MAXQ ? null : pickQ(L);
  if(!k) return guess(top);
  const g = gender();
  speak(qEs(k,g));
  $('ak-body').innerHTML = `<div style="font-size:2.6rem">🔮</div>
    <p class="note" style="margin:0">Spørgsmål ${G.n+1}</p>
    <div class="bigq"><span class="es">${esc(qEs(k,g))}</span></div><div class="bigda">${esc(Q[k].da)}</div>${hear()}
    <p style="margin:.9rem 0 0;font-weight:700">Svar højt på spansk 🗣️ og tryk</p>
    <div class="svar" style="grid-template-columns:1fr">
      <button class="ja" onclick="AKN.ans('${k}',true)">✅ ${esc(aEs(k,g,true))}<small>Ja</small></button>
      <button class="nej" onclick="AKN.ans('${k}',false)">❌ ${esc(aEs(k,g,false))}<small>Nej</small></button>
      <button onclick="AKN.ans('${k}',null)">🤷 No lo sé.<small>Ved ikke</small></button></div>
    ${!g && Q[k].m!==Q[k].f ? `<p class="note"><b>${esc(Q[k].m)}</b> om en dreng · <b>${esc(Q[k].f)}</b> om en pige</p>`:''}
    ${G.last.length?`<p><button onclick="AKN.undo()">↩ Fortryd sidste svar</button></p>`:''}`;
}
function guess(x){
  G.cur = x;
  speak('¿Es '+x.n+'?');
  $('ak-body').innerHTML = `<p class="note" style="margin:0">Spørgsmål ${G.n+1} · Jeg tror, det er…</p>${foto(x)}
    <div class="bigq"><i>¿Es</i> <span class="es">${esc(x.n)}</span><i>?</i></div><div class="bigda">Er det ${esc(x.nd||x.n)}?</div>${hear()}
    <div class="svar" style="grid-template-columns:1fr">
      <button class="ja" onclick="AKN.win()">🎉 ¡Sí, es ${esc(x.n)}!<small>Ja</small></button>
      <button class="nej" onclick="AKN.wrong()">❌ No, no es ${esc(x.n)}.<small>Nej</small></button></div>`;
}
function lose(){
  $('ak-body').innerHTML = `<div style="font-size:3rem">🤯</div><h2>¡Me ganas!</h2><p class="es">No sé quién es.</p>
    <p class="note">Du vandt! Jeg kunne ikke gætte det.</p><button class="btn-main" onclick="AKN.start()">↺ Spil igen</button>`;
}
window.AKN = {
  start,
  hear(){ speak(lastQ); },
  ans(k,y){ G.ans.set(k,y); G.last.push(k); G.n++; step(); },
  undo(){ const k=G.last.pop(); G.ans.delete(k); G.n--; step(); },
  wrong(){ G.no.add(G.cur); G.guesses++; G.n++; G.last=[]; step(); },
  win(){ G.n++; try{ typeof confetti==='function' && confetti(); }catch(e){}
    $('ak-body').innerHTML = `${foto(G.cur)}<h2>😎 ¡Lo sabía!</h2><p class="es">Es ${esc(G.cur.n)}. Lo he adivinado con ${G.n} preguntas.</p>
      <p class="note">Det er ${esc(G.cur.nd||G.cur.n)}. Jeg gættede det med ${G.n} spørgsmål.</p>
      <button class="btn-main" onclick="AKN.start()">↺ Spil igen</button>
      <p class="note" style="font-size:.75rem">Data: Wikidata · Foto: Wikimedia Commons</p>`; },
  /* para pruebas */
  _build: build, _all: () => ALL, _Q: () => Q, _G: () => G, _set: g => G = g, _probs: () => probs(), _pick: L => pickQ(L)
};
})();
