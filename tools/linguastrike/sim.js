// Headless balance + bug simulation: a bot plays full 5-min sessions at max speed.
// Usage: node sim.js [runs] [device] [skill 0..1] [accuracy 0..1]
const { chromium } = require('playwright-core');
const runs = +(process.argv[2] || 4), device = process.argv[3] || 'phone';
const skill = +(process.argv[4] || 0.7), acc = +(process.argv[5] || 0.7);
const devices = {
  phone:   { viewport:{width:390,height:664}, deviceScaleFactor:3, isMobile:true, hasTouch:true },
  desktop: { viewport:{width:1366,height:768}, deviceScaleFactor:1 },
};
(async()=>{
  const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
  const ctx = await browser.newContext(devices[device]);
  const page = await ctx.newPage();
  const errors=[]; page.on('pageerror', e=>errors.push('PAGEERROR '+e.message+'\n'+e.stack));
  await page.goto('http://127.0.0.1:8765/index.html', { waitUntil:'domcontentloaded' });
  await page.waitForTimeout(600);
  await page.evaluate(()=>document.getElementById('card-spil').click());
  await page.waitForFunction(()=>window.LinguaStrike&&window.LinguaStrike._game); await page.waitForTimeout(300);
  for (let r=0; r<runs; r++) {
    await page.evaluate(()=>document.getElementById('start-btn').click());
    const res = await page.evaluate(({skill,acc})=>{
      const g = window.LinguaStrike._game; g._loopStop();
      const dt=1/60, out={levels:[], maxEnemies:0, maxOrbs:0, maxParticles:0, minHp:1e9, nan:false, levelChainMax:0,
        updMs:0, frames:0, weapons:[], elitesKilled:0, chests:0, death:null, correct:0, wrong:0, strikes:0, hpLog:[]};
      let lastLvT=-99, chain=0;
      out.dmg={}; const origHurt=g._hurtPlayer.bind(g); g._hurtPlayer=(a,src)=>{const before=g.player.hp; origHurt(a,src); const k=src+(src==='contact'?'':''); out.dmg[k]=(out.dmg[k]||0)+(before-g.player.hp);};
      const origStrike=g._orbitalStrike.bind(g); g._orbitalStrike=(x,y)=>{out.strikes++;origStrike(x,y);};
      for (let f=0; f<60*320 && g.state==='playing'; f++) {
        // ---- handle modal (simulate a student) ----
        if (g.modal==='level') {
          if (g.draftPhase==='draft') { g._modalAt=-1e9; const o=g._draftOptions; g._selectUpgrade(o[Math.floor(Math.random()*o.length)]); }
          if (g.draftPhase==='quiz' && !g.qAnswered) {
            g._quizAt=-1e9; const q=g.currentQ; const want=Math.random()<acc;
            const btns=[...document.querySelectorAll('#answers-grid .abtn')];
            const isC=b=>b.querySelectorAll('span')[1].innerHTML===q.answers[q.correct];
            const b = want ? btns.find(isC) : btns.find(x=>!isC(x));
            b.click(); want?out.correct++:out.wrong++;
          }
          g._contAt=-1e9; g._onContinue();
          continue;
        }
        // ---- bot movement ----
        const p=g.player; let mx=0,my=0;
        for (const e of g.enemies){ if(!e.alive)continue; const dx=p.x-e.x,dy=p.y-e.y,d2=dx*dx+dy*dy; const R=e.isElite?260:170; if(d2<R*R){const d=Math.sqrt(d2)||1; const w=(e.isElite?3:1)*(R-d)/R; mx+=dx/d*w*2; my+=dy/d*w*2;} }
        for (const l of [...g.orphanedLasers, ...g.enemies.filter(e=>e.isElite).flatMap(e=>e.activeLasers)]) {
          if (l.phase!=='warning') continue; const ux=Math.cos(l.angle),uy=Math.sin(l.angle); const cross=(p.x-l.sx)*uy-(p.y-l.sy)*ux; if(Math.abs(cross)<60){ mx+= -uy*Math.sign(cross||1)*3; my+= ux*Math.sign(cross||1)*3; } }
        const targets=[...g.xpOrbs.map(o=>({x:o.x,y:o.y,w:0.6})), ...g.chests.map(c=>({x:c.x,y:c.y,w:2})), ...g.hearts.map(h=>({x:h.x,y:h.y,w:p.hp<p.maxHp*0.6?2:0.2})), ...g.captureZones.map(z=>({x:z.x,y:z.y,w:1.5}))];
        let best=null,bd=1e18; for(const t of targets){const d=(t.x-p.x)**2+(t.y-p.y)**2; const s=d/t.w; if(s<bd){bd=s;best=t;}}
        if(best){const dx=best.x-p.x,dy=best.y-p.y,d=Math.hypot(dx,dy)||1; mx+=dx/d*0.9; my+=dy/d*0.9;}
        // stay away from walls
        const cx=g.W/2-p.x, cy=(g.topPad+g.H)/2-p.y; mx+=cx/g.W*1.2; my+=cy/g.H*1.2;
        // skill: imperfect reactions
        if (Math.random()>skill) { mx+=(Math.random()-0.5)*2; my+=(Math.random()-0.5)*2; }
        const m=Math.hypot(mx,my); if(m>0.05) p.setAnalog(mx/m,my/m); else p.setAnalog(0,0);
        // ---- step ----
        const lv=g.level, t0=performance.now(); g._update(dt); out.updMs+=performance.now()-t0; out.frames++;
        if (g.level>lv) { out.levels.push(Math.round(g.gameTime)); if (g.gameTime-lastLvT<1.0) chain++; else chain=1; out.levelChainMax=Math.max(out.levelChainMax,chain); lastLvT=g.gameTime; }
        out.maxEnemies=Math.max(out.maxEnemies,g.enemies.length); out.maxOrbs=Math.max(out.maxOrbs,g.xpOrbs.length);
        out.maxParticles=Math.max(out.maxParticles,g.particles.length); out.minHp=Math.min(out.minHp,p.hp);
        if (!Number.isFinite(p.hp)||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(g.currentXP)) out.nan=true;
        if (f%(60*30)===0) out.hpLog.push(`${Math.round(g.gameTime)}s:hp${Math.round(p.hp)}/lv${g.level}/w${g.wave}/e${g.enemies.length}`);
      }
      // draw cost sample
      let dms=0; for(let i=0;i<60;i++){const t0=performance.now(); g._draw(); dms+=performance.now()-t0;}
      out.drawMs=(dms/60).toFixed(2);
      out.end = g.state==='over' ? (g.gameTime>=299.9?'TIME':'DEATH@'+Math.round(g.gameTime)+'s') : 'still '+g.state+' modal='+g.modal;
      out.level=g.level; out.wave=g.wave; out.kills=g.kills; out.elitesKilled=g.eliteKills;
      out.weapons=g.weaponList.map(w=>w.key+w.level).join(' ');
      out.updMs=(out.updMs/out.frames).toFixed(3);
      out.score=g.finalScore;
      return out;
    },{skill,acc});
    console.log(`RUN ${r+1}: ${res.end} | lvl ${res.level} wave ${res.wave} kills ${res.kills} elites ${res.elitesKilled} strikes ${res.strikes} | quiz ✓${res.correct} ✗${res.wrong}`);
    console.log(`   levelups at: ${res.levels.join(',')}  (max chain within 1s: ${res.levelChainMax})`);
    console.log(`   maxEnemies ${res.maxEnemies} maxOrbs ${res.maxOrbs} maxParticles ${res.maxParticles} minHp ${Math.round(res.minHp)} NaN:${res.nan} | update ${res.updMs}ms draw ${res.drawMs}ms`);
    console.log(`   weapons: ${res.weapons} | score ${res.score} | dmg taken: ${JSON.stringify(res.dmg)}`);
    console.log(`   ${res.hpLog.join('  ')}`);
    await page.evaluate(()=>{ document.getElementById('go-overlay').classList.remove('active'); });
  }
  console.log(errors.length? errors.join('\n') : 'NO PAGE ERRORS');
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
