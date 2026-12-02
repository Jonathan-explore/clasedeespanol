// ═══════════════════════════════════════════════════════════════
//  LinguaStrike — game.js
//  Bullet Heaven · Lær Spansk · Dansk brugerflade
//
//  Notas (es) para quien toque esto:
//  - Todo vive dentro de una IIFE: si game.js se carga dos veces no revienta
//    ni pisa variables globales de otras páginas.
//  - El campo tiene un tamaño LÓGICO (W×H) cuyo lado corto está entre 540 y
//    760 unidades. En el móvil se escala hacia abajo (se ve el campo entero,
//    no un trozo) y en pantallas grandes no es un campo gigante y vacío.
//    VIEW.S = devicePixelRatio × escala; todo se pinta en unidades lógicas.
//  - UN solo modal a la vez (this.modal: 'level' | 'pause'). Mientras hay
//    modal el juego no avanza. Élites y cofres ya no paran el juego: enseñan
//    un aviso (banner) y sigues jugando.
//  - Nada se queda "medio muerto": cada frame se purgan todos los arrays.
//    (El bug de las mejoras infinitas venía de un `return` que se saltaba la
//    purga: las bolas de XP y los cofres ya recogidos se volvían a cobrar.)
//  - Enemigos, bolas de XP, proyectiles y cristales se pintan desde sprites
//    pre-renderizados con el glow "horneado": shadowBlur por objeto era lo
//    que hundía los FPS en los móviles.
// ═══════════════════════════════════════════════════════════════
(function(){
'use strict';
if(window.LinguaStrike)return;

// ─── CONFIG ──────────────────────────────────────────────────
const CFG={
  view:{minShort:540,maxShort:760,maxAspect:2},
  session:{seconds:300},
  player:{radius:15,speed:235,accel:16,maxHp:100,fireRateMs:460,
          projectileSpeed:620,projectileRadius:5,projectileDamage:40,invincibilityMs:800},
  // Ritmo de aparición (enemigos/segundo) = base + lin·n + quad·n², con n = ola−1
  // (continuo: la dificultad sube suave, sin saltos bruscos entre olas)
  enemy:{baseSpeed:60,speedPerWave:6,hpBase:30,hpPerWave:6,hpPerWave2:1.3,damageOnContact:10,xpValue:10,
         spawnBase:0.9,spawnLin:0.14,spawnQuad:0.05,maxAlive:170,safeSpawnDist:230},
  wave:{durationMs:20000},
  elite:{firstAtMs:45000,minWave:2,maxAlive:3},
  xp:{magnetRadius:120,maxOrbs:140,minLevelGapSec:5},
  orbital:{baseDamage:25,damageIntervalMs:450,baseRadius:64,baseSpeed:2.4,crystalRadius:9},
  explosion:{baseDamage:60,baseCooldownMs:5000,baseRadius:120,expandSpeed:380},
  capture:{radius:70,captureTimeSec:4,spawnIntervalSec:35,marginPct:0.1},
  fx:{maxParticles:260,maxDmgNums:55},
  colors:{bg:'#05080f',grid:'rgba(0,212,255,0.045)',
          player:'#00d4ff',playerGlow:'rgba(0,212,255,0.35)',
          crystal:'#bf5fff',crystalGlow:'rgba(191,95,255,0.6)'},
};

// XP para pasar de nivel L a L+1. Curva suave (antes era exponencial ×1.65 y
// a partir del nivel 7 subir era casi imposible).
// L1→2: 45 · L5→6: 337 · L10→11: 997 · L15→16: 1777
function xpForLevel(L){const n=L-1;return Math.round(45+45*n+7*n*n);}
// Vida base de un enemigo en la ola w (crece algo más rápido al final)
function enemyHp(w){const n=w-1;return CFG.enemy.hpBase+CFG.enemy.hpPerWave*n+CFG.enemy.hpPerWave2*n*n;}

// Tipos de enemigo normales
const ENEMY_TYPES={
  grunt :{r:13,hpMult:1,   speedMult:1,   xpMult:1,dmgMult:1,  shape:'square',
          color:'#ff2244',glow:'rgba(255,34,68,0.6)',  stroke:'rgba(255,140,160,0.6)'},
  runner:{r:10,hpMult:0.55,speedMult:1.4, xpMult:1,dmgMult:0.8,shape:'tri',
          color:'#ff8a3d',glow:'rgba(255,138,61,0.65)',stroke:'rgba(255,220,180,0.65)'},
  tank  :{r:19,hpMult:3,   speedMult:0.65,xpMult:3,dmgMult:1.6,shape:'hex',
          color:'#c8124a',glow:'rgba(240,30,100,0.6)', stroke:'rgba(255,110,160,0.7)'},
};

// Élites (3 niveles)
const ELITE_TIERS=[null,
  {label:'VAGT',   r:22,hpMult:9, dmgMult:2,  speedMult:0.55,buffCount:1,xpOrbs:4,laserCd:11000,laserDmg:10,
   color:'#ff6400',aura:'rgba(255,100,0,', glowColor:'rgba(255,90,0,0.6)'},
  {label:'KAPTAJN',r:28,hpMult:16,dmgMult:2.5,speedMult:0.48,buffCount:2,xpOrbs:6,laserCd:8000, laserDmg:15,
   color:'#aa44ff',aura:'rgba(160,60,255,',glowColor:'rgba(150,50,255,0.65)'},
  {label:'HERRE',  r:35,hpMult:26,dmgMult:3,  speedMult:0.40,buffCount:3,xpOrbs:9,laserCd:6000, laserDmg:22,
   color:'#ffd700',aura:'rgba(255,215,0,', glowColor:'rgba(255,200,0,0.7)'},
];

// ─── QUESTION BANK ────────────────────────────────────────────
const QUESTIONS=[
  {type:'translate-to-es',category:'Gloser',
   q:'Hvad hedder <span class="qword">æble</span> på spansk?',
   hint:'En rød eller grøn frugt',
   answers:['Naranja','Manzana','Plátano','Pera'],correct:1},
  {type:'translate-to-da',category:'Gloser',
   q:'Hvad betyder det spanske ord <span class="qword">mariposa</span>?',
   hint:'Et insekt med farverige vinger',
   answers:['Libelle','Bi','Sommerfugl','Møl'],correct:2},
  {type:'translate-to-es',category:'Gloser',
   q:'Hvad hedder <span class="qword">vand</span> på spansk?',
   hint:'Det vigtigste stof for livet',
   answers:['Vino','Jugo','Leche','Agua'],correct:3},
  {type:'meaning',category:'Gloser',
   q:'Hvad betyder <span class="qword">amanecer</span>?',
   hint:'Tidspunktet når solen kommer frem',
   answers:['Midnat','Solnedgang','Solopgang / Daggry','Eftermiddag'],correct:2},
  {type:'translate-to-es',category:'Gloser',
   q:'Hvad hedder <span class="qword">bibliotek</span> på spansk?',
   hint:'Pas på — det ligner engelsk, men er det ikke!',
   answers:['Librería','Biblioteca','Librero','Libro'],correct:1},
  {type:'meaning',category:'Gloser',
   q:'Hvad betyder <span class="qword">valiente</span>?',
   hint:'Tænk på en helt i et eventyr',
   answers:['Doven','Klog','Modig','Hurtig'],correct:2},
  {type:'translate-to-es',category:'Gloser',
   q:'Hvad hedder <span class="qword">måne</span> på spansk?',
   hint:'Himmellegemet der lyser om natten',
   answers:['Sol','Estrella','Nube','Luna'],correct:3},
  {type:'meaning',category:'Gloser',
   q:'Hvad betyder <span class="qword">extrañar</span>?',
   hint:'Følelsen du har, når nogen er langt væk',
   answers:['At hade','At savne','At glemme','At finde'],correct:1},
  {type:'translate-to-es',category:'Gloser',
   q:'Hvad hedder <span class="qword">hund</span> på spansk?',
   answers:['Gato','Pájaro','Perro','Caballo'],correct:2},
  {type:'translate-to-es',category:'Gloser',
   q:'Hvad hedder <span class="qword">hus</span> på spansk?',
   answers:['Jardín','Casa','Calle','Ciudad'],correct:1},
  {type:'translate-to-da',category:'Gloser',
   q:'Hvad betyder <span class="qword">hermoso</span>?',
   answers:['Stærk','Smuk','Hurtig','Gammel'],correct:1},
  {type:'translate-to-da',category:'Gloser',
   q:'Hvad betyder <span class="qword">nunca</span>?',
   hint:'Det modsatte af "altid"',
   answers:['Altid','Nogle gange','Aldrig','Snart'],correct:2},
  {type:'fill-blank',category:'Sætninger',
   q:'Udfyld blanket: <span class="qword">¿Cómo te ___?</span> (Hvad hedder du?)',
   hint:'Det spanske ord for "hedder" (2. person)',
   answers:['llamas','eres','tienes','haces'],correct:0},
  {type:'fill-blank',category:'Sætninger',
   q:'Udfyld blanket: <span class="qword">Yo ___ estudiante.</span> (Jeg er elev.)',
   hint:'"Jeg er" på spansk = Yo ___',
   answers:['tengo','estoy','soy','hago'],correct:2},
  {type:'fill-blank',category:'Sætninger',
   q:'Udfyld blanket: <span class="qword">Buenos ___, ¿cómo estás?</span>',
   hint:'"God morgen" på spansk',
   answers:['tardes','noches','días','años'],correct:2},
  {type:'meaning',category:'Sætninger',
   q:'Hvad betyder <span class="qword">¿Dónde está el baño?</span>',
   hint:'En meget nyttig sætning på rejse!',
   answers:['Hvornår spiser vi?','Hvor er toilettet?','Hvad koster det?','Kan du hjælpe mig?'],correct:1},
  {type:'meaning',category:'Sætninger',
   q:'Hvad betyder <span class="qword">¡Mucho gusto!</span>?',
   answers:['Hej da!','Det var lækkert!','Meget fornøjet!','Held og lykke!'],correct:2},
  {type:'translate-to-es',category:'Tal & Farver',
   q:'Hvad hedder farven <span class="qword">rød</span> på spansk?',
   answers:['Azul','Verde','Rojo','Amarillo'],correct:2},
  {type:'translate-to-es',category:'Tal & Farver',
   q:'Hvad hedder tallet <span class="qword">syv</span> på spansk?',
   answers:['Cinco','Seis','Ocho','Siete'],correct:3},
  {type:'translate-to-da',category:'Tal & Farver',
   q:'Hvad betyder <span class="qword">veinte</span>?',
   answers:['To','Tolv','Tyve','Tohundrede'],correct:2},
  {type:'translate-to-es',category:'Tal & Farver',
   q:'Hvad hedder farven <span class="qword">gul</span> på spansk?',
   answers:['Verde','Azul','Rojo','Amarillo'],correct:3},
  {type:'meaning',category:'Tal & Farver',
   q:'Hvad betyder <span class="qword">cien</span>?',
   answers:['Ti','Hundrede','Tusind','Halvtreds'],correct:1},

  // ── Årets temaer (Tema 1–7) ──────────────────────────────
  {type:'meaning',category:'Hilsner',
   q:'Hvad betyder <span class="qword">¡Hola! ¿Qué tal?</span>',
   answers:['Hej! Hvordan går det?','Farvel! Vi ses!','Godnat!','Hvad hedder du?'],correct:0},
  {type:'fill-blank',category:'Hilsner',
   q:'Udfyld: <span class="qword">Me ___ Ana.</span> (Jeg hedder Ana.)',
   answers:['llamo','llamas','soy','tengo'],correct:0},
  {type:'translate-to-es',category:'Hilsner',
   q:'Hvordan siger man <span class="qword">farvel</span> på spansk?',
   answers:['Hola','Adiós','Gracias','Por favor'],correct:1},
  {type:'meaning',category:'Hilsner',
   q:'Hvad betyder <span class="qword">Tengo catorce años.</span>',
   answers:['Jeg er fjorten år.','Jeg har fire katte.','Jeg bor i Spanien.','Jeg er fra Danmark.'],correct:0},
  {type:'meaning',category:'Hilsner',
   q:'Hvad betyder <span class="qword">Soy de Dinamarca.</span>',
   answers:['Jeg bor i Danmark.','Jeg er fra Danmark.','Jeg taler dansk.','Jeg elsker Danmark.'],correct:1},
  {type:'translate-to-da',category:'Hilsner',
   q:'Hvad betyder <span class="qword">gracias</span>?',
   answers:['Undskyld','Tak','Velkommen','Vær så venlig'],correct:1},
  {type:'meaning',category:'Min dag',
   q:'Hvad betyder <span class="qword">por la mañana</span>?',
   hint:'Pas på: "mañana" alene betyder "i morgen"',
   answers:['om aftenen','om morgenen','om natten','i morgen'],correct:1},
  {type:'fill-blank',category:'Artikler',
   q:'Hvilken artikel passer? <span class="qword">___ casa</span> (huset)',
   answers:['el','la','los','las'],correct:1},
  {type:'fill-blank',category:'Artikler',
   q:'Hvilken artikel passer? <span class="qword">___ libro</span> (bogen)',
   answers:['la','el','las','los'],correct:1},
  {type:'fill-blank',category:'Artikler',
   q:'Hvilken artikel passer? <span class="qword">___ día</span> (dagen)',
   hint:'Undtagelse! Det ender på -a, men det er hankøn',
   answers:['la','el','las','los'],correct:1},
  {type:'translate-to-es',category:'Artikler',
   q:'Hvad hedder <span class="qword">hunden</span> på spansk?',
   answers:['la perro','el perro','los perro','las perro'],correct:1},
  {type:'fill-blank',category:'Verber -AR',
   q:'Udfyld: <span class="qword">Yo ___ español.</span> (Jeg taler spansk.)',
   answers:['hablo','hablas','habla','hablar'],correct:0},
  {type:'fill-blank',category:'Verber -AR',
   q:'Udfyld: <span class="qword">Tú ___ muy bien.</span> (Du danser meget godt.)',
   answers:['bailo','bailas','baila','bailar'],correct:1},
  {type:'fill-blank',category:'Verber -AR',
   q:'Udfyld: <span class="qword">Ella ___ en el coro.</span> (Hun synger i koret.)',
   answers:['canto','cantas','canta','cantar'],correct:2},
  {type:'translate-to-da',category:'Verber -AR',
   q:'Hvad betyder <span class="qword">escuchar</span>?',
   answers:['at lytte','at se','at tale','at synge'],correct:0},
  {type:'translate-to-da',category:'Verber -AR',
   q:'Hvad betyder <span class="qword">miras</span>?',
   hint:'Se på endelsen: -as',
   answers:['jeg kigger','du kigger','han kigger','at kigge'],correct:1},
  {type:'fill-blank',category:'Verber -ER',
   q:'Udfyld: <span class="qword">Yo ___ una manzana.</span> (Jeg spiser et æble.)',
   answers:['como','comes','come','comer'],correct:0},
  {type:'fill-blank',category:'Verber -ER',
   q:'Udfyld: <span class="qword">Tú ___ agua.</span> (Du drikker vand.)',
   answers:['bebo','bebes','bebe','beber'],correct:1},
  {type:'fill-blank',category:'Verber -ER',
   q:'Udfyld: <span class="qword">Él ___ un libro.</span> (Han læser en bog.)',
   answers:['leo','lees','lee','leer'],correct:2},
  {type:'translate-to-da',category:'Verber -ER',
   q:'Hvad betyder <span class="qword">aprender</span>?',
   answers:['at lære','at løbe','at spise','at drikke'],correct:0},
  {type:'translate-to-da',category:'Verber -ER',
   q:'Hvad betyder <span class="qword">corres</span>?',
   hint:'Se på endelsen: -es',
   answers:['jeg løber','du løber','hun løber','at løbe'],correct:1},
  {type:'fill-blank',category:'Querer & poder',
   q:'Udfyld: <span class="qword">Yo ___ un café.</span> (Jeg vil gerne have en kaffe.)',
   answers:['quiero','quieres','quiere','querer'],correct:0},
  {type:'fill-blank',category:'Querer & poder',
   q:'Udfyld: <span class="qword">¿Qué ___ tú?</span> (Hvad vil du have?)',
   answers:['quiero','quieres','quiere','queremos'],correct:1},
  {type:'fill-blank',category:'Querer & poder',
   q:'Udfyld: <span class="qword">Ella ___ un regalo.</span> (Hun vil have en gave.)',
   answers:['quiero','quieres','quiere','querer'],correct:2},
  {type:'translate-to-da',category:'Querer & poder',
   q:'Hvad betyder <span class="qword">puedo</span>?',
   answers:['jeg kan','du kan','jeg vil','jeg skal'],correct:0},
  {type:'meaning',category:'Jul',
   q:'Hvad betyder <span class="qword">¡Feliz Navidad!</span>?',
   answers:['Godt nytår!','Glædelig jul!','Tillykke med fødselsdagen!','God weekend!'],correct:1},
  {type:'meaning',category:'Jul',
   q:'Hvem kommer med gaverne i Spanien den 6. januar?',
   answers:['Papá Noel','Los Reyes Magos','El Grinch','Los elfos'],correct:1},
];

// ─── UTILITIES ────────────────────────────────────────────────
const TAU=Math.PI*2;
const dist2=(ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay;return dx*dx+dy*dy;};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const rand=(mn,mx)=>mn+Math.random()*(mx-mn);
const randInt=(mn,mx)=>Math.floor(rand(mn,mx));
const shuffle=arr=>{for(let i=arr.length-1;i>0;i--){const j=randInt(0,i+1);[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;};
// Purga en sitio (sin crear arrays nuevos cada frame)
function compact(arr){let j=0;for(let i=0;i<arr.length;i++){if(arr[i].alive)arr[j++]=arr[i];}arr.length=j;}
// ¿El segmento (x1,y1)→(x2,y2) pasa a menos de r del punto (cx,cy)?
// Así un proyectil rápido no "atraviesa" a un enemigo entre dos frames.
function segCircle(x1,y1,x2,y2,cx,cy,r){
  const dx=x2-x1,dy=y2-y1,l2=dx*dx+dy*dy;
  let t=l2?((cx-x1)*dx+(cy-y1)*dy)/l2:0;t=t<0?0:t>1?1:t;
  const ex=x1+dx*t-cx,ey=y1+dy*t-cy;return ex*ex+ey*ey<=r*r;
}
function escapeHTML(str){
  if(!str)return'';
  return String(str).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
}

// ─── RENDER HELPERS ───────────────────────────────────────────
const FX={glow:true};          // se apaga solo si el móvil va lento
const VIEW={S:1,ox:0,oy:0};    // escala lógico→píxel y temblor de pantalla
function glow(ctx,color,blur){if(FX.glow){ctx.shadowColor=color;ctx.shadowBlur=blur;}}
function noGlow(ctx){ctx.shadowBlur=0;}
function baseTransform(ctx){ctx.setTransform(VIEW.S,0,0,VIEW.S,VIEW.ox,VIEW.oy);}

// Sprites pre-renderizados a la resolución real de la pantalla
const SPR=new Map();let SPR_S=0;
function sprite(key,size,draw){
  if(SPR_S!==VIEW.S){SPR.clear();SPR_S=VIEW.S;}
  let c=SPR.get(key);
  if(!c){
    const px=Math.max(4,Math.ceil(size*VIEW.S));
    c=document.createElement('canvas');c.width=c.height=px;
    const x=c.getContext('2d');const k=px/size;
    x.setTransform(k,0,0,k,px/2,px/2);
    x.blurK=k;   // shadowBlur no escala con la transformación
    draw(x);c.size=size;SPR.set(key,c);
  }
  return c;
}
function drawSprite(ctx,spr,x,y,angle){
  const S=VIEW.S;
  if(angle){const c=Math.cos(angle)*S,s=Math.sin(angle)*S;ctx.setTransform(c,s,-s,c,x*S+VIEW.ox,y*S+VIEW.oy);}
  else ctx.setTransform(S,0,0,S,x*S+VIEW.ox,y*S+VIEW.oy);
  const h=spr.size/2;ctx.drawImage(spr,-h,-h,spr.size,spr.size);
}
function shapePath(x,shape,r){
  x.beginPath();
  if(shape==='square'){x.rect(-r,-r,r*2,r*2);return;}
  const n=shape==='tri'?3:6;
  for(let i=0;i<n;i++){const a=-Math.PI/2+i*TAU/n;const px=Math.cos(a)*r*(n===3?1.25:1),py=Math.sin(a)*r*(n===3?1.25:1);i?x.lineTo(px,py):x.moveTo(px,py);}
  x.closePath();
}
function enemySprite(type,flash){
  const T=ENEMY_TYPES[type];
  return sprite('e:'+type+(flash?':f':''),Math.ceil(T.r*2.9+24),x=>{
    x.shadowColor=flash?'#fff':T.glow;x.shadowBlur=(flash?14:9)*x.blurK;
    x.fillStyle=flash?'#fff':T.color;shapePath(x,T.shape,T.r);x.fill();
    x.shadowBlur=0;x.strokeStyle=flash?'rgba(255,170,170,0.5)':T.stroke;x.lineWidth=1.2;
    shapePath(x,T.shape,T.r*0.62);x.stroke();
  });
}
const ORB_TIERS=[
  {r:5.5,color:'#39ff14',glow:'rgba(57,255,20,0.75)'},
  {r:7,  color:'#00e5ff',glow:'rgba(0,229,255,0.75)'},
  {r:9,  color:'#ffd23f',glow:'rgba(255,210,63,0.85)'},
];
function orbSprite(t){
  const T=ORB_TIERS[t];
  return sprite('o:'+t,T.r*2+18,x=>{
    x.shadowColor=T.glow;x.shadowBlur=8*x.blurK;
    x.beginPath();x.arc(0,0,T.r,0,TAU);x.fillStyle=T.color;x.fill();
    x.shadowBlur=0;x.beginPath();x.arc(-T.r*0.28,-T.r*0.28,T.r*0.35,0,TAU);
    x.fillStyle='rgba(255,255,255,0.65)';x.fill();
  });
}
function projSprite(){
  return sprite('proj',26,x=>{
    x.shadowColor='#aaeeff';x.shadowBlur=9*x.blurK;
    x.beginPath();x.arc(0,0,CFG.player.projectileRadius,0,TAU);x.fillStyle='#fff';x.fill();
  });
}
function crystalSprite(){
  const r=CFG.orbital.crystalRadius;
  return sprite('crys',r*2+24,x=>{
    x.shadowColor=CFG.colors.crystalGlow;x.shadowBlur=16*x.blurK;
    x.beginPath();x.arc(0,0,r,0,TAU);x.fillStyle=CFG.colors.crystal;x.fill();
    x.shadowBlur=0;x.beginPath();x.arc(-r*0.3,-r*0.3,r*0.3,0,TAU);x.fillStyle='rgba(255,255,255,0.6)';x.fill();
    x.strokeStyle='rgba(255,255,255,0.35)';x.lineWidth=1;x.beginPath();
    x.moveTo(0,-r*0.55);x.lineTo(r*0.55,0);x.lineTo(0,r*0.55);x.lineTo(-r*0.55,0);x.closePath();x.stroke();
  });
}
function heartSprite(){
  return sprite('heart',30,x=>{
    x.shadowColor='rgba(255,60,90,0.9)';x.shadowBlur=10*x.blurK;x.fillStyle='#ff3b5c';
    x.beginPath();x.moveTo(0,8);
    x.bezierCurveTo(-11,0,-9,-10,0,-5);x.bezierCurveTo(9,-10,11,0,0,8);x.closePath();x.fill();
    x.shadowBlur=0;x.fillStyle='rgba(255,255,255,0.55)';x.beginPath();x.arc(-4,-4,1.8,0,TAU);x.fill();
  });
}

// ══════════════════════════════════════════════════════════════
//  FX: DamageNumber · Particle
// ══════════════════════════════════════════════════════════════
class DamageNumber{
  constructor(x,y,value,color){this.x=x+rand(-6,6);this.y=y;this.vy=-75;this.life=1;this.text='-'+value;this.color=color;}
  get alive(){return this.life>0;}
  update(dt){this.y+=this.vy*dt;this.vy*=Math.exp(-3*dt);this.life-=dt*1.7;}
}
class Particle{
  constructor(x,y,color,speed=[60,200],size=[1.5,3.5]){
    this.x=x;this.y=y;const a=rand(0,TAU),s=rand(speed[0],speed[1]);
    this.vx=Math.cos(a)*s;this.vy=Math.sin(a)*s;
    this.r=rand(size[0],size[1]);this.life=1;this.decay=rand(1.6,3.2);this.color=color;
  }
  get alive(){return this.life>0;}
  update(dt){const d=Math.exp(-4*dt);this.x+=this.vx*dt;this.y+=this.vy*dt;this.vx*=d;this.vy*=d;this.life-=this.decay*dt;}
  draw(ctx){ctx.globalAlpha=Math.max(0,this.life);ctx.fillStyle=this.color;ctx.fillRect(this.x-this.r,this.y-this.r,this.r*2,this.r*2);}
}

// ══════════════════════════════════════════════════════════════
//  PICKUPS: XpOrb · Heart · Chest
// ══════════════════════════════════════════════════════════════
class XpOrb{
  constructor(x,y,value){this.x=x;this.y=y;this.value=value;this.alive=true;this.pulled=false;this.speed=0;this.age=0;this.bob=rand(0,TAU);this._tier();}
  _tier(){this.tier=this.value<15?0:this.value<45?1:2;this.r=ORB_TIERS[this.tier].r;}
  add(v){this.value+=v;this._tier();}
  update(dt,p,magnet){
    const dx=p.x-this.x,dy=p.y-this.y,d2=dx*dx+dy*dy;
    this.age+=dt;
    // Las bolas que llevan 12 s en el suelo vienen solas: no se pierde XP
    // y no se llena la pantalla de bolas olvidadas
    if(!this.pulled&&(d2<magnet*magnet||this.age>12))this.pulled=true;
    if(this.pulled){
      // Una vez atraída, la bola va directa al jugador acelerando (no orbita)
      const d=Math.sqrt(d2)||1;this.speed=Math.min(950,this.speed+1500*dt);
      const step=Math.min(d,this.speed*dt);this.x+=dx/d*step;this.y+=dy/d*step;
    }
  }
}
class Heart{
  constructor(x,y){this.x=x;this.y=y;this.r=10;this.alive=true;this.age=0;this.life=22;}
  update(dt){this.age+=dt;if(this.age>=this.life)this.alive=false;}
}
class Chest{
  constructor(x,y){this.x=x;this.y=y;this.r=18;this.alive=true;this.age=0;this.bob=0;this.pulseT=0;}
  update(dt){this.age+=dt;this.bob=Math.sin(this.age*2.8)*4;this.pulseT+=dt*3;}
  draw(ctx){
    const pulse=(Math.sin(this.pulseT)+1)*0.5,y=this.y+this.bob;
    glow(ctx,`rgba(255,179,0,${0.4+pulse*0.35})`,18+pulse*10);
    ctx.beginPath();ctx.arc(this.x,y,this.r+3+pulse*4,0,TAU);
    ctx.strokeStyle=`rgba(255,179,0,${0.5+pulse*0.3})`;ctx.lineWidth=2;ctx.stroke();
    glow(ctx,'rgba(255,215,0,0.8)',12);
    ctx.fillStyle='#cc7700';ctx.fillRect(this.x-this.r,y-this.r*0.6,this.r*2,this.r*1.2);
    ctx.fillStyle='#e08800';ctx.fillRect(this.x-this.r,y-this.r,this.r*2,this.r*0.55);
    ctx.fillStyle='#ffcc44';ctx.fillRect(this.x-this.r,y-this.r*0.12,this.r*2,4);
    ctx.fillStyle='#ffe066';ctx.beginPath();ctx.arc(this.x,y,4,0,TAU);ctx.fill();
    noGlow(ctx);
    ctx.font='11px "Share Tech Mono",monospace';ctx.fillStyle='rgba(255,220,100,0.9)';
    ctx.textAlign='center';ctx.fillText('KISTE',this.x,y+this.r+14);
  }
}

// ══════════════════════════════════════════════════════════════
//  PROJECTILES
// ══════════════════════════════════════════════════════════════
class Projectile{
  constructor(x,y,angle,damage){
    this.x=this.px=x;this.y=this.py=y;this.speed=CFG.player.projectileSpeed;
    this.vx=Math.cos(angle)*this.speed;this.vy=Math.sin(angle)*this.speed;
    this.r=CFG.player.projectileRadius;this.damage=damage;this.alive=true;
  }
  update(dt,W,H){
    this.px=this.x;this.py=this.y;this.x+=this.vx*dt;this.y+=this.vy*dt;
    if(this.x<-40||this.x>W+40||this.y<-40||this.y>H+40)this.alive=false;
  }
}
// Bala genérica de las armas Anima (UwU, Gatling)
class Bullet{
  constructor(x,y,a,speed,r,damage,life,color){
    this.x=this.px=x;this.y=this.py=y;this.vx=Math.cos(a)*speed;this.vy=Math.sin(a)*speed;
    this.r=r;this.damage=damage;this.life=life;this.color=color;this.alive=true;
  }
  update(dt,g){
    this.px=this.x;this.py=this.y;this.x+=this.vx*dt;this.y+=this.vy*dt;this.life-=dt;
    if(this.life<=0||this.x<-40||this.x>g.W+40||this.y<-40||this.y>g.H+40){this.alive=false;return;}
    for(const e of g.enemies){
      if(!e.alive)continue;
      if(segCircle(this.px,this.py,this.x,this.y,e.x,e.y,e.r+this.r)){this.alive=false;g.hurt(e,this.damage,this.color,2);return;}
    }
  }
}
function drawBullets(ctx,list,fill,glowColor){
  if(!list.length)return;
  glow(ctx,glowColor,10);ctx.fillStyle=fill;ctx.beginPath();
  for(const b of list){ctx.moveTo(b.x+b.r,b.y);ctx.arc(b.x,b.y,b.r,0,TAU);}
  ctx.fill();noGlow(ctx);
}

// ══════════════════════════════════════════════════════════════
//  ENEMIES
// ══════════════════════════════════════════════════════════════
class Enemy{
  constructor(x,y,wave,type='grunt'){
    const T=ENEMY_TYPES[type];
    this.type=type;this.x=x;this.y=y;this.r=T.r;
    this.speed=(CFG.enemy.baseSpeed+(wave-1)*CFG.enemy.speedPerWave)*T.speedMult*rand(0.9,1.1);
    this.maxHp=Math.round(enemyHp(wave)*T.hpMult);this.hp=this.maxHp;
    this.damage=Math.round((CFG.enemy.damageOnContact+Math.floor(wave/2))*T.dmgMult);
    this.xp=Math.round(CFG.enemy.xpValue*T.xpMult);
    this.alive=true;this.flashTimer=0;this.angle=rand(0,TAU);this.rotSpeed=rand(-2,2);
    this.kx=0;this.ky=0;this.orbDmgTimer=0;this.isElite=false;
  }
  update(dt,p){
    const dx=p.x-this.x,dy=p.y-this.y,d=Math.hypot(dx,dy)||1;
    this.x+=(dx/d*this.speed+this.kx)*dt;this.y+=(dy/d*this.speed+this.ky)*dt;
    const damp=Math.exp(-7*dt);this.kx*=damp;this.ky*=damp;
    this.angle+=this.rotSpeed*dt;
    if(this.flashTimer>0)this.flashTimer-=dt*1000;
    if(this.orbDmgTimer>0)this.orbDmgTimer-=dt*1000;
  }
  hit(dmg){if(!this.alive)return false;this.hp-=dmg;this.flashTimer=90;if(this.hp<=0){this.alive=false;return true;}return false;}
  knock(ux,uy,force){const k=this.isElite?0.12:1;this.kx+=ux*force*k;this.ky+=uy*force*k;}
}

// ══════════════════════════════════════════════════════════════
//  ELITE BUFFS (se aplican al matar una élite)
// ══════════════════════════════════════════════════════════════
const ELITE_BUFFS=[
  {id:'xp-magnet',icon:'🧲',name:'XP Magnet',desc:'XP-kugler trækkes til dig fra dobbelt så langt væk',
   apply(g){g.magnetRadius=Math.min(320,g.magnetRadius*2);}},
  {id:'shield',icon:'🛡',name:'Skjold',desc:'De næste 3 slag skader dig ikke',
   apply(g){g.player.shieldHits+=3;}},
  {id:'atk-spd',icon:'⚡',name:'Angrebshastighed +',desc:'Du skyder hurtigere (−50 ms)',
   apply(g){g.player.fireRateMs=Math.max(120,g.player.fireRateMs-50);}},
  {id:'dmg+',icon:'🔥',name:'Skade +',desc:'Dine skud gør +15 skade',
   apply(g){g.player.damage+=15;}},
  {id:'heal',icon:'❤️',name:'Helbredelse',desc:'+50 HP',
   apply(g){g.player.heal(50);}},
  {id:'xp-boost',icon:'✨',name:'XP Boost',desc:'+50% XP i 20 sekunder',
   apply(g){g.xpBoostT=Math.min(40,g.xpBoostT+20);}},
  {id:'proj+',icon:'🔫',name:'Ekstra Projektil',desc:'+1 projektil',
   apply(g){g.player.numProjectiles=Math.min(10,g.player.numProjectiles+1);}},
  {id:'speed+',icon:'👟',name:'Fart Boost',desc:'+10% fart',
   apply(g){g.player.speed=Math.min(370,g.player.speed*1.1);}},
  {id:'maxhp+',icon:'💪',name:'Max Helbred +',desc:'+30 max HP',
   apply(g){g.player.maxHp+=30;g.player.heal(30);}},
];

// ══════════════════════════════════════════════════════════════
//  EliteLaser — rayo de pantalla completa (aviso → disparo → desvanecer)
// ══════════════════════════════════════════════════════════════
class EliteLaser{
  constructor(sx,sy,angle,W,H,damage){
    this.sx=sx;this.sy=sy;this.angle=angle;this.damage=damage;this.alive=true;
    this.phase='warning';this.warningDuration=1.2;this.fireDuration=0.25;this.fadeDuration=0.4;
    this.age=0;this.hitDealt=false;
    const big=Math.max(W,H)*2;
    this.ex=sx+Math.cos(angle)*big;this.ey=sy+Math.sin(angle)*big;
    this.bx=sx-Math.cos(angle)*big;this.by=sy-Math.sin(angle)*big;
  }
  update(dt){
    this.age+=dt;
    if(this.phase==='warning'&&this.age>=this.warningDuration){this.phase='fire';this.age=0;}
    else if(this.phase==='fire'&&this.age>=this.fireDuration){this.phase='fade';this.age=0;}
    else if(this.phase==='fade'&&this.age>=this.fadeDuration){this.alive=false;}
  }
  shouldDealDamage(){return this.phase==='fire'&&!this.hitDealt;}
  markDamageDealt(){this.hitDealt=true;}
  hitsPoint(px,py,threshold){
    const dx=Math.cos(this.angle),dy=Math.sin(this.angle);
    return Math.abs((px-this.sx)*dy-(py-this.sy)*dx)<threshold;
  }
  draw(ctx){
    ctx.beginPath();ctx.moveTo(this.bx,this.by);ctx.lineTo(this.ex,this.ey);
    if(this.phase==='warning'){
      const on=Math.floor(this.age/0.12)%2===0;
      ctx.strokeStyle=`rgba(255,50,50,${on?0.75:0.3})`;ctx.lineWidth=3;ctx.setLineDash([10,7]);ctx.stroke();ctx.setLineDash([]);
    }else if(this.phase==='fire'){
      glow(ctx,'rgba(255,80,80,0.9)',26);ctx.strokeStyle='rgba(255,120,120,0.95)';ctx.lineWidth=7;ctx.stroke();
      glow(ctx,'rgba(255,200,200,0.7)',12);ctx.strokeStyle='rgba(255,255,255,0.95)';ctx.lineWidth=2.5;ctx.stroke();
      noGlow(ctx);
    }else{
      ctx.strokeStyle=`rgba(255,120,120,${Math.max(0,1-this.age/this.fadeDuration)*0.5})`;ctx.lineWidth=3;ctx.stroke();
    }
  }
}

// ══════════════════════════════════════════════════════════════
//  EliteEnemy — 1 "Vagt" · 2 "Kaptajn" · 3 "Herre"
// ══════════════════════════════════════════════════════════════
class EliteEnemy extends Enemy{
  constructor(x,y,wave,tier){
    super(x,y,wave,'grunt');
    const d=ELITE_TIERS[tier];
    this.tier=tier;this.label=d.label;this.color=d.color;this.aura=d.aura;this.glowColor=d.glowColor;
    this.buffCount=d.buffCount;this.xpOrbs=d.xpOrbs;
    this.isElite=true;this.r=d.r;this.rotSpeed=rand(-0.5,0.5);this.auraPulse=0;
    this.speed=(CFG.enemy.baseSpeed+(wave-1)*CFG.enemy.speedPerWave)*d.speedMult;
    this.maxHp=Math.round(enemyHp(wave)*d.hpMult*(1+wave*0.05));this.hp=this.maxHp;
    this.damage=Math.round(CFG.enemy.damageOnContact*d.dmgMult);
    this.laserDamage=d.laserDmg;this.laserCooldownBase=d.laserCd;this.laserCooldownMs=d.laserCd;
    this.laserTimer=d.laserCd*rand(0.4,0.8);this.activeLasers=[];
  }
  // Sin efecto acumulativo: se calcula siempre desde el valor base
  scaleWithLevel(level){this.laserCooldownMs=Math.max(3500,this.laserCooldownBase*(1-Math.min(level,20)*0.0125));}
  update(dt,p,g){
    super.update(dt,p);
    this.auraPulse+=dt*2;
    this.laserTimer-=dt*1000;
    if(this.laserTimer<=0){
      this.laserTimer=this.laserCooldownMs;
      this.activeLasers.push(new EliteLaser(this.x,this.y,Math.atan2(p.y-this.y,p.x-this.x),g.W,g.H,this.laserDamage));
    }
    for(const l of this.activeLasers)l.update(dt);
    compact(this.activeLasers);
  }
  checkLaserHit(p){
    for(const l of this.activeLasers){
      if(l.shouldDealDamage()&&l.hitsPoint(p.x,p.y,p.r+8)){l.markDamageDealt();return l.damage;}
    }
    return 0;
  }
  getDeathBuffs(){return shuffle([...ELITE_BUFFS]).slice(0,this.buffCount);}
  draw(ctx){
    const flash=this.flashTimer>0,half=this.r,auraPct=(Math.sin(this.auraPulse)+1)*0.5;
    ctx.save();ctx.translate(this.x,this.y);
    const auraR=half+12+auraPct*8;
    for(let ring=0;ring<this.tier+1;ring++){
      const a=this.angle+ring*(TAU/(this.tier+1));
      glow(ctx,this.aura+'0.5)',18+ring*4);
      ctx.beginPath();ctx.arc(Math.cos(a)*5,Math.sin(a)*5,auraR,0,TAU);
      ctx.strokeStyle=this.aura+(0.15+auraPct*0.2)+')';ctx.lineWidth=2;ctx.stroke();
    }
    noGlow(ctx);
    ctx.rotate(this.angle);
    if(flash){glow(ctx,'#fff',30);ctx.fillStyle='#fff';}
    else{glow(ctx,this.glowColor,20);ctx.fillStyle=this.color;}
    if(this.tier===1){ctx.fillRect(-half,-half,half*2,half*2);}
    else if(this.tier===2){
      const cut=half*0.35;ctx.beginPath();
      ctx.moveTo(-half+cut,-half);ctx.lineTo(half-cut,-half);ctx.lineTo(half,-half+cut);ctx.lineTo(half,half-cut);
      ctx.lineTo(half-cut,half);ctx.lineTo(-half+cut,half);ctx.lineTo(-half,half-cut);ctx.lineTo(-half,-half+cut);
      ctx.closePath();ctx.fill();
    }else{
      ctx.beginPath();ctx.moveTo(0,-half);ctx.lineTo(half*0.85,0);ctx.lineTo(0,half);ctx.lineTo(-half*0.85,0);ctx.closePath();ctx.fill();
      noGlow(ctx);ctx.fillStyle=flash?'rgba(255,255,255,0.4)':`${this.aura}0.35)`;
      ctx.fillRect(-half*0.25,-half*0.75,half*0.5,half*1.5);ctx.fillRect(-half*0.75,-half*0.25,half*1.5,half*0.5);
    }
    noGlow(ctx);
    ctx.strokeStyle=flash?'rgba(255,255,255,0.5)':this.aura+'0.5)';ctx.lineWidth=2;
    const inset=half*0.28;ctx.strokeRect(-half+inset,-half+inset,(half-inset)*2,(half-inset)*2);
    ctx.rotate(-this.angle);
    // Barra de vida + etiqueta (sin rotar)
    const bw=half*2,bh=6,bx=-half,by=-half-14,pct=Math.max(0,this.hp/this.maxHp);
    ctx.fillStyle='rgba(0,0,0,0.65)';ctx.fillRect(bx,by,bw,bh);
    ctx.fillStyle=pct>0.5?this.color:pct>0.25?'#ffaa00':'#ff2244';ctx.fillRect(bx,by,bw*pct,bh);
    ctx.strokeStyle=this.aura+'0.5)';ctx.lineWidth=1;ctx.strokeRect(bx,by,bw,bh);
    ctx.font='bold 10px "Orbitron",sans-serif';ctx.fillStyle=flash?'#fff':this.color;ctx.textAlign='center';
    ctx.fillText(this.label,0,-half-20);
    const gap=8,totalW=(this.buffCount-1)*gap;
    ctx.fillStyle=this.color;
    for(let i=0;i<this.buffCount;i++){ctx.beginPath();ctx.arc(-totalW/2+i*gap,-half-31,3,0,TAU);ctx.fill();}
    ctx.restore();
    for(const l of this.activeLasers)l.draw(ctx);
  }
}

// ══════════════════════════════════════════════════════════════
//  CaptureZone — evento del mapa
// ══════════════════════════════════════════════════════════════
class CaptureZone{
  constructor(x,y){this.x=x;this.y=y;this.r=CFG.capture.radius;this.alive=true;this.pulseT=0;this.captureProgress=0;this.capturing=false;}
  update(dt,p){
    this.pulseT+=dt*2.2;
    if(dist2(this.x,this.y,p.x,p.y)<this.r*this.r){
      this.capturing=true;
      this.captureProgress=Math.min(1,this.captureProgress+dt/CFG.capture.captureTimeSec);
      if(this.captureProgress>=1)return'captured';
    }else{
      this.capturing=false;
      this.captureProgress=Math.max(0,this.captureProgress-dt/CFG.capture.captureTimeSec*2.5);
    }
    return null;
  }
  draw(ctx){
    const pulse=(Math.sin(this.pulseT)+1)*0.5,pct=this.captureProgress;
    glow(ctx,`rgba(0,255,204,${0.2+pulse*0.3})`,20+pulse*15);
    ctx.beginPath();ctx.arc(this.x,this.y,this.r+6+pulse*8,0,TAU);
    ctx.strokeStyle=`rgba(0,255,204,${0.25+pulse*0.2})`;ctx.lineWidth=2;ctx.stroke();
    noGlow(ctx);
    ctx.beginPath();ctx.arc(this.x,this.y,this.r,0,TAU);
    ctx.fillStyle=`rgba(0,255,204,${0.05+pulse*0.05})`;ctx.fill();
    ctx.strokeStyle=`rgba(0,255,204,${0.5+pulse*0.3})`;ctx.lineWidth=2;ctx.stroke();
    if(pct>0){
      glow(ctx,'rgba(0,255,204,0.8)',14);
      ctx.beginPath();ctx.arc(this.x,this.y,this.r-6,-Math.PI/2,-Math.PI/2+pct*TAU);
      ctx.strokeStyle='rgba(0,255,204,0.95)';ctx.lineWidth=5;ctx.stroke();noGlow(ctx);
    }
    ctx.textAlign='center';
    ctx.font=`bold ${16+pulse*2}px sans-serif`;ctx.fillStyle='#aaffee';ctx.fillText('🌀',this.x,this.y+6);
    ctx.font='9px "Share Tech Mono",monospace';ctx.fillStyle=`rgba(0,255,204,${0.6+pulse*0.3})`;
    ctx.fillText('STÅ HER',this.x,this.y+this.r-12);
  }
}

// ══════════════════════════════════════════════════════════════
//  WEAPONS — cada arma tiene update(dt), draw(ctx), [drawUnder(ctx)]
//  y usa g.hurt(enemigo, daño, color) para hacer daño.
// ══════════════════════════════════════════════════════════════
class OrbitalCrystals{
  constructor(g){
    this.g=g;this.level=1;this.count=1;this.orbitRadius=CFG.orbital.baseRadius;this.speed=CFG.orbital.baseSpeed;
    this.damage=CFG.orbital.baseDamage;this.interval=CFG.orbital.damageIntervalMs;this.r=CFG.orbital.crystalRadius;
    this.angle=0;this.px=[];this.py=[];
  }
  update(dt){
    const g=this.g,p=g.player,n=this.count,step=TAU/n;
    this.angle=(this.angle+this.speed*dt)%TAU;
    for(let i=0;i<n;i++){const a=this.angle+step*i;this.px[i]=p.x+Math.cos(a)*this.orbitRadius;this.py[i]=p.y+Math.sin(a)*this.orbitRadius;}
    for(const e of g.enemies){
      if(!e.alive||e.orbDmgTimer>0)continue;
      for(let i=0;i<n;i++){
        const rr=this.r+e.r;
        if(dist2(this.px[i],this.py[i],e.x,e.y)<rr*rr){e.orbDmgTimer=this.interval;g.hurt(e,this.damage,'#bf5fff',3);break;}
      }
    }
  }
  draw(ctx){
    const p=this.g.player;
    ctx.beginPath();ctx.arc(p.x,p.y,this.orbitRadius,0,TAU);
    ctx.strokeStyle='rgba(191,95,255,0.09)';ctx.lineWidth=1;ctx.stroke();
    const spr=crystalSprite(),rot=this.g.gameTime*3;
    for(let i=0;i<this.count;i++)drawSprite(ctx,spr,this.px[i],this.py[i],rot+i);
    baseTransform(ctx);
  }
}

class ExplosionRing{
  constructor(x,y,maxRadius){this.x=x;this.y=y;this.radius=0;this.maxRadius=maxRadius;this.life=1;this.alive=true;}
  update(dt){this.radius+=CFG.explosion.expandSpeed*dt;this.life=1-this.radius/this.maxRadius;if(this.radius>=this.maxRadius)this.alive=false;}
  draw(ctx){
    const a=Math.max(0,this.life);
    glow(ctx,`rgba(255,140,0,${a*0.8})`,18);
    ctx.beginPath();ctx.arc(this.x,this.y,this.radius,0,TAU);
    ctx.strokeStyle=`rgba(255,200,50,${a*0.9})`;ctx.lineWidth=3+a*4;ctx.stroke();noGlow(ctx);
    ctx.beginPath();ctx.arc(this.x,this.y,this.radius*0.6,0,TAU);
    ctx.fillStyle=`rgba(255,140,0,${a*0.07})`;ctx.fill();
  }
}

class RadialExplosion{
  constructor(g){this.g=g;this.level=1;this.damage=CFG.explosion.baseDamage;this.cooldownMs=CFG.explosion.baseCooldownMs;
    this.radius=CFG.explosion.baseRadius;this.timer=1500;this.rings=[];}
  boost(){this.damage+=30;this.cooldownMs=Math.max(1500,this.cooldownMs-700);this.radius=Math.min(300,this.radius+25);}
  update(dt){
    this.timer-=dt*1000;
    if(this.timer<=0){this.timer=this.cooldownMs;this._detonate();}
    for(const r of this.rings)r.update(dt);compact(this.rings);
  }
  _detonate(){
    const g=this.g,px=g.player.x,py=g.player.y;
    this.rings.push(new ExplosionRing(px,py,this.radius));
    g.burst(px,py,'#ff8c00',12,[80,220],[1.5,3.5]);g.burst(px,py,'#ffe066',6,[40,120],[1,2]);
    for(const e of g.enemies){
      if(!e.alive)continue;
      const rr=this.radius+e.r,d2=dist2(px,py,e.x,e.y);
      if(d2<rr*rr){const d=Math.sqrt(d2)||1;e.knock((e.x-px)/d,(e.y-py)/d,240);g.hurt(e,this.damage,'#ff8c00',0);}
    }
  }
  drawUnder(ctx){for(const r of this.rings)r.draw(ctx);}
  draw(ctx){
    const p=this.g.player,pct=clamp(1-this.timer/this.cooldownMs,0,1);
    ctx.beginPath();ctx.arc(p.x,p.y,p.r+8,-Math.PI/2,-Math.PI/2+pct*TAU);
    ctx.strokeStyle=`rgba(255,140,0,${0.35+pct*0.5})`;ctx.lineWidth=2;ctx.stroke();
  }
}

class BladeProjectile{
  constructor(x,y,angle,damage,speed){
    this.x=x;this.y=y;this.angle=angle;this.damage=damage;this.speed=speed;
    this.r=11;this.alive=true;this.returning=false;this.hit=new Set();
    this.rot=0;this.maxDist=260;this.travelled=0;this.age=0;
  }
  update(dt,g){
    const p=g.player;this.rot+=12*dt;this.age+=dt;
    if(!this.returning){
      const s=this.speed*dt;this.x+=Math.cos(this.angle)*s;this.y+=Math.sin(this.angle)*s;this.travelled+=s;
      if(this.travelled>=this.maxDist){this.returning=true;this.hit.clear();}
    }else{
      const dx=p.x-this.x,dy=p.y-this.y,d=Math.hypot(dx,dy)||1,s=Math.min(d,this.speed*1.3*dt);
      this.x+=dx/d*s;this.y+=dy/d*s;
      if(d<p.r+this.r)this.alive=false;
    }
    if(this.age>5)this.alive=false;
    for(const e of g.enemies){
      if(!e.alive||this.hit.has(e))continue;
      const rr=this.r+e.r;
      if(dist2(this.x,this.y,e.x,e.y)<rr*rr){
        this.hit.add(e);
        g.hurt(e,this.returning?this.damage*0.7:this.damage,this.returning?'#ff9940':'#ffcc44',3);
      }
    }
  }
  draw(ctx){
    ctx.save();ctx.translate(this.x,this.y);ctx.rotate(this.rot);
    glow(ctx,'rgba(255,200,50,0.6)',12);
    ctx.fillStyle=this.returning?'#ff9940':'#ffdd44';
    ctx.beginPath();ctx.moveTo(-this.r,0);ctx.quadraticCurveTo(0,-this.r*1.4,this.r,0);ctx.quadraticCurveTo(0,this.r*0.4,-this.r,0);
    ctx.closePath();ctx.fill();noGlow(ctx);
    ctx.strokeStyle='rgba(255,255,255,0.5)';ctx.lineWidth=1;ctx.stroke();ctx.restore();
  }
}
class BladeORang{
  constructor(g){this.g=g;this.level=1;this.damage=70;this.speed=430;this.cooldownMs=3800;this.timer=700;this.extra=0;this.blades=[];}
  boost(){this.damage+=25;this.cooldownMs=Math.max(1500,this.cooldownMs-400);}
  update(dt){
    const g=this.g;this.timer-=dt*1000;
    if(this.timer<=0){
      this.timer=this.cooldownMs;
      const p=g.player,t=g.nearestEnemy(p.x,p.y);
      const base=t?Math.atan2(t.y-p.y,t.x-p.x):rand(0,TAU),n=1+this.extra;
      for(let i=0;i<n;i++)this.blades.push(new BladeProjectile(p.x,p.y,base+(i-(n-1)/2)*0.55,this.damage,this.speed));
    }
    for(const b of this.blades)b.update(dt,g);compact(this.blades);
  }
  draw(ctx){for(const b of this.blades)b.draw(ctx);}
}

class HexBeam{
  constructor(sx,sy,tx,ty){this.sx=sx;this.sy=sy;this.tx=tx;this.ty=ty;this.life=1;this.alive=true;}
  update(dt){this.life-=dt*4;if(this.life<=0)this.alive=false;}
  draw(ctx){
    const a=Math.max(0,this.life);
    glow(ctx,`rgba(150,80,255,${a*0.7})`,12);
    ctx.strokeStyle=`rgba(200,130,255,${a*0.9})`;ctx.lineWidth=2+a*2;
    ctx.beginPath();ctx.moveTo(this.sx,this.sy);ctx.lineTo(this.tx,this.ty);ctx.stroke();
    ctx.beginPath();ctx.arc(this.tx,this.ty,8*a,0,TAU);ctx.fillStyle=`rgba(180,100,255,${a*0.5})`;ctx.fill();
    noGlow(ctx);
  }
}
class GuidingHex{
  constructor(g){this.g=g;this.level=1;this.damage=55;this.targets=3;this.cooldownMs=4000;this.timer=900;this.beams=[];}
  update(dt){
    const g=this.g;this.timer-=dt*1000;
    if(this.timer<=0){
      const pool=g.enemies.filter(e=>e.alive&&g.onScreen(e));
      if(pool.length){
        this.timer=this.cooldownMs;const p=g.player;
        for(const e of shuffle(pool).slice(0,this.targets)){this.beams.push(new HexBeam(p.x,p.y,e.x,e.y));g.hurt(e,this.damage,'#c882ff',3);}
      }else this.timer=250;
    }
    for(const b of this.beams)b.update(dt);compact(this.beams);
  }
  draw(ctx){for(const b of this.beams)b.draw(ctx);}
}

class UwUBlasters{
  constructor(g){this.g=g;this.level=1;this.damage=22;this.bulletsPerBurst=3;this.cooldownMs=4000;this.timer=700;this.bullets=[];}
  update(dt){
    const g=this.g;this.timer-=dt*1000;
    if(this.timer<=0){
      const p=g.player,t=g.nearestEnemy(p.x,p.y);
      if(t){
        this.timer=this.cooldownMs;const base=Math.atan2(t.y-p.y,t.x-p.x),n=this.bulletsPerBurst;
        for(let i=0;i<n;i++)this.bullets.push(new Bullet(p.x,p.y,base+(i-(n-1)/2)*0.13,600,4,this.damage,0.6,'#ff88cc'));
      }else this.timer=250;
    }
    for(const b of this.bullets)if(b.alive)b.update(dt,g);compact(this.bullets);
  }
  draw(ctx){drawBullets(ctx,this.bullets,'#ff88cc','rgba(255,150,200,0.7)');}
}

class AniMine{
  constructor(x,y,damage,blastRadius){
    this.x=x;this.y=y;this.r=10;this.alive=true;this.damage=damage;this.blastRadius=blastRadius;
    this.age=0;this.life=14;this.triggerRadius=this.r+16;this.blastRing=null;
  }
  update(dt,g){
    this.age+=dt;
    if(this.blastRing){this.blastRing.update(dt);if(!this.blastRing.alive)this.alive=false;return;}
    if(this.age>=this.life){this.alive=false;return;}
    if(this.age<0.3)return;   // medio segundo para "armarse"
    for(const e of g.enemies){
      if(!e.alive)continue;const rr=this.triggerRadius+e.r;
      if(dist2(this.x,this.y,e.x,e.y)<rr*rr){this._explode(g);return;}
    }
  }
  _explode(g){
    this.blastRing=new ExplosionRing(this.x,this.y,this.blastRadius);
    g.burst(this.x,this.y,'#ff8800',12,[80,240],[1.5,3.5]);g.burst(this.x,this.y,'#ffcc44',5,[40,120],[1,2]);
    for(const e of g.enemies){
      if(!e.alive)continue;const rr=this.blastRadius+e.r;
      if(dist2(this.x,this.y,e.x,e.y)<rr*rr)g.hurt(e,this.damage,'#ff8800',0);
    }
  }
  draw(ctx){
    if(this.blastRing){this.blastRing.draw(ctx);return;}
    if(this.life-this.age<2&&Math.floor(this.age*8)%2===0)return; // parpadea antes de desaparecer
    const pulse=(Math.sin(this.age*6)+1)*0.5;
    ctx.beginPath();ctx.arc(this.x,this.y,this.triggerRadius,0,TAU);
    ctx.strokeStyle='rgba(255,120,0,0.15)';ctx.lineWidth=1;ctx.stroke();
    glow(ctx,`rgba(255,120,0,${0.4+pulse*0.3})`,8+pulse*6);
    ctx.beginPath();ctx.arc(this.x,this.y,this.r,0,TAU);ctx.fillStyle='#cc4400';ctx.fill();noGlow(ctx);
    ctx.strokeStyle=`rgba(255,180,0,${0.6+pulse*0.4})`;ctx.lineWidth=2;ctx.stroke();
    ctx.font='bold 10px sans-serif';ctx.fillStyle='#ffcc44';ctx.textAlign='center';ctx.fillText('!',this.x,this.y+4);
  }
}
class AniMines{
  constructor(g){this.g=g;this.level=1;this.damage=80;this.count=3;this.cooldownMs=5000;this.timer=800;this.blastRadius=90;this.mines=[];}
  update(dt){
    const g=this.g;this.timer-=dt*1000;
    if(this.timer<=0){
      this.timer=this.cooldownMs;const p=g.player;
      for(let i=0;i<this.count&&this.mines.length<24;i++){
        const a=rand(0,TAU),d=rand(60,180),pos=g.clampToArena(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,14);
        this.mines.push(new AniMine(pos.x,pos.y,this.damage,this.blastRadius));
      }
    }
    for(const m of this.mines)m.update(dt,g);compact(this.mines);
  }
  drawUnder(ctx){for(const m of this.mines)m.draw(ctx);}
  draw(){}
}

class VortexOrb{
  constructor(x,y,angle,damage,speed){
    this.x=x;this.y=y;this.vx=Math.cos(angle)*speed;this.vy=Math.sin(angle)*speed;this.damage=damage;
    this.r=10;this.alive=true;this.life=1.4;this.hit=new Set();this.rot=0;
  }
  update(dt,g){
    this.rot+=8*dt;this.x+=this.vx*dt;this.y+=this.vy*dt;this.life-=dt*0.65;
    if(this.life<=0||this.x<-40||this.x>g.W+40||this.y<-40||this.y>g.H+40){this.alive=false;return;}
    for(const e of g.enemies){
      if(!e.alive||this.hit.has(e))continue;const rr=this.r+e.r;
      if(dist2(this.x,this.y,e.x,e.y)<rr*rr){
        this.hit.add(e);
        g.hurt(e,Math.max(10,this.damage*(1-this.hit.size*0.08)),'#44ffcc',2);
      }
    }
  }
  draw(ctx){
    const a=Math.max(0,this.life/1.4);
    ctx.save();ctx.translate(this.x,this.y);ctx.rotate(this.rot);ctx.globalAlpha=a;
    glow(ctx,'rgba(0,255,200,0.7)',14);
    ctx.beginPath();ctx.arc(0,0,this.r,0,TAU);ctx.fillStyle='rgba(0,200,160,0.3)';ctx.fill();
    ctx.strokeStyle='#44ffcc';ctx.lineWidth=2;ctx.stroke();noGlow(ctx);
    ctx.fillStyle='rgba(100,255,220,0.8)';
    for(let i=0;i<4;i++){ctx.rotate(Math.PI/2);ctx.fillRect(-1,-this.r*0.7,2,this.r*0.6);}
    ctx.globalAlpha=1;ctx.restore();
  }
}
class VortexGlove{
  constructor(g){this.g=g;this.level=1;this.damage=65;this.orbCount=1;this.speed=370;this.cooldownMs=5000;this.timer=900;this.orbs=[];}
  update(dt){
    const g=this.g;this.timer-=dt*1000;
    if(this.timer<=0){
      const p=g.player,targets=g.nearestN(p.x,p.y,this.orbCount);
      if(targets.length){
        this.timer=this.cooldownMs;
        for(let i=0;i<this.orbCount;i++){
          const t=targets[i%targets.length],extra=Math.floor(i/targets.length);
          const a=Math.atan2(t.y-p.y,t.x-p.x)+(extra?(extra%2?1:-1)*Math.ceil(extra/2)*0.3:0);
          this.orbs.push(new VortexOrb(p.x,p.y,a,this.damage,this.speed));
        }
      }else this.timer=250;
    }
    for(const o of this.orbs)if(o.alive)o.update(dt,g);compact(this.orbs);
  }
  draw(ctx){for(const o of this.orbs)o.draw(ctx);}
}

class GatlingBunnyGuns{
  constructor(g){this.g=g;this.level=1;this.damage=45;this.bulletCount=6;this.spreadAngle=0.6;this.cooldownMs=5500;this.timer=900;this.bullets=[];}
  update(dt){
    const g=this.g;this.timer-=dt*1000;
    if(this.timer<=0){
      const p=g.player,t=g.nearestEnemy(p.x,p.y);
      if(t){
        this.timer=this.cooldownMs;const base=Math.atan2(t.y-p.y,t.x-p.x),n=this.bulletCount;
        for(let i=0;i<n;i++)this.bullets.push(new Bullet(p.x,p.y,base+(i/(n-1||1)-0.5)*this.spreadAngle,650,3,this.damage,0.7,'#ff7744'));
      }else this.timer=250;
    }
    for(const b of this.bullets)if(b.alive)b.update(dt,g);compact(this.bullets);
  }
  draw(ctx){drawBullets(ctx,this.bullets,'#ff7744','rgba(255,100,50,0.55)');}
}

class Tornado{
  constructor(x,y,damage,duration){
    this.x=x;this.y=y;this.damage=damage;this.duration=duration;
    this.r=50;this.alive=true;this.age=0;this.dmgTimer=0;this.dmgInterval=0.35;this.rot=0;
    const a=rand(0,TAU);this.vx=Math.cos(a)*22;this.vy=Math.sin(a)*20;
  }
  update(dt,g){
    this.age+=dt;this.rot+=4*dt;
    if(this.age>=this.duration){this.alive=false;return;}
    this.x+=this.vx*dt;this.y+=this.vy*dt;
    const top=g.topPad+this.r;
    if(this.x<this.r){this.x=this.r;this.vx=Math.abs(this.vx);}
    if(this.x>g.W-this.r){this.x=g.W-this.r;this.vx=-Math.abs(this.vx);}
    if(this.y<top){this.y=top;this.vy=Math.abs(this.vy);}
    if(this.y>g.H-this.r){this.y=g.H-this.r;this.vy=-Math.abs(this.vy);}
    const pullR=this.r*2.5;
    for(const e of g.enemies){
      if(!e.alive)continue;const d2=dist2(this.x,this.y,e.x,e.y);
      if(d2<pullR*pullR){
        const d=Math.sqrt(d2)||1,pull=60*(1-d/pullR)*(e.isElite?0.2:1);
        e.x+=(this.x-e.x)/d*pull*dt;e.y+=(this.y-e.y)/d*pull*dt;
      }
    }
    this.dmgTimer+=dt;
    if(this.dmgTimer>=this.dmgInterval){
      this.dmgTimer=0;
      for(const e of g.enemies){
        if(!e.alive)continue;const rr=this.r+e.r;
        if(dist2(this.x,this.y,e.x,e.y)<rr*rr)g.hurt(e,this.damage,'#88aaff',1);
      }
    }
  }
  draw(ctx){
    const life=1-this.age/this.duration;
    ctx.save();ctx.translate(this.x,this.y);
    for(let ring=0;ring<4;ring++){
      ctx.save();ctx.rotate(this.rot*(1+ring*0.3));
      ctx.beginPath();ctx.arc(0,0,this.r*(0.3+ring*0.22),0,TAU);
      ctx.strokeStyle=`rgba(120,160,255,${0.3+life*0.3})`;ctx.lineWidth=2;ctx.setLineDash([6+ring*3,4]);ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(0,0,8*life,0,TAU);ctx.fillStyle=`rgba(150,180,255,${life*0.8})`;ctx.fill();
    ctx.restore();
  }
}
class TornadoWeapon{
  constructor(g){this.g=g;this.level=1;this.damage=18;this.maxCount=1;this.cooldownMs=6000;this.timer=1200;this.duration=5;this.tornadoes=[];}
  update(dt){
    const g=this.g;this.timer-=dt*1000;
    if(this.timer<=0){
      this.timer=this.cooldownMs;
      if(this.tornadoes.length<this.maxCount){
        const p=g.player,a=rand(0,TAU),d=rand(80,200),pos=g.clampToArena(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,50);
        this.tornadoes.push(new Tornado(pos.x,pos.y,this.damage,this.duration));
      }
    }
    for(const t of this.tornadoes)t.update(dt,g);compact(this.tornadoes);
  }
  drawUnder(ctx){for(const t of this.tornadoes)t.draw(ctx);}
  draw(){}
}

// ══════════════════════════════════════════════════════════════
//  OrbitalStrikeEffect — efecto visual al capturar la zona
// ══════════════════════════════════════════════════════════════
class OrbitalStrikeEffect{
  constructor(W,H){
    this.W=W;this.H=H;this.alive=true;this.duration=1.2;this.age=0;this.life=1;
    this.beams=Array.from({length:8},()=>({x:rand(W*0.1,W*0.9),y:rand(0,-H*0.4),w:rand(6,18),speed:rand(800,1400),
      color:['#00ffcc','#ffffff','#00d4ff','#aaffee'][randInt(0,4)],delay:rand(0,0.3)}));
  }
  update(dt){this.age+=dt;this.life=1-this.age/this.duration;if(this.age>=this.duration)this.alive=false;}
  draw(ctx){
    const a=Math.max(0,this.life);
    ctx.globalAlpha=Math.max(0,1-this.age/0.15)*0.7;ctx.fillStyle='#fff';ctx.fillRect(-30,-30,this.W+60,this.H+60);
    for(const b of this.beams){
      if(this.age<b.delay)continue;
      const prog=Math.min(1,(this.age-b.delay)*(b.speed/this.H)),y=b.y+this.H*1.2*prog;
      ctx.globalAlpha=a*0.85;ctx.fillStyle=b.color;ctx.fillRect(b.x-b.w/2,b.y,b.w,y-b.y);
    }
    ctx.globalAlpha=Math.max(0,a*0.12);ctx.fillStyle='rgb(0,255,204)';ctx.fillRect(-30,-30,this.W+60,this.H+60);
    ctx.globalAlpha=1;
  }
}

// ══════════════════════════════════════════════════════════════
//  UPGRADE POOL
//  Cada arma tiene DOS cartas: la "nueva" (solo si NO la tienes) y la de
//  "opgradering" (solo si SÍ la tienes). Antes la carta "nueva" seguía
//  saliendo aunque ya tuvieras el arma, y elegirla no hacía nada.
// ══════════════════════════════════════════════════════════════
const MAX_WLV=8;
const WEAPON_ICONS={orb:'💎',exp:'💥',blade:'🪃',hex:'🔮',uwu:'🌸',mines:'💣',vortex:'🌪️',gatling:'🐰',tornado:'🌀'};
function giveWeapon(g,key,make){
  if(!g.w[key]){const w=make(g);w.key=key;g.w[key]=w;g.weaponList.push(w);}
  return g.w[key];
}
function weaponCards(o){
  return[
    {id:o.key,isNew:true,icon:WEAPON_ICONS[o.key],name:o.name,rarity:o.rarity,tpClass:'tp-new',desc:o.desc,
     baseText:o.baseText,bonusText:o.bonusText,
     available:g=>!g.w[o.key],
     applyBase(g){giveWeapon(g,o.key,o.make);},
     applyBonus(g){const w=giveWeapon(g,o.key,o.make);w.level++;o.bonusNew(w);}},
    {id:o.key+'-up',icon:WEAPON_ICONS[o.key],name:o.upName,rarity:o.rarity,tpClass:'tp-up',desc:o.upDesc,
     baseText:o.upBaseText,bonusText:o.upBonusText,
     available:g=>!!g.w[o.key]&&g.w[o.key].level<MAX_WLV&&(!o.upAvail||o.upAvail(g.w[o.key])),
     applyBase(g){const w=g.w[o.key];if(w){w.level++;o.up(w);}},
     applyBonus(g){const w=g.w[o.key];if(w){w.level=Math.min(MAX_WLV,w.level+2);o.upBonus(w);}}},
  ];
}
const UPGRADE_POOL=[
  {id:'proj+1',icon:'🔫',name:'Ekstra Projektil',rarity:'common',tpClass:'tp-up',
   desc:'Skyder på én ekstra fjende pr. salve',baseText:'+1 projektil',bonusText:'+2 projektiler',
   available:g=>g.player.numProjectiles<10,
   applyBase(g){g.player.numProjectiles=Math.min(10,g.player.numProjectiles+1);},
   applyBonus(g){g.player.numProjectiles=Math.min(10,g.player.numProjectiles+2);}},
  {id:'proj-spd',icon:'⚡',name:'Hurtigere Skydning',rarity:'common',tpClass:'tp-up',
   desc:'Kortere ventetid mellem dine skud',baseText:'−40 ms ventetid',bonusText:'−80 ms ventetid',
   available:g=>g.player.fireRateMs>140,
   applyBase(g){g.player.fireRateMs=Math.max(140,g.player.fireRateMs-40);},
   applyBonus(g){g.player.fireRateMs=Math.max(140,g.player.fireRateMs-80);}},
  {id:'dmg+',icon:'💪',name:'Kraftigere Skud',rarity:'common',tpClass:'tp-up',
   desc:'Dine almindelige skud gør mere skade',baseText:'+12 skade',bonusText:'+25 skade',
   available:g=>g.player.damage<220,
   applyBase(g){g.player.damage+=12;},applyBonus(g){g.player.damage+=25;}},
  {id:'speed+',icon:'👟',name:'Fart Boost',rarity:'common',tpClass:'tp-stat',
   desc:'Du bevæger dig hurtigere',baseText:'+12% fart',bonusText:'+25% fart',
   available:g=>g.player.speed<370,
   applyBase(g){g.player.speed=Math.min(370,g.player.speed*1.12);},
   applyBonus(g){g.player.speed=Math.min(370,g.player.speed*1.25);}},
  {id:'heal',icon:'❤️',name:'Nødhelbredelse',rarity:'common',tpClass:'tp-stat',
   desc:'Genopretter en del af dit helbred',baseText:'+40 HP',bonusText:'+80 HP',
   available:g=>g.player.hp<g.player.maxHp*0.8,
   applyBase(g){g.player.heal(40);},applyBonus(g){g.player.heal(80);}},
  {id:'maxhp',icon:'🛡️',name:'Forstærket Rustning',rarity:'common',tpClass:'tp-stat',
   desc:'Mere maksimalt helbred (og du bliver helet lidt)',baseText:'+25 max HP',bonusText:'+50 max HP',
   available:g=>g.player.maxHp<300,
   applyBase(g){g.player.maxHp+=25;g.player.heal(25);},applyBonus(g){g.player.maxHp+=50;g.player.heal(50);}},
  {id:'magnet',icon:'🧲',name:'XP Magnet',rarity:'common',tpClass:'tp-stat',
   desc:'XP-kugler trækkes til dig på længere afstand',baseText:'+35% rækkevidde',bonusText:'+70% rækkevidde',
   available:g=>g.magnetRadius<320,
   applyBase(g){g.magnetRadius=Math.min(320,g.magnetRadius*1.35);},
   applyBonus(g){g.magnetRadius=Math.min(320,g.magnetRadius*1.7);}},
  {id:'xp-mult',icon:'✨',name:'XP Forstærker',rarity:'common',tpClass:'tp-stat',
   desc:'Hver XP-kugle giver mere XP (maks ×2)',baseText:'XP +20%',bonusText:'XP +40%',
   available:g=>g.xpMultBase<2,
   applyBase(g){g.xpMultBase=Math.min(2,g.xpMultBase+0.2);},
   applyBonus(g){g.xpMultBase=Math.min(2,g.xpMultBase+0.4);}},

  ...weaponCards({key:'orb',name:'Orbitale Krystaller',rarity:'rare',
    desc:'Krystaller kredser om dig og skader de fjender, de rammer',
    baseText:'1 krystal',bonusText:'2 krystaller',make:g=>new OrbitalCrystals(g),
    bonusNew(w){w.count=2;},
    upName:'Krystal Opgradering',upDesc:'Flere krystaller, mere skade',
    upBaseText:'+1 krystal · +6 skade',upBonusText:'+2 krystaller · +12 skade · hurtigere',
    upAvail:w=>w.count<8,
    up(w){w.count=Math.min(8,w.count+1);w.damage+=6;},
    upBonus(w){w.count=Math.min(8,w.count+2);w.damage+=12;w.speed=Math.min(5,w.speed*1.15);w.orbitRadius=Math.min(140,w.orbitRadius+10);}}),
  ...weaponCards({key:'exp',name:'Radial Eksplosion',rarity:'epic',
    desc:'En chokbølge rundt om dig skader alle fjender tæt på',
    baseText:'Eksplosion niveau 1',bonusText:'Eksplosion niveau 2 (større + mere skade)',make:g=>new RadialExplosion(g),
    bonusNew(w){w.boost();},
    upName:'Eksplosion Opgradering',upDesc:'Oftere, større og mere skade',
    upBaseText:'Oftere · større · +30 skade',upBonusText:'Dobbelt opgradering',
    up(w){w.boost();},upBonus(w){w.boost();w.boost();}}),
  ...weaponCards({key:'blade',name:'Blade-o-rang',rarity:'rare',
    desc:'Kaster en boomerang, der rammer fjender på vej ud og hjem',
    baseText:'1 boomerang ca. hvert 4. sek.',bonusText:'Hurtigere + mere skade',make:g=>new BladeORang(g),
    bonusNew(w){w.boost();},
    upName:'Blade-o-rang Opgradering',upDesc:'Mere skade og kortere ventetid',
    upBaseText:'+25 skade · kortere ventetid',upBonusText:'+25 skade · +1 ekstra boomerang',
    up(w){w.boost();},upBonus(w){w.boost();w.extra=Math.min(3,w.extra+1);}}),
  ...weaponCards({key:'hex',name:'Guiding Hex',rarity:'rare',
    desc:'Magiske lyn rammer tilfældige fjender på skærmen',
    baseText:'3 mål ca. hvert 4. sek.',bonusText:'5 mål + mere skade',make:g=>new GuidingHex(g),
    bonusNew(w){w.targets=5;w.damage+=20;},
    upName:'Guiding Hex Opgradering',upDesc:'Rammer flere fjender med mere skade',
    upBaseText:'+1 mål · +20 skade',upBonusText:'+2 mål · +40 skade · oftere',
    up(w){w.targets=Math.min(12,w.targets+1);w.damage+=20;w.cooldownMs=Math.max(1600,w.cooldownMs-300);},
    upBonus(w){w.targets=Math.min(12,w.targets+2);w.damage+=40;w.cooldownMs=Math.max(1600,w.cooldownMs-400);}}),
  ...weaponCards({key:'uwu',name:'UwU Blasters',rarity:'common',
    desc:'Skyder en hurtig salve mod den nærmeste fjende',
    baseText:'3 skud pr. salve',bonusText:'5 skud pr. salve',make:g=>new UwUBlasters(g),
    bonusNew(w){w.bulletsPerBurst=5;},
    upName:'UwU Blasters Opgradering',upDesc:'Flere skud og mere skade',
    upBaseText:'+2 skud · +6 skade',upBonusText:'+3 skud · +10 skade · oftere',
    upAvail:w=>w.bulletsPerBurst<15,
    up(w){w.bulletsPerBurst=Math.min(15,w.bulletsPerBurst+2);w.damage+=6;},
    upBonus(w){w.bulletsPerBurst=Math.min(15,w.bulletsPerBurst+3);w.damage+=10;w.cooldownMs=Math.max(1200,w.cooldownMs-400);}}),
  ...weaponCards({key:'mines',name:'Ani-Mines',rarity:'epic',
    desc:'Lægger miner, der eksploderer, når en fjende kommer tæt på',
    baseText:'3 miner · 80 skade',bonusText:'5 miner · 110 skade',make:g=>new AniMines(g),
    bonusNew(w){w.count=5;w.damage=110;},
    upName:'Ani-Mines Opgradering',upDesc:'Flere miner og større eksplosioner',
    upBaseText:'+1 mine · +30 skade',upBonusText:'+2 miner · +50 skade · større radius',
    upAvail:w=>w.count<10,
    up(w){w.count=Math.min(10,w.count+1);w.damage+=30;},
    upBonus(w){w.count=Math.min(10,w.count+2);w.damage+=50;w.blastRadius=Math.min(150,w.blastRadius+15);}}),
  ...weaponCards({key:'vortex',name:'Vortex Glove',rarity:'epic',
    desc:'Skyder en kugle, der går igennem alle fjender på linjen',
    baseText:'1 kugle ca. hvert 5. sek.',bonusText:'2 kugler + mere skade',make:g=>new VortexGlove(g),
    bonusNew(w){w.orbCount=2;w.damage+=20;},
    upName:'Vortex Glove Opgradering',upDesc:'Flere kugler og mere skade',
    upBaseText:'+1 kugle · +25 skade',upBonusText:'+1 kugle · +50 skade · hurtigere',
    upAvail:w=>w.orbCount<6,
    up(w){w.orbCount=Math.min(6,w.orbCount+1);w.damage+=25;},
    upBonus(w){w.orbCount=Math.min(6,w.orbCount+1);w.damage+=50;w.speed=Math.min(600,w.speed*1.25);}}),
  ...weaponCards({key:'gatling',name:'Gatling Bunny-Guns',rarity:'legendary',
    desc:'Skyder en vifte af projektiler, der gør stor skade',
    baseText:'6 projektiler pr. salve',bonusText:'10 projektiler pr. salve',make:g=>new GatlingBunnyGuns(g),
    bonusNew(w){w.bulletCount=10;},
    upName:'Gatling Opgradering',upDesc:'Flere og kraftigere projektiler',
    upBaseText:'+3 projektiler · +12 skade',upBonusText:'+6 projektiler · +20 skade · bredere',
    upAvail:w=>w.bulletCount<30,
    up(w){w.bulletCount=Math.min(30,w.bulletCount+3);w.damage+=12;},
    upBonus(w){w.bulletCount=Math.min(30,w.bulletCount+6);w.damage+=20;w.spreadAngle=Math.min(1.3,w.spreadAngle+0.12);}}),
  ...weaponCards({key:'tornado',name:'Tornadoes',rarity:'legendary',
    desc:'En tornado trækker fjender ind og skader dem',
    baseText:'1 tornado',bonusText:'2 tornadoer',make:g=>new TornadoWeapon(g),
    bonusNew(w){w.maxCount=2;},
    upName:'Tornado Opgradering',upDesc:'Flere tornadoer, mere skade',
    upBaseText:'+1 tornado · +10 skade',upBonusText:'+1 tornado · +20 skade · varer længere',
    up(w){w.maxCount=Math.min(4,w.maxCount+1);w.damage+=10;},
    upBonus(w){w.maxCount=Math.min(4,w.maxCount+1);w.damage+=20;w.duration=Math.min(9,w.duration+1);}}),
];

// ══════════════════════════════════════════════════════════════
//  Player
// ══════════════════════════════════════════════════════════════
class Player{
  constructor(x,y){
    this.x=x;this.y=y;this.r=CFG.player.radius;this.speed=CFG.player.speed;
    this.hp=this.maxHp=CFG.player.maxHp;this.alive=true;
    this.numProjectiles=1;this.fireRateMs=CFG.player.fireRateMs;this.damage=CFG.player.projectileDamage;
    this.fireTimer=300;this.inv=0;this.shieldHits=0;
    this.keys={w:false,a:false,s:false,d:false};
    this.mx=0;this.my=0;this.analog=false;this.vx=0;this.vy=0;
    this.trail=[];this.pulse=0;this.angle=-Math.PI/2;
  }
  handleKey(code,down){
    const k={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',ArrowUp:'w',ArrowLeft:'a',ArrowDown:'s',ArrowRight:'d'}[code];
    if(k){this.keys[k]=down;return true;}
    return false;
  }
  clearKeys(){this.keys.w=this.keys.a=this.keys.s=this.keys.d=false;}
  // Joystick: vector con magnitud 0..1 (acelerador analógico)
  setAnalog(mx,my){this.mx=mx;this.my=my;this.analog=true;}
  clearAnalog(){this.mx=0;this.my=0;this.analog=false;}
  heal(n){this.hp=Math.min(this.maxHp,this.hp+n);}
  update(dt,b){
    let dx=0,dy=0;
    if(this.analog){dx=this.mx;dy=this.my;}
    else{
      if(this.keys.a)dx-=1;if(this.keys.d)dx+=1;if(this.keys.w)dy-=1;if(this.keys.s)dy+=1;
      if(dx&&dy){dx*=Math.SQRT1_2;dy*=Math.SQRT1_2;}
    }
    // Aceleración corta (~60 ms): se nota suave pero responde al instante
    const k=1-Math.exp(-CFG.player.accel*dt);
    this.vx+=(dx*this.speed-this.vx)*k;this.vy+=(dy*this.speed-this.vy)*k;
    this.x+=this.vx*dt;this.y+=this.vy*dt;
    if(this.x<b.l){this.x=b.l;this.vx=0;}else if(this.x>b.r){this.x=b.r;this.vx=0;}
    if(this.y<b.t){this.y=b.t;this.vy=0;}else if(this.y>b.b){this.y=b.b;this.vy=0;}
    const moving=Math.abs(this.vx)+Math.abs(this.vy)>10;
    if(moving)this.angle=Math.atan2(this.vy,this.vx);
    if(this.inv>0)this.inv-=dt*1000;
    this.pulse+=dt;
    if(moving){this.trail.push({x:this.x,y:this.y,life:1});if(this.trail.length>12)this.trail.shift();}
    let j=0;for(const t of this.trail){t.life-=dt*6;if(t.life>0)this.trail[j++]=t;}this.trail.length=j;
  }
  // true = daño recibido · 'shield' = lo paró el escudo · false = invulnerable
  takeDamage(amount){
    if(this.inv>0||!this.alive)return false;
    if(this.shieldHits>0){this.shieldHits--;this.inv=CFG.player.invincibilityMs*0.6;return'shield';}
    this.hp=Math.max(0,this.hp-amount);this.inv=CFG.player.invincibilityMs;
    if(this.hp<=0)this.alive=false;
    return true;
  }
  draw(ctx){
    const blink=this.inv>0&&Math.floor(this.inv/75)%2===0;
    if(!blink){
      ctx.fillStyle=CFG.colors.player;
      for(let i=0;i<this.trail.length;i++){
        const t=this.trail[i];ctx.globalAlpha=Math.max(0,t.life)*0.16;
        ctx.beginPath();ctx.arc(t.x,t.y,this.r*0.45*(i/this.trail.length),0,TAU);ctx.fill();
      }
      ctx.globalAlpha=1;
      const pulse=(Math.sin(this.pulse*3)+1)*0.5;
      ctx.beginPath();ctx.arc(this.x,this.y,this.r+4+pulse*3,0,TAU);
      ctx.strokeStyle=`rgba(0,212,255,${0.18+pulse*0.15})`;ctx.lineWidth=1.5;ctx.stroke();
      glow(ctx,CFG.colors.player,16);
      ctx.beginPath();ctx.arc(this.x,this.y,this.r,0,TAU);ctx.fillStyle=CFG.colors.player;ctx.fill();noGlow(ctx);
      ctx.save();ctx.translate(this.x,this.y);ctx.rotate(this.angle);
      ctx.fillStyle='rgba(255,255,255,0.85)';ctx.beginPath();
      ctx.moveTo(this.r-3,0);ctx.lineTo(this.r-9,-4);ctx.lineTo(this.r-9,4);ctx.closePath();ctx.fill();ctx.restore();
      ctx.beginPath();ctx.arc(this.x-this.r*0.28,this.y-this.r*0.3,this.r*0.3,0,TAU);
      ctx.fillStyle='rgba(255,255,255,0.42)';ctx.fill();
      if(this.shieldHits>0){
        ctx.beginPath();ctx.arc(this.x,this.y,this.r+11,0,TAU);
        ctx.strokeStyle='rgba(120,220,255,0.75)';ctx.lineWidth=2.5;ctx.setLineDash([5,4]);ctx.stroke();ctx.setLineDash([]);
      }
    }
    // Barra de vida bajo el jugador (en el móvil es lo que de verdad se mira)
    if(this.hp<this.maxHp){
      const w=36,h=4,x=this.x-w/2,y=this.y+this.r+8,pct=this.hp/this.maxHp;
      ctx.fillStyle='rgba(0,0,0,0.6)';ctx.fillRect(x-1,y-1,w+2,h+2);
      ctx.fillStyle=pct>0.5?'#39ff14':pct>0.25?'#ffaa00':'#ff2244';ctx.fillRect(x,y,w*pct,h);
    }
  }
}

// ══════════════════════════════════════════════════════════════
//  Game
// ══════════════════════════════════════════════════════════════
const $=id=>document.getElementById(id);
const isActive=()=>document.body.classList.contains('spil-active');

class Game{
  constructor(){
    this.root=$('ls-root');this.canvas=$('gameCanvas');this.ctx=this.canvas.getContext('2d');
    this.hudEl=$('ls-hud');
    this.overlay=$('level-overlay');this.draftView=$('draft-view');this.quizView=$('quiz-view');
    this.goOverlay=$('go-overlay');this.startOverlay=$('start-overlay');this.pauseOverlay=$('pause-overlay');
    this.continueBtn=$('continue-btn');this.restartBtn=$('restart-btn');this.startBtn=$('start-btn');
    this.pauseBtn=$('ls-pause-btn');
    this.capBarWrap=$('capture-bar-wrap');this.capBarFill=$('capture-bar-fill');
    this.zoneTimerBox=$('zone-timer-box');this.zoneSecsEl=$('zone-secs');this.eliteWarnEl=$('elite-warn');
    this.toastsEl=$('toasts');this.weaponsEl=$('ls-weapons');this.touchHint=$('ls-touch-hint');
    this.joyEl=$('ls-joystick');this.joyKnob=this.joyEl&&this.joyEl.querySelector('.joystick-knob');

    this.W=800;this.H=600;this.scale=1;this.dpr=1;this.dprCap=2;this.topPad=0;
    this.state='idle';     // 'idle' | 'playing' | 'over'
    this.modal=null;       // null | 'level' | 'pause'
    this._raf=0;this.lastTime=0;this._frame=this._frame.bind(this);
    this._hud={};this._els={};this.usedQs=new Set();
    this.player=null;this.enemies=[];this.w={};this.weaponList=[];this.gameTime=0;

    this.isTouch=('ontouchstart' in window)||navigator.maxTouchPoints>0;
    if(this.isTouch)document.body.classList.add('has-touch');

    this._bindInput();this._bindButtons();this._observeSize();
  }

  // ── TAMAÑO / ESCALA ───────────────────────────────────────
  _observeSize(){
    const onR=()=>this._resize();
    if(window.ResizeObserver){this._ro=new ResizeObserver(onR);this._ro.observe(this.root);}
    window.addEventListener('resize',onR);
    window.addEventListener('orientationchange',()=>setTimeout(onR,300));
    if(window.visualViewport)window.visualViewport.addEventListener('resize',onR);
  }
  _resize(force){
    const cw=this.root.clientWidth,ch=this.root.clientHeight;
    if(!cw||!ch)return;   // vista oculta: no tocar nada
    const dpr=Math.min(window.devicePixelRatio||1,this.dprCap);
    if(!force&&cw===this._cw&&ch===this._ch&&dpr===this.dpr)return;
    this._cw=cw;this._ch=ch;this.dpr=dpr;
    const short=Math.min(cw,ch),long=Math.max(cw,ch),logical=clamp(short,CFG.view.minShort,CFG.view.maxShort);
    // En un móvil en horizontal el campo sería larguísimo y todo diminuto:
    // el lado largo no pasa de 2× el corto (y así se ve más grande)
    this.scale=Math.max(short/logical,long/(logical*CFG.view.maxAspect));
    this.W=cw/this.scale;this.H=ch/this.scale;
    this.canvas.width=Math.round(cw*dpr);this.canvas.height=Math.round(ch*dpr);
    VIEW.S=dpr*this.scale;VIEW.ox=VIEW.oy=0;
    this._gridCanvas=null;
    this._measureHud();
    if(this.player){const b=this._bounds();this.player.x=clamp(this.player.x,b.l,b.r);this.player.y=clamp(this.player.y,b.t,b.b);}
    if(this.state==='idle')this._idleDraw();else this._draw();
  }
  _measureHud(){
    const rr=this.root.getBoundingClientRect(),hb=this.hudEl.getBoundingClientRect();
    const px=Math.max(0,hb.bottom-rr.top);
    this.topPad=Math.min(this.H*0.3,px/this.scale+4);
    this.root.style.setProperty('--ls-top',Math.round(px+8)+'px');
  }
  _bounds(){const r=this.player?this.player.r:15;return{l:r,r:this.W-r,t:this.topPad+r,b:this.H-r};}
  clampToArena(x,y,m){return{x:clamp(x,m,this.W-m),y:clamp(y,this.topPad+m,this.H-m)};}
  onScreen(e){return e.x>-10&&e.x<this.W+10&&e.y>-10&&e.y<this.H+10;}

  // ── CICLO DE VIDA ─────────────────────────────────────────
  // Al entrar en la vista: pantalla de START limpia.
  prepare(){
    lockZoom();
    this._loopStop();
    this.state='idle';this._closeAllOverlays();
    this.startOverlay.style.display='';
    document.body.classList.remove('ls-playing');
    this._joyRelease();if(this.player)this.player.clearKeys();
    this._resize(true);this._idleDraw();
  }
  // Al salir de la vista
  halt(){
    unlockZoom();
    this._loopStop();
    this.state='idle';this._closeAllOverlays();
    document.body.classList.remove('ls-playing');
    this._joyRelease();if(this.player)this.player.clearKeys();
  }
  start(){
    this._closeAllOverlays();
    this.startOverlay.style.display='none';
    this._resize(true);
    this.init();
    this.state='playing';
    document.body.classList.add('ls-playing');
    this._measureHud();
    if(this.isTouch&&this.touchHint){
      this.touchHint.classList.add('vis');clearTimeout(this._hintT);
      this._hintT=setTimeout(()=>this.touchHint.classList.remove('vis'),5000);
    }
    this._loopStart();
  }
  init(){
    this.player=new Player(this.W/2,(this.topPad+this.H)/2);
    this.enemies=[];this.projectiles=[];this.xpOrbs=[];this.hearts=[];this.particles=[];this.dmgNums=[];
    this.chests=[];this.captureZones=[];this.strikeEffects=[];this.orphanedLasers=[];
    this.w={};this.weaponList=[];
    this.magnetRadius=CFG.xp.magnetRadius;this.xpMultBase=1;this.xpBoostT=0;
    this.spawnAcc=0.4;this.waveTimer=0;
    this.zoneSpawnTimer=CFG.capture.spawnIntervalSec*1000;this.eliteSpawnTimer=CFG.elite.firstAtMs;
    this.kills=0;this.eliteKills=0;this.level=1;this.wave=1;this.gameTime=0;
    this.currentXP=0;this.xpPerLevel=xpForLevel(1);this.pendingLevelUp=false;this.nextLevelAt=0;
    this.correctAnswers=0;this.comboCount=0;
    this.flashAlpha=0;this.flashColor='rgba(255,34,68,0.2)';this.shakeT=0;
    this.chosenUpgrade=null;this.currentQ=null;this.qAnswered=false;this.qCorrect=false;
    this.usedQs.clear();this._hud={};this._weaponSig=null;
    this.toastsEl.innerHTML='';
    this.capBarWrap._disp=null;this._show(this.capBarWrap,'none');
    this.zoneTimerBox.classList.remove('vis');this.eliteWarnEl.classList.remove('vis');
    this._renderWeapons();this._updateHUD();
  }
  _closeAllOverlays(){
    this.modal=null;
    for(const el of [this.overlay,this.goOverlay,this.pauseOverlay])if(el)el.classList.remove('active');
  }

  // ── BUCLE ─────────────────────────────────────────────────
  // Un solo requestAnimationFrame vivo como máximo (antes, START dos veces
  // seguidas o salir/entrar rápido dejaba dos bucles pintando a la vez).
  _loopStart(){cancelAnimationFrame(this._raf);this.lastTime=performance.now();this._raf=requestAnimationFrame(this._frame);}
  _loopStop(){cancelAnimationFrame(this._raf);this._raf=0;}
  _frame(ts){
    this._raf=requestAnimationFrame(this._frame);
    let dt=(ts-this.lastTime)/1000;this.lastTime=ts;
    if(!(dt>0))return;if(dt>0.05)dt=0.05;
    if(this.state!=='playing'||this.modal)return;
    this._perfSample(dt);
    this._update(dt);
    this._draw();
  }
  // Si el móvil no llega a ~42 fps, apaga los brillos y baja la resolución.
  _perfSample(dt){
    if(this._lowFx)return;
    this._pf=(this._pf||0)+1;this._pt=(this._pt||0)+dt;
    if(this._pf>=150){
      const avg=this._pt/this._pf;this._pf=0;this._pt=0;
      if(avg>1/42){this._lowFx=true;FX.glow=false;this.dprCap=1;this._resize(true);}
    }
  }

  // ── UPDATE ────────────────────────────────────────────────
  _update(dt){
    const p=this.player;
    this.gameTime+=dt;
    if(this.gameTime>=CFG.session.seconds){this._gameOver('time');return;}
    p.update(dt,this._bounds());
    if(this.xpBoostT>0)this.xpBoostT=Math.max(0,this.xpBoostT-dt);
    if(this.shakeT>0)this.shakeT=Math.max(0,this.shakeT-dt);

    // Oleadas
    this.waveTimer+=dt*1000;
    if(this.waveTimer>=CFG.wave.durationMs){
      this.waveTimer-=CFG.wave.durationMs;this.wave++;
      this._toast(`Bølge ${this.wave}!`,'info');
      if(this.wave%4===0)this._spawnElite();
    }
    // Élites por tiempo
    this.eliteSpawnTimer-=dt*1000;
    if(this.eliteSpawnTimer<=0){
      this.eliteSpawnTimer=Math.max(18000,34000-(this.wave-1)*1200);
      if(this.wave>=CFG.elite.minWave)this._spawnElite();
    }
    // Zona de captura
    this.zoneSpawnTimer-=dt*1000;
    if(this.zoneSpawnTimer<=0){this.zoneSpawnTimer=CFG.capture.spawnIntervalSec*1000;this._spawnCaptureZone();}
    // Enemigos normales (ritmo continuo)
    const wn=this.wave-1+this.waveTimer/CFG.wave.durationMs,E=CFG.enemy;
    this.spawnAcc+=(E.spawnBase+E.spawnLin*wn+E.spawnQuad*wn*wn)*dt;
    while(this.spawnAcc>=1){this.spawnAcc-=1;this._spawnEnemy();}

    this._playerFire(dt);
    for(const w of this.weaponList)w.update(dt);
    this._updateEnemies(dt);
    this._updateProjectiles(dt);
    this._updatePickups(dt);
    this._updateZones(dt);

    for(const s of this.strikeEffects)s.update(dt);
    for(const l of this.orphanedLasers){
      l.update(dt);
      if(l.shouldDealDamage()&&l.hitsPoint(p.x,p.y,p.r+8)){l.markDamageDealt();this._hurtPlayer(l.damage,'laser');}
    }
    for(const q of this.particles)q.update(dt);
    for(const d of this.dmgNums)d.update(dt);
    if(this.flashAlpha>0)this.flashAlpha=Math.max(0,this.flashAlpha-dt*2.5);

    // Purga SIEMPRE, pase lo que pase en el frame
    compact(this.enemies);compact(this.projectiles);compact(this.xpOrbs);compact(this.hearts);
    compact(this.particles);compact(this.dmgNums);compact(this.chests);compact(this.captureZones);
    compact(this.strikeEffects);compact(this.orphanedLasers);

    // Subida de nivel: como mucho una cada 5 s de juego (si recoges un montón
    // de bolas de golpe, la barra se queda llena y espera; ya no salen 5 seguidas)
    if(!this.pendingLevelUp&&this.currentXP>=this.xpPerLevel){
      if(this.gameTime>=this.nextLevelAt){this.currentXP-=this.xpPerLevel;this.pendingLevelUp=true;}
      else this.currentXP=Math.min(this.currentXP,this.xpPerLevel*1.5);
    }
    this._updateHUD();
    if(!p.alive){this._gameOver('death');return;}
    if(this.pendingLevelUp)this._levelUp();
  }

  _playerFire(dt){
    const p=this.player;p.fireTimer-=dt*1000;
    if(p.fireTimer>0)return;
    const targets=this.nearestN(p.x,p.y,p.numProjectiles);
    if(!targets.length){p.fireTimer=0;return;}
    p.fireTimer=p.fireRateMs;
    const spd=CFG.player.projectileSpeed;
    for(let i=0;i<p.numProjectiles;i++){
      const t=targets[i%targets.length],rep=Math.floor(i/targets.length);
      // Apunta un poco por delante (el enemigo viene hacia ti)
      const dx=t.x-p.x,dy=t.y-p.y,d=Math.hypot(dx,dy)||1,lead=Math.min(0.6,d/spd)*t.speed;
      const ax=t.x-dx/d*lead,ay=t.y-dy/d*lead;
      const a=Math.atan2(ay-p.y,ax-p.x)+(rep?(rep%2?1:-1)*Math.ceil(rep/2)*0.14:0);
      this.projectiles.push(new Projectile(p.x,p.y,a,p.damage));
    }
  }

  // Enemigos vivos y cerca de la pantalla, del más cercano al más lejano
  nearestN(x,y,n){
    const arr=this._tmpArr||(this._tmpArr=[]);arr.length=0;
    for(const e of this.enemies){
      if(!e.alive||e.x<-40||e.x>this.W+40||e.y<-40||e.y>this.H+40)continue;
      e._d=dist2(x,y,e.x,e.y);arr.push(e);
    }
    arr.sort((a,b)=>a._d-b._d);
    return arr.slice(0,n);
  }
  nearestEnemy(x,y){
    let best=null,bd=Infinity;
    for(const e of this.enemies){
      if(!e.alive||e.x<-40||e.x>this.W+40||e.y<-40||e.y>this.H+40)continue;
      const d=dist2(x,y,e.x,e.y);if(d<bd){bd=d;best=e;}
    }
    return best;
  }

  _updateEnemies(dt){
    const p=this.player;
    this._separate();
    for(const e of this.enemies){
      if(!e.alive)continue;
      if(e.isElite){
        e.update(dt,p,this);
        const ld=e.checkLaserHit(p);
        if(ld>0)this._hurtPlayer(ld,'laser');
      }else e.update(dt,p);
      const rr=p.r+e.r*0.85;
      if(dist2(p.x,p.y,e.x,e.y)<rr*rr)this._hurtPlayer(e.damage,'contact');
    }
  }
  // Los enemigos se empujan entre sí (antes se apilaban todos en un punto).
  // Rejilla espacial: cada enemigo solo mira las 9 celdas de alrededor.
  _separate(){
    const cs=56,grid=this._sepGrid||(this._sepGrid=new Map()),used=this._sepUsed||(this._sepUsed=[]);
    for(const c of used)c.length=0;used.length=0;
    const E=this.enemies;
    for(const e of E){
      if(!e.alive)continue;
      e._gx=Math.floor(e.x/cs);e._gy=Math.floor(e.y/cs);
      const k=(e._gx+500)*2000+(e._gy+500);let c=grid.get(k);
      if(!c){c=[];grid.set(k,c);}
      if(!c.length)used.push(c);c.push(e);
    }
    for(const e of E){
      if(!e.alive||e.isElite)continue;
      for(let gx=e._gx-1;gx<=e._gx+1;gx++)for(let gy=e._gy-1;gy<=e._gy+1;gy++){
        const c=grid.get((gx+500)*2000+(gy+500));if(!c)continue;
        for(const o of c){
          if(o===e)continue;
          const dx=e.x-o.x,dy=e.y-o.y,min=e.r+o.r,d2=dx*dx+dy*dy;
          if(d2>=min*min)continue;
          if(d2<0.01){e.x+=rand(-1,1);e.y+=rand(-1,1);continue;}
          const d=Math.sqrt(d2),push=(min-d)*(o.isElite?0.9:0.35)/d;
          e.x+=dx*push;e.y+=dy*push;
        }
      }
    }
  }

  _updateProjectiles(dt){
    for(const pr of this.projectiles){
      if(!pr.alive)continue;
      pr.update(dt,this.W,this.H);
      if(!pr.alive)continue;
      for(const e of this.enemies){
        if(!e.alive)continue;
        if(segCircle(pr.px,pr.py,pr.x,pr.y,e.x,e.y,e.r+pr.r)){
          pr.alive=false;
          e.knock(pr.vx/pr.speed,pr.vy/pr.speed,150);
          this.hurt(e,pr.damage,e.isElite?'#ff9940':'#ff6688',2);
          break;
        }
      }
    }
  }

  _updatePickups(dt){
    const p=this.player,mr=this.magnetRadius;
    for(const o of this.xpOrbs){
      if(!o.alive)continue;
      o.update(dt,p,mr);
      const cr=p.r+o.r+4;
      if(dist2(p.x,p.y,o.x,o.y)<cr*cr){o.alive=false;this._gainXp(o.value);}
    }
    for(const h of this.hearts){
      if(!h.alive)continue;h.update(dt);
      const cr=p.r+h.r+4;
      if(h.alive&&dist2(p.x,p.y,h.x,h.y)<cr*cr){
        h.alive=false;p.heal(20);
        this.dmgNums.push(Object.assign(new DamageNumber(p.x,p.y-p.r-6,0,'#39ff14'),{text:'+20 HP'}));
      }
    }
    for(const c of this.chests){
      if(!c.alive)continue;c.update(dt);
      const cr=p.r+c.r;
      if(dist2(p.x,p.y,c.x,c.y)<cr*cr){c.alive=false;this._openChest();}
    }
  }
  _gainXp(v){
    const mult=Math.min(2.5,this.xpMultBase+(this.xpBoostT>0?0.5:0));
    this.currentXP+=v*mult;
  }

  _updateZones(dt){
    const p=this.player;let active=null;
    for(const z of this.captureZones){
      const res=z.update(dt,p);
      if(res==='captured'){z.alive=false;this._orbitalStrike(z.x,z.y);continue;}
      if(z.captureProgress>0)active=z;
    }
    if(active){
      this._show(this.capBarWrap,'flex');
      const w=Math.round(active.captureProgress*100)+'%';
      if(this._hud.cap!==w){this._hud.cap=w;this.capBarFill.style.width=w;}
    }else this._show(this.capBarWrap,'none');
    const secs=Math.ceil(this.zoneSpawnTimer/1000);
    const showTimer=secs<=10&&this.captureZones.length===0;
    if(this._hud.zt!==showTimer){this._hud.zt=showTimer;this.zoneTimerBox.classList.toggle('vis',showTimer);}
    if(showTimer)this._set(this.zoneSecsEl,'zs',secs);
  }
  _show(el,display){if(el._disp!==display){el._disp=display;el.style.display=display;}}

  // ── DAÑO ──────────────────────────────────────────────────
  hurt(e,dmg,color,parts){
    if(!e.alive)return false;
    dmg=Math.round(dmg);
    const died=e.hit(dmg);
    if(this.dmgNums.length<CFG.fx.maxDmgNums)this.dmgNums.push(new DamageNumber(e.x,e.y-e.r,dmg,color));
    if(parts)this.burst(e.x,e.y,color,parts,[40,130],[1,2.5]);
    if(died)this._onEnemyDeath(e);
    return died;
  }
  burst(x,y,color,n,speed,size){
    n=Math.min(n,CFG.fx.maxParticles-this.particles.length);
    for(let i=0;i<n;i++)this.particles.push(new Particle(x,y,color,speed,size));
  }
  _hurtPlayer(amount,src){
    const res=this.player.takeDamage(amount);
    if(res===true){
      this.flashAlpha=src==='laser'?0.55:0.35;
      this.flashColor=src==='laser'?'rgba(255,50,50,0.24)':'rgba(255,34,68,0.2)';
      this.shakeT=0.18;
      this._repel(95,330);
      if(src==='laser')this._toast(`☠️ Laser! −${amount} HP`,'bad');
    }else if(res==='shield'){
      this._repel(95,330);this._toast(`🛡 Skjold! (${this.player.shieldHits} tilbage)`,'info');
    }
  }
  // Al recibir un golpe, los enemigos cercanos salen despedidos: te da
  // un respiro en vez de morir encerrado en medio segundo.
  _repel(radius,force){
    const p=this.player;
    for(const e of this.enemies){
      if(!e.alive||e.isElite)continue;
      const d2=dist2(p.x,p.y,e.x,e.y);
      if(d2<radius*radius){const d=Math.sqrt(d2)||1;e.knock((e.x-p.x)/d,(e.y-p.y)/d,force);}
    }
  }

  // ── DRAW ──────────────────────────────────────────────────
  _draw(){
    const ctx=this.ctx,W=this.W,H=this.H;
    VIEW.ox=VIEW.oy=0;
    if(this.shakeT>0){const a=this.shakeT*24*VIEW.S;VIEW.ox=rand(-a,a);VIEW.oy=rand(-a,a);}
    baseTransform(ctx);
    ctx.globalAlpha=1;
    ctx.fillStyle=CFG.colors.bg;ctx.fillRect(-30,-30,W+60,H+60);
    this._drawGrid();
    if(!this.player)return;

    for(const z of this.captureZones)z.draw(ctx);
    for(const w of this.weaponList)if(w.drawUnder)w.drawUnder(ctx);

    for(const q of this.particles)q.draw(ctx);
    ctx.globalAlpha=1;

    // XP + corazones (sprites)
    for(const o of this.xpOrbs)drawSprite(ctx,orbSprite(o.tier),o.x,o.y+Math.sin(this.gameTime*4+o.bob)*2,0);
    if(this.hearts.length){
      const hs=heartSprite();
      for(const h of this.hearts){
        if(h.life-h.age<4&&Math.floor(h.age*6)%2===0)continue;
        drawSprite(ctx,hs,h.x,h.y+Math.sin(h.age*3)*2,0);
      }
    }
    baseTransform(ctx);
    for(const c of this.chests)c.draw(ctx);

    // Enemigos normales (sprites) + barras de vida
    for(const e of this.enemies){if(!e.isElite)drawSprite(ctx,enemySprite(e.type,e.flashTimer>0),e.x,e.y,e.angle);}
    baseTransform(ctx);
    for(const e of this.enemies){
      if(e.isElite||e.hp>=e.maxHp)continue;
      const bw=e.r*2,bx=e.x-e.r,by=e.y-e.r-8;
      ctx.fillStyle='rgba(0,0,0,0.55)';ctx.fillRect(bx,by,bw,3);
      ctx.fillStyle='#39ff14';ctx.fillRect(bx,by,bw*Math.max(0,e.hp/e.maxHp),3);
    }
    for(const e of this.enemies)if(e.isElite)e.draw(ctx);

    for(const w of this.weaponList)w.draw(ctx);
    baseTransform(ctx);

    // Proyectiles del jugador: estela + cabeza
    if(this.projectiles.length){
      ctx.strokeStyle='rgba(136,221,255,0.35)';ctx.lineWidth=3;ctx.beginPath();
      for(const pr of this.projectiles){ctx.moveTo(pr.x-pr.vx*0.035,pr.y-pr.vy*0.035);ctx.lineTo(pr.x,pr.y);}
      ctx.stroke();
      const ps=projSprite();
      for(const pr of this.projectiles)drawSprite(ctx,ps,pr.x,pr.y,0);
      baseTransform(ctx);
    }

    this.player.draw(ctx);

    // Números de daño (una sola fuente para todos)
    if(this.dmgNums.length){
      ctx.font='bold 13px "Share Tech Mono",monospace';ctx.textAlign='center';
      for(const d of this.dmgNums){ctx.globalAlpha=Math.max(0,d.life);ctx.fillStyle=d.color;ctx.fillText(d.text,d.x,d.y);}
      ctx.globalAlpha=1;
    }
    for(const l of this.orphanedLasers)l.draw(ctx);
    for(const s of this.strikeEffects)s.draw(ctx);
    noGlow(ctx);
    if(this.flashAlpha>0){
      ctx.globalAlpha=this.flashAlpha;ctx.fillStyle=this.flashColor;ctx.fillRect(-30,-30,W+60,H+60);ctx.globalAlpha=1;
    }
  }
  _drawGrid(){
    if(!this._gridCanvas){
      const off=document.createElement('canvas');
      off.width=Math.max(1,Math.round(this.W*VIEW.S));off.height=Math.max(1,Math.round(this.H*VIEW.S));
      const c=off.getContext('2d');c.setTransform(VIEW.S,0,0,VIEW.S,0,0);
      c.strokeStyle=CFG.colors.grid;c.lineWidth=1;const s=55;c.beginPath();
      for(let x=0;x<this.W;x+=s){c.moveTo(x,0);c.lineTo(x,this.H);}
      for(let y=0;y<this.H;y+=s){c.moveTo(0,y);c.lineTo(this.W,y);}
      c.stroke();this._gridCanvas=off;
    }
    this.ctx.drawImage(this._gridCanvas,0,0,this.W,this.H);
  }
  _idleDraw(){
    VIEW.ox=VIEW.oy=0;baseTransform(this.ctx);
    this.ctx.fillStyle=CFG.colors.bg;this.ctx.fillRect(-30,-30,this.W+60,this.H+60);this._drawGrid();
  }

  // ── SPAWN ─────────────────────────────────────────────────
  _spawnEnemy(){
    if(this.enemies.length>=CFG.enemy.maxAlive)return;
    const W=this.W,H=this.H,p=this.player,pad=26,safe=CFG.enemy.safeSpawnDist;
    let x=0,y=0;
    // Nunca aparecen pegados al jugador
    for(let t=0;t<8;t++){
      const side=randInt(0,4);
      if(side===0){x=rand(0,W);y=-pad;}else if(side===1){x=W+pad;y=rand(0,H);}
      else if(side===2){x=rand(0,W);y=H+pad;}else{x=-pad;y=rand(0,H);}
      if(dist2(x,y,p.x,p.y)>=safe*safe)break;
    }
    let type='grunt';const r=Math.random();
    if(this.wave>=6){type=r<0.12?'tank':r<0.34?'runner':'grunt';}
    else if(this.wave>=3){type=r<0.2?'runner':'grunt';}
    this.enemies.push(new Enemy(x,y,this.wave,type));
  }
  _spawnElite(){
    let alive=0;for(const e of this.enemies)if(e.isElite&&e.alive)alive++;
    if(alive>=CFG.elite.maxAlive)return;
    const W=this.W,H=this.H,pad=60,side=randInt(0,4);let x,y;
    if(side===0){x=rand(W*0.2,W*0.8);y=-pad;}else if(side===1){x=W+pad;y=rand(H*0.3,H*0.8);}
    else if(side===2){x=rand(W*0.2,W*0.8);y=H+pad;}else{x=-pad;y=rand(H*0.3,H*0.8);}
    let tier=1;const wv=this.wave;
    if(wv>=10){const r=Math.random();tier=r<0.25?3:r<0.65?2:1;}
    else if(wv>=5){tier=Math.random()<0.5?2:1;}
    this.enemies.push(new EliteEnemy(x,y,wv,tier));
    const el=this.eliteWarnEl;el.classList.remove('vis');void el.offsetWidth;el.classList.add('vis');
    clearTimeout(this._ewT);this._ewT=setTimeout(()=>el.classList.remove('vis'),4000);
    this._toast(`${['','🟠 VAGT','🟣 KAPTAJN','🟡 HERRE'][tier]} er på vej! Pas på laseren!`,'elite');
  }

  // ── MUERTE DE ENEMIGOS ────────────────────────────────────
  _onEnemyDeath(e){
    if(e._deathHandled)return;
    e._deathHandled=true;this.kills++;
    if(e.isElite){
      this.eliteKills++;
      if(e.activeLasers.length)this.orphanedLasers.push(...e.activeLasers);
      this.burst(e.x,e.y,e.color,20,[60,220],[1.5,4]);this.burst(e.x,e.y,'#ffcc44',8,[80,200],[1.5,3.5]);
      for(let i=0;i<e.xpOrbs;i++)this._dropXp(e.x+rand(-40,40),e.y+rand(-40,40),CFG.enemy.xpValue*3);
      this.chests.push(new Chest(e.x,e.y));
      if(Math.random()<0.5)this.hearts.push(new Heart(e.x+rand(-30,30),e.y+rand(-30,30)));
      const buffs=e.getDeathBuffs();
      for(const b of buffs)b.apply(this);
      this._banner({badge:`${['','🟠','🟣','🟡'][e.tier]} ${e.label} BESEJRET`,color:e.color,
        items:buffs.map(b=>({icon:b.icon,name:b.name,desc:b.desc}))});
    }else{
      this.burst(e.x,e.y,ENEMY_TYPES[e.type].color,6,[60,200],[1.5,3.5]);
      this._dropXp(e.x,e.y,e.xp);
      if(Math.random()<0.012&&this.hearts.length<3)this.hearts.push(new Heart(e.x,e.y));
    }
  }
  // Si ya hay muchas bolas, la XP se suma a una existente (más grande)
  _dropXp(x,y,v){
    if(this.xpOrbs.length>=CFG.xp.maxOrbs){this.xpOrbs[randInt(0,this.xpOrbs.length)].add(v);return;}
    this.xpOrbs.push(new XpOrb(x,y,v));
  }

  // Cofre: mejora aleatoria (versión bonus). Ya NO para el juego.
  _openChest(){
    const pool=UPGRADE_POOL.filter(u=>u.available(this));
    if(!pool.length){this.player.heal(40);this._toast('📦 Kiste: +40 HP','gold');return;}
    const upg=pool[randInt(0,pool.length)];
    upg.applyBonus(this);
    this._renderWeapons();
    this._banner({badge:'📦 KISTE ÅBNET',color:'#ffd700',items:[{icon:upg.icon,name:upg.name,desc:upg.bonusText}]});
  }

  _spawnCaptureZone(){
    if(this.captureZones.length)return;
    const W=this.W,H=this.H,m=CFG.capture.marginPct,r=CFG.capture.radius,p=this.player;
    const x0=W*m+r,x1=Math.max(x0,W*(1-m)-r),y0=this.topPad+r+10,y1=Math.max(y0,H*(1-m)-r);
    let x=0,y=0;
    for(let t=0;t<8;t++){x=rand(x0,x1);y=rand(y0,y1);if(dist2(x,y,p.x,p.y)>160*160)break;}
    this.captureZones.push(new CaptureZone(x,y));
    this._toast('🌀 Fangzone! Stå inde i cirklen i 4 sekunder','teal');
  }
  _orbitalStrike(zx,zy){
    let cleared=0,xp=0;
    for(const e of this.enemies){
      if(e.isElite||!e.alive)continue;
      e.alive=false;e._deathHandled=true;cleared++;this.kills++;xp+=e.xp;
      if(cleared<=40)this.burst(e.x,e.y,'#00ffcc',4,[60,180],[1.5,3]);
    }
    // La XP llega en pocas bolas grandes (antes: una por enemigo → cadena de niveles)
    const total=Math.min(xp,this.xpPerLevel*0.7);
    if(total>0){
      const n=Math.min(6,Math.max(1,Math.ceil(total/40)));
      for(let i=0;i<n;i++){const a=i/n*TAU;this._dropXp(zx+Math.cos(a)*30,zy+Math.sin(a)*30,total/n);}
    }
    this.strikeEffects.push(new OrbitalStrikeEffect(this.W,this.H));
    this.flashAlpha=0.6;this.flashColor='rgba(0,255,204,0.18)';
    this._toast(`☄️ ORBITAL STRIKE! ${cleared} fjender elimineret!`,'teal');
  }

  // ── MODALES ───────────────────────────────────────────────
  _openModal(name){
    this.modal=name;this._modalAt=performance.now();
    this._joyRelease();if(this.player)this.player.clearKeys();
  }
  _closeModal(){this.modal=null;this.lastTime=performance.now();}
  _pause(){
    if(this.state!=='playing'||this.modal||!this.pauseOverlay)return;
    this.pauseOverlay.classList.add('active');this._openModal('pause');
  }
  _resume(){
    if(this.modal!=='pause')return;
    this.pauseOverlay.classList.remove('active');this._closeModal();
  }

  // ── LEVEL UP — PASO A: elegir carta ───────────────────────
  _levelUp(){
    this.pendingLevelUp=false;this.nextLevelAt=this.gameTime+CFG.xp.minLevelGapSec;
    this.level++;this.xpPerLevel=xpForLevel(this.level);
    // Como mucho medio nivel de XP "sobrante": así no encadenas 5 ventanas seguidas
    this.currentXP=Math.min(this.currentXP,this.xpPerLevel*0.5);
    for(const e of this.enemies)if(e.isElite)e.scaleWithLevel(this.level);
    const options=this._pickUpgrades(3);
    if(!options.length){this.player.heal(30);this._toast('⭐ Alt er på maks! +30 HP','gold');this._updateHUD();return;}

    $('lv-badge').textContent=`NIVEAU ${this.level}`;
    const cardsEl=$('draft-cards');cardsEl.innerHTML='';
    const rarityLabels={common:'Opgradering',rare:'Sjælden',epic:'Episk',legendary:'✦ Legendarisk'};
    options.forEach((upg,i)=>{
      const card=document.createElement('button');
      card.type='button';card.className=`dcard rarity-${upg.rarity||'common'}`;
      const tp=upg.isNew?'tp-new':(upg.tpClass||'tp-up');
      card.innerHTML=`
        <span class="dcard-key">${i+1}</span>
        <span class="dcard-type-pill ${tp}">${upg.isNew?'NY':(rarityLabels[upg.rarity]||'Opgradering')}</span>
        <span class="dcard-icon">${upg.icon}</span>
        <span class="dcard-name">${upg.name}</span>
        <span class="dcard-desc">${upg.desc}</span>
        <span class="dcard-base">Forkert svar: ${upg.baseText}</span>
        <span class="dcard-bonus">✓ Rigtigt svar: ${upg.bonusText}</span>`;
      card.addEventListener('click',()=>this._selectUpgrade(upg));
      cardsEl.appendChild(card);
    });
    this._draftOptions=options;
    this.draftView.style.display='block';this.quizView.style.display='none';
    this.draftPhase='draft';
    this.overlay.classList.add('active');
    this.overlay.querySelector('.ls-panel').scrollTop=0;
    this._openModal('level');
  }
  _pickUpgrades(count){
    const pool=UPGRADE_POOL.filter(u=>u.available(this));
    const weighted=[];
    for(const u of pool){
      let w=u.rarity==='legendary'?1:u.rarity==='epic'?2:u.rarity==='rare'?3:4;
      if(u.id.endsWith('-up'))w+=1;   // mejorar lo que ya tienes sale algo más
      for(let i=0;i<w;i++)weighted.push(u);
    }
    shuffle(weighted);
    const seen=new Set(),out=[];
    for(const u of weighted){if(!seen.has(u.id)){seen.add(u.id);out.push(u);if(out.length>=count)break;}}
    return out;
  }

  // ── LEVEL UP — PASO B: pregunta ───────────────────────────
  _selectUpgrade(upg){
    // Evita elegir sin querer al tocar la pantalla justo cuando sale la ventana
    if(this.modal!=='level'||this.draftPhase!=='draft'||performance.now()-this._modalAt<450)return;
    this.chosenUpgrade=upg;this.draftPhase='quiz';this.qAnswered=false;this.qCorrect=false;this._quizAt=performance.now();
    $('chosen-icon').textContent=upg.icon;
    $('chosen-name').textContent=upg.name;
    $('chosen-bonus-txt').textContent=`Rigtigt: ${upg.bonusText} · Forkert: ${upg.baseText}`;
    const banner=$('result-banner');banner.textContent='';banner.style.color='';
    const prev=$('reward-preview');prev.innerHTML='';prev.classList.remove('vis');
    this.continueBtn.classList.remove('active');

    const q=this.currentQ=this._pickQuestion();
    const catMap={'translate-to-es':'Dansk → Spansk','translate-to-da':'Spansk → Dansk','fill-blank':'Udfyld','meaning':'Hvad betyder'};
    $('q-pill').textContent=catMap[q.type]?`${q.category} · ${catMap[q.type]}`:q.category;
    $('question-text').innerHTML=q.q;
    const hint=$('q-hint');
    if(q.hint){hint.textContent=`💡 Tip: ${q.hint}`;hint.style.display='block';}else hint.style.display='none';

    const grid=$('answers-grid');grid.innerHTML='';
    const idx=shuffle(q.answers.map((_,i)=>i)),correctNew=idx.indexOf(q.correct);
    idx.forEach((orig,n)=>{
      const btn=document.createElement('button');btn.type='button';btn.className='abtn';
      btn.innerHTML=`<span class="al">${String.fromCharCode(65+n)}.</span><span>${q.answers[orig]}</span>`;
      btn.addEventListener('click',()=>this._onAnswer(orig===q.correct,btn,correctNew,grid));
      grid.appendChild(btn);
    });
    $('ps-level').textContent=this.level;
    $('ps-correct').textContent=this.correctAnswers;
    $('ps-combo').textContent=`×${this.comboCount}`;
    this.draftView.style.display='none';this.quizView.style.display='block';
    this.overlay.querySelector('.ls-panel').scrollTop=0;
  }
  _pickQuestion(){
    let pool=QUESTIONS.filter((_,i)=>!this.usedQs.has(i));
    if(!pool.length){this.usedQs.clear();pool=QUESTIONS;}
    const q=pool[randInt(0,pool.length)];
    this.usedQs.add(QUESTIONS.indexOf(q));return q;
  }

  // ── LEVEL UP — PASO C: resultado ──────────────────────────
  _onAnswer(isCorrect,btn,correctNew,grid){
    if(this.qAnswered||performance.now()-this._quizAt<300)return;
    this.qAnswered=true;
    const btns=grid.querySelectorAll('.abtn');
    btns.forEach(b=>b.disabled=true);
    if(btns[correctNew])btns[correctNew].classList.add('correct');
    const banner=$('result-banner'),upg=this.chosenUpgrade;
    if(isCorrect){
      this.qCorrect=true;this.correctAnswers++;this.comboCount++;
      banner.textContent='✓ KORREKT! Du får bonus-versionen!';banner.style.color='#39ff14';
    }else{
      btn.classList.add('wrong');this.comboCount=0;
      banner.textContent='✗ FORKERT — du får basis-versionen';banner.style.color='#ff2244';
    }
    this._showRewardCards(upg,isCorrect);
    this.continueBtn.classList.add('active');this._contAt=performance.now();
    requestAnimationFrame(()=>{try{this.continueBtn.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(_){}});
  }
  _showRewardCards(upg,bonus){
    const row=$('reward-preview');row.innerHTML='';
    const main=document.createElement('div');main.className=`rcard ${bonus?'gold-card':''}`;
    main.innerHTML=`<div class="rcard-icon">${upg.icon}</div><div class="rcard-val">${bonus?upg.bonusText:upg.baseText}</div><div>${upg.name}</div>`;
    row.appendChild(main);
    // El bonus de combo se da cada 3 aciertos seguidos (3, 6, 9…)
    if(bonus&&this.comboCount>0&&this.comboCount%3===0){
      const c=document.createElement('div');c.className='rcard orng-card';
      c.innerHTML=`<div class="rcard-icon">🔥</div><div class="rcard-val">Combo ×${this.comboCount}</div><div>Du skyder hurtigere</div>`;
      row.appendChild(c);
    }
    row.classList.add('vis');
  }
  _onContinue(){
    if(this.modal!=='level'||!this.qAnswered||performance.now()-(this._contAt||0)<250)return;
    const upg=this.chosenUpgrade;if(!upg)return;
    if(this.qCorrect){
      upg.applyBonus(this);this._toast(`${upg.icon} ${upg.bonusText}`,'good');
      if(this.comboCount>0&&this.comboCount%3===0){
        this.player.fireRateMs=Math.max(120,this.player.fireRateMs-30);this._toast('🔥 Combo! Du skyder hurtigere','info');
      }
    }else{
      upg.applyBase(this);this._toast(`${upg.icon} ${upg.baseText}`,'bad');
    }
    this.chosenUpgrade=null;this.draftPhase='none';
    this.overlay.classList.remove('active');
    this._renderWeapons();this._updateHUD();
    this._closeModal();
  }

  // ── GAME OVER ─────────────────────────────────────────────
  _gameOver(reason){
    if(this.state!=='playing')return;
    this.state='over';this.modal=null;
    this._joyRelease();if(this.player)this.player.clearKeys();
    document.body.classList.remove('ls-playing');
    this._show(this.capBarWrap,'none');this.zoneTimerBox.classList.remove('vis');this._hud.zt=false;
    const elapsed=Math.min(this.gameTime,CFG.session.seconds);
    const timeStr=`${Math.floor(elapsed/60)}:${String(Math.floor(elapsed%60)).padStart(2,'0')}`;
    const isTimeout=reason==='time';
    const ov=this.goOverlay;
    ov.querySelector('.ls-go-icon').textContent=isTimeout?'⏱':'☠';
    ov.querySelector('.ls-go-title').textContent=isTimeout?'TID UD!':'GAME OVER';
    ov.classList.toggle('ls-go-win',isTimeout);
    ov.querySelector('.ls-panel-sub').textContent=isTimeout?'Du overlevede alle 5 minutter — godt spillet!':'Din rejse er forbi … denne gang.';
    const orbCount=this.w.orb?this.w.orb.count:0;
    $('go-kills').textContent=this.kills;$('go-elites').textContent=this.eliteKills;
    $('go-level').textContent=this.level;$('go-correct').textContent=this.correctAnswers;
    $('go-proj').textContent=this.player.numProjectiles;$('go-orb').textContent=orbCount;
    $('go-time').textContent=timeStr;
    const power=this.level*100+this.player.numProjectiles*15+orbCount*25+this.weaponList.length*40;
    const score=this.wave*1000+power+this.kills*8+this.eliteKills*150+this.correctAnswers*30;
    this.finalScore=score;this.finalWave=this.wave;this.finalPower=power;
    $('go-score').textContent=score.toLocaleString('da-DK');
    const bestEl=$('go-best');
    if(bestEl){
      let best=0;try{best=+localStorage.getItem('ls_best')||0;}catch(_){}
      if(score>best){try{localStorage.setItem('ls_best',String(score));}catch(_){}bestEl.textContent=best?'🏆 Ny personlig rekord!':'🏆 Din første score!';bestEl.classList.add('ls-go-best-new');}
      else{bestEl.textContent=`Din rekord: ${best.toLocaleString('da-DK')}`;bestEl.classList.remove('ls-go-best-new');}
    }
    // XP para 📈 Mit Fremskridt, con tope (jugar no debe valer más que estudiar)
    if(window.Fremskridt&&typeof window.Fremskridt.addXp==='function'){
      try{window.Fremskridt.addXp(Math.min(150,Math.round(score/40)),'linguastrike');}catch(_){}
    }
    const aliasSection=$('go-alias-section'),aliasInput=$('go-alias-input'),aliasBtn=$('go-alias-submit'),statusEl=$('go-alias-status');
    if(aliasSection)aliasSection.style.display='flex';
    if(aliasInput)aliasInput.value='';
    if(aliasBtn)aliasBtn.disabled=false;
    if(statusEl)statusEl.textContent='';
    this._loadLeaderboard();
    ov.classList.add('active');
    ov.querySelector('.ls-panel').scrollTop=0;
  }
  async _loadLeaderboard(){
    const lb=$('go-lb-list');if(!lb)return;
    lb.innerHTML='<span class="ls-go-lb-loading">Indlæser…</span>';
    const db=lsGetDb();
    if(!db){lb.innerHTML='<span class="ls-go-lb-empty">Ingen forbindelse</span>';return;}
    try{
      const{data,error}=await db.from('linguastrike_scores').select('alias,score,wave,power').order('score',{ascending:false}).limit(10);
      if(error||!data||!data.length){lb.innerHTML='<span class="ls-go-lb-empty">Ingen scores endnu.</span>';return;}
      const medals=['🥇','🥈','🥉'];
      lb.innerHTML=data.map((r,i)=>`
<div class="ls-lb-row${r.alias===this._lastSavedAlias?' ls-lb-row-self':''}">
  <span class="ls-lb-rank">${medals[i]||String(i+1)}</span>
  <span class="ls-lb-alias">${escapeHTML(r.alias)}</span>
  <span class="ls-lb-score">${Number(r.score).toLocaleString('da-DK')}</span>
  <span class="ls-lb-wave">B${Number(r.wave)||1}</span>
</div>`).join('');
    }catch(_){lb.innerHTML='<span class="ls-go-lb-empty">Fejl ved indlæsning.</span>';}
  }

  // ── HUD (solo escribe en el DOM lo que cambia) ────────────
  _el(id){return this._els[id]||(this._els[id]=$(id));}
  _set(el,key,val){if(this._hud[key]!==val){this._hud[key]=val;if(el)el.textContent=val;}}
  _updateHUD(){
    const p=this.player;if(!p)return;
    this._set(this._el('hud-level'),'lv',this.level);
    this._set(this._el('hud-wave'),'wv',this.wave);
    this._set(this._el('hud-kills'),'k',this.kills);
    this._set(this._el('hud-elites'),'el',this.eliteKills);
    this._set(this._el('hud-proj'),'pj',p.numProjectiles);
    this._set(this._el('hud-correct'),'c',this.correctAnswers);
    this._set(this._el('hud-combo'),'cb',`×${this.comboCount}`);
    const xpPct=Math.min(100,Math.round(this.currentXP/this.xpPerLevel*100));
    if(this._hud.xpw!==xpPct){this._hud.xpw=xpPct;this._el('xp-fill').style.width=xpPct+'%';}
    const mult=Math.min(2.5,this.xpMultBase+(this.xpBoostT>0?0.5:0));
    this._set(this._el('hud-xp-txt'),'xpt',`${Math.floor(this.currentXP)} / ${this.xpPerLevel}${mult>1?` ×${mult.toFixed(1)}`:''}`);
    const remaining=Math.ceil(Math.max(0,CFG.session.seconds-this.gameTime));
    this._set(this._el('hud-timer'),'t',`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`);
    const urg=remaining<=30?2:remaining<=60?1:0;
    if(this._hud.urg!==urg){
      this._hud.urg=urg;const el=this._el('hud-timer');
      el.style.color=urg===2?'#ff4040':urg===1?'#ffaa00':'';
      el.closest('.ls-hud-block-timer').classList.toggle('timer-urgent',urg===2);
    }
    const hpPct=Math.max(0,Math.round(p.hp/p.maxHp*100));
    if(this._hud.hpw!==hpPct){
      this._hud.hpw=hpPct;const bar=this._el('hp-fill');bar.style.width=hpPct+'%';
      bar.style.background=hpPct>50?'linear-gradient(90deg,#ff2244,#ff6633)':hpPct>25?'linear-gradient(90deg,#ff6600,#ffaa00)':'linear-gradient(90deg,#ff0000,#ff2244)';
    }
    this._set(this._el('hud-hp-txt'),'hpt',`${Math.ceil(p.hp)} / ${p.maxHp}`);
  }
  // Iconos de todas las armas que tienes, con su nivel
  _renderWeapons(){
    if(!this.weaponsEl)return;
    const sig=this.weaponList.map(w=>w.key+w.level).join(',');
    if(sig===this._weaponSig)return;
    this._weaponSig=sig;
    this.weaponsEl.innerHTML=this.weaponList.map(w=>
      `<div class="ls-weapon"><span class="ls-weapon-icon">${WEAPON_ICONS[w.key]}</span><span class="ls-weapon-lv">${w.level}</span></div>`).join('');
    this._measureHud();
  }

  // ── AVISOS ────────────────────────────────────────────────
  _toast(msg,type='info'){
    const c=this.toastsEl;if(!c)return;
    const now=performance.now();
    if(msg===this._lastToast&&now-this._lastToastAt<800)return;   // sin spam
    this._lastToast=msg;this._lastToastAt=now;
    while(c.children.length>=4)c.firstChild.remove();
    const el=document.createElement('div');el.className=`toast ${type}`;el.textContent=msg;
    c.appendChild(el);setTimeout(()=>el.remove(),2200);
  }
  // Aviso grande que NO para el juego (élite derrotada, cofre)
  _banner({badge,color,items}){
    const c=this.toastsEl;if(!c)return;
    while(c.children.length>=4)c.firstChild.remove();
    const el=document.createElement('div');el.className='ls-banner';el.style.setProperty('--bc',color||'#ffd700');
    el.innerHTML=`<div class="ls-banner-badge">${badge}</div>`+items.map(it=>
      `<div class="ls-banner-item"><span class="ls-banner-ico">${it.icon}</span><span class="ls-banner-txt"><b>${it.name}</b>${it.desc?`<small>${it.desc}</small>`:''}</span></div>`).join('');
    c.appendChild(el);setTimeout(()=>el.remove(),3400);
  }

  // ── ENTRADA ───────────────────────────────────────────────
  _bindInput(){
    window.addEventListener('keydown',e=>{
      if(!isActive())return;
      const tag=e.target&&e.target.tagName;
      if(tag==='INPUT'||tag==='TEXTAREA')return;   // escribir el alias no debe mover/bloquear nada
      if(this.state==='playing'&&!this.modal){
        if(this.player&&this.player.handleKey(e.code,true)){e.preventDefault();return;}
        if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();this._pause();return;}
        if(e.code==='Space')e.preventDefault();
        return;
      }
      if(this.modal==='pause'&&(e.code==='Escape'||e.code==='KeyP'||e.code==='Enter')){e.preventDefault();this._resume();return;}
      if(this.modal==='level'){
        const n=e.key>='1'&&e.key<='9'?+e.key:('abcd'.indexOf((e.key||'').toLowerCase())+1);
        if(this.draftPhase==='draft'&&e.key>='1'&&e.key<='3'&&this._draftOptions&&this._draftOptions[n-1]){
          e.preventDefault();this._selectUpgrade(this._draftOptions[n-1]);return;
        }
        if(this.draftPhase==='quiz'&&!this.qAnswered&&n>=1){
          const btns=$('answers-grid').querySelectorAll('.abtn');
          if(btns[n-1]){e.preventDefault();btns[n-1].click();return;}
        }
        if(this.draftPhase==='quiz'&&this.qAnswered&&(e.code==='Enter'||e.code==='Space')){e.preventDefault();this._onContinue();return;}
      }
      if(this.state==='idle'&&e.code==='Enter'&&this.startOverlay.style.display!=='none'){e.preventDefault();this.start();}
    });
    window.addEventListener('keyup',e=>{if(this.player)this.player.handleKey(e.code,false);});
    window.addEventListener('blur',()=>{if(this.player)this.player.clearKeys();this._joyRelease();});
    // Si el alumno cambia de pestaña o bloquea el móvil: pausa automática
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&isActive())this._pause();});

    // Evitar zoom / menú contextual / selección dentro del juego (iOS sobre todo)
    const root=this.root;
    ['gesturestart','gesturechange','dblclick','contextmenu'].forEach(t=>
      root.addEventListener(t,e=>{if(!(e.target.closest&&e.target.closest('input')))e.preventDefault();},{passive:false}));

    this._bindJoystick();
  }

  // Joystick "flotante": aparece donde pones el dedo y, si arrastras más allá
  // del borde, la base te sigue (no hace falta volver a centrar el dedo).
  _bindJoystick(){
    const root=this.root,joy=this.joyEl,knob=this.joyKnob;
    if(!joy||!knob)return;
    const DEAD=0.12,FULL=0.7;
    this._joyId=null;let cX=0,cY=0,R=56,MAXD=46;
    const place=()=>{joy.style.transform=`translate(${cX-R}px,${cY-R}px)`;};
    root.addEventListener('pointerdown',e=>{
      if(!isActive()||this._joyId!==null||this.state!=='playing'||this.modal)return;
      if(e.pointerType==='mouse'&&e.button!==0)return;
      if(e.target.closest&&e.target.closest('button,input,a,.ls-overlay'))return;
      this._joyId=e.pointerId;
      joy.classList.add('vis');
      R=(joy.offsetWidth||112)/2;MAXD=R*0.82;
      const rect=root.getBoundingClientRect();
      cX=clamp(e.clientX-rect.left,R,rect.width-R);cY=clamp(e.clientY-rect.top,R,rect.height-R);
      place();knob.style.transform='translate(-50%,-50%)';
      try{root.setPointerCapture(e.pointerId);}catch(_){}
      if(this.touchHint)this.touchHint.classList.remove('vis');
      e.preventDefault();
    },{passive:false});
    root.addEventListener('pointermove',e=>{
      if(e.pointerId!==this._joyId)return;
      e.preventDefault();
      const rect=root.getBoundingClientRect();
      const fx=e.clientX-rect.left,fy=e.clientY-rect.top;
      let dx=fx-cX,dy=fy-cY,d=Math.hypot(dx,dy);
      if(d>MAXD){  // la base sigue al dedo
        cX=clamp(fx-dx/d*MAXD,R,rect.width-R);cY=clamp(fy-dy/d*MAXD,R,rect.height-R);place();
        dx=fx-cX;dy=fy-cY;d=Math.hypot(dx,dy);
        if(d>MAXD){dx=dx/d*MAXD;dy=dy/d*MAXD;d=MAXD;}
      }
      knob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
      if(!this.player)return;
      const mag=d/MAXD;
      if(mag<=DEAD)this.player.setAnalog(0,0);
      else{const t=Math.min(1,(mag-DEAD)/(FULL-DEAD));this.player.setAnalog(dx/d*t,dy/d*t);}
    },{passive:false});
    const end=e=>{if(e.pointerId===this._joyId)this._joyRelease();};
    root.addEventListener('pointerup',end);
    root.addEventListener('pointercancel',end);
    root.addEventListener('lostpointercapture',end);
  }
  _joyRelease(){
    if(this._joyId!=null){try{this.root.releasePointerCapture(this._joyId);}catch(_){}}
    this._joyId=null;
    if(this.joyEl)this.joyEl.classList.remove('vis');
    if(this.joyKnob)this.joyKnob.style.transform='translate(-50%,-50%)';
    if(this.player)this.player.clearAnalog();
  }

  _bindButtons(){
    const on=(id,fn)=>{const el=$(id);if(el)el.addEventListener('click',fn);};
    on('start-btn',()=>{if(this.state!=='playing')this.start();});
    on('restart-btn',()=>this.start());
    on('continue-btn',()=>this._onContinue());
    on('ls-pause-btn',()=>this._pause());
    on('pause-resume-btn',()=>this._resume());
    on('pause-restart-btn',()=>this.start());
    on('pause-menu-btn',()=>{const b=$('back-btn');if(b)b.click();});

    const btn=$('go-alias-submit'),input=$('go-alias-input');
    if(btn&&input){
      const submit=async()=>{
        const alias=input.value.trim(),statusEl=$('go-alias-status');
        if(!alias||alias.length<2){statusEl.style.color='#fca5a5';statusEl.textContent='Alias skal have mindst 2 tegn.';return;}
        btn.disabled=true;statusEl.style.color='rgba(255,255,255,.5)';statusEl.textContent='Gemmer…';
        const db=lsGetDb();
        if(!db){statusEl.style.color='#fca5a5';statusEl.textContent='Ingen databaseforbindelse.';btn.disabled=false;return;}
        try{
          const{error}=await db.from('linguastrike_scores').insert({alias,score:this.finalScore||0,wave:this.finalWave||1,power:this.finalPower||0});
          if(error)throw error;
          this._lastSavedAlias=alias;
          statusEl.style.color='#4ade80';statusEl.textContent='✅ Score gemt!';
          $('go-alias-section').style.display='none';
          input.blur();
          this._loadLeaderboard();
        }catch(err){
          statusEl.style.color='#fca5a5';statusEl.textContent='Fejl: '+((err&&err.message)||'prøv igen.');
          btn.disabled=false;
        }
      };
      btn.addEventListener('click',submit);
      input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit();}});
    }
  }
}

// ─── Supabase (mismo cliente que la SPA) ──────────────────────
// Tabla: linguastrike_scores (id PK, alias text, score int, wave int, power int, created_at timestamptz)
let _lsDb=null;
function lsGetDb(){
  if(!_lsDb){
    if(window._sbClient)_lsDb=window._sbClient;
    else if(window.supabase)
      _lsDb=window._sbClient=window.supabase.createClient('https://akontludfisgxwlnayvs.supabase.co','sb_publishable_qQ2lCD9UTN77IGsvNi6X5g_LXBeLTkq');
  }
  return _lsDb||null;
}

// ─── Zoom del móvil ───────────────────────────────────────────
// Mientras se juega se bloquea el zoom (pellizco o doble toque). Antes, un
// doble toque o enfocar el campo del alias hacía zoom en el iPhone y luego el
// juego solo enseñaba un trozo de la pantalla. Al salir se restaura tal cual.
const _vpMeta=document.querySelector('meta[name="viewport"]');
const _vpOrig=_vpMeta?_vpMeta.getAttribute('content'):null;
function lockZoom(){if(_vpMeta)_vpMeta.setAttribute('content','width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');}
function unlockZoom(){if(_vpMeta&&_vpOrig!==null)_vpMeta.setAttribute('content',_vpOrig);}

// ─── Preguntas extra a partir del vocabulario del Tablón ───────
const _originalQuestionsLen=QUESTIONS.length;
async function injectTablonVocab(){
  QUESTIONS.length=_originalQuestionsLen;
  let vocab=[];
  try{vocab=JSON.parse(localStorage.getItem('vocab')||'[]');}catch(_){vocab=[];}
  if(!Array.isArray(vocab)||vocab.length<2)return;
  async function translate(word){
    if(typeof window.myMemoryTranslate==='function'){
      try{return await window.myMemoryTranslate(word,'es|da');}catch(_){return null;}
    }
    try{
      const ctrl=new AbortController(),to=setTimeout(()=>ctrl.abort(),4000);
      const r=await fetch('https://api.mymemory.translated.net/get?q='+encodeURIComponent(word)+'&langpair=es|da',{signal:ctrl.signal});
      clearTimeout(to);
      const d=await r.json();
      return(d.responseData&&d.responseData.translatedText)||null;
    }catch(_){return null;}
  }
  const pairs=[];
  for(const w of vocab.slice(0,12)){
    const da=await translate(w);
    if(da&&da.toLowerCase()!==String(w).toLowerCase())pairs.push({es:w,da});
  }
  if(pairs.length<2)return;
  const allDa=pairs.map(p=>p.da);
  pairs.forEach(({es,da})=>{
    const distractors=shuffle(allDa.filter(x=>x!==da)).slice(0,3);
    if(distractors.length<3)return;
    const opts=shuffle([da,...distractors]).map(v=>escapeHTML(v));
    QUESTIONS.push({type:'meaning',category:'Tablón',
      q:'Hvad betyder <span class="qword">'+escapeHTML(es)+'</span>?',
      answers:opts,correct:opts.indexOf(escapeHTML(da))});
  });
}

// ─── API para la SPA (script.js llama a start()/stop()) ───────
let _game=null;
window.LinguaStrike={
  /** Prepara la vista: crea el juego la primera vez y enseña START. */
  start(){
    if(!_game)_game=new Game();
    _game.prepare();
    injectTablonVocab().catch(err=>console.warn('[LinguaStrike] vocab inject failed',err));
  },
  /** Para el bucle y cierra ventanas (el juego queda en memoria). */
  stop(){if(_game)_game.halt();},
  get _game(){return _game;},   // solo para pruebas
};
})();
