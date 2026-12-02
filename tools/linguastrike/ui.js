// UI flow check: node ui.js <outDir> <device>
const { chromium } = require('playwright-core');
const fs=require('fs');
const outDir=process.argv[2]||'ui', device=process.argv[3]||'phone';
const devices = {
  phone:     { viewport:{width:390,height:664}, screen:{width:390,height:844}, deviceScaleFactor:3, isMobile:true, hasTouch:true },
  small:     { viewport:{width:360,height:560}, screen:{width:360,height:640}, deviceScaleFactor:2, isMobile:true, hasTouch:true },
  landscape: { viewport:{width:844,height:340}, screen:{width:844,height:390}, deviceScaleFactor:3, isMobile:true, hasTouch:true },
  desktop:   { viewport:{width:1366,height:768}, deviceScaleFactor:1 },
};
fs.mkdirSync(outDir,{recursive:true});
(async()=>{
  const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
  const ctx = await browser.newContext(devices[device]);
  const page = await ctx.newPage();
  const errors=[]; page.on('pageerror', e=>errors.push('PAGEERROR '+e.message+' '+(e.stack||'').split('\n')[1]));
  page.on('console', m=>{ if(m.type()==='error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errors.push('console: '+m.text()); });
  const shot=n=>page.screenshot({path:`${outDir}/${device}-${n}.png`});
  const ev=(f,a)=>page.evaluate(f,a);
  await page.goto('http://127.0.0.1:8765/index.html',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(700);
  await ev(()=>document.getElementById('card-spil').click());
  await page.waitForFunction(()=>window.LinguaStrike&&window.LinguaStrike._game);
  await page.waitForTimeout(400);
  await page.click('#start-btn');
  await page.waitForTimeout(2500);
  console.log('meta viewport while playing:', await ev(()=>document.querySelector('meta[name=viewport]').content));
  console.log('back-btn visible while playing:', await ev(()=>getComputedStyle(document.getElementById('back-btn')).display));
  console.log('topPad/W/H/scale:', await ev(()=>{const g=LinguaStrike._game;return [g.topPad|0,g.W|0,g.H|0,+g.scale.toFixed(3),getComputedStyle(g.root).getPropertyValue('--ls-top')]}));
  // give some weapons so the HUD shows icons, then force a level up
  await ev(()=>{const g=LinguaStrike._game; for(const id of ['orb','exp','blade']){const u=g.constructor&&null;} });
  await ev(()=>{const g=LinguaStrike._game; g.currentXP=g.xpPerLevel+1;});
  await page.waitForTimeout(400);
  await shot('1-draft');
  await page.waitForTimeout(400);
  await page.locator('#draft-cards .dcard').first().click();
  await page.waitForTimeout(500);
  await shot('2-quiz');
  await page.locator('#answers-grid .abtn').first().click();
  await page.waitForTimeout(500);
  await shot('3-answered');
  const contVisible = await page.locator('#continue-btn').isVisible();
  console.log('continue visible:', contVisible);
  await page.click('#continue-btn');
  await page.waitForTimeout(300);
  console.log('after continue modal:', await ev(()=>LinguaStrike._game.modal));
  // spawn + kill an elite → banner, and open a chest
  await ev(()=>{const g=LinguaStrike._game; g._spawnElite(); const e=g.enemies.find(x=>x.isElite); g.hurt(e,1e6,'#fff',0);});
  await page.waitForTimeout(250);
  await ev(()=>{const g=LinguaStrike._game; g._openChest();});
  await page.waitForTimeout(400);
  await shot('4-banner');
  console.log('modal after elite/chest (should be null):', await ev(()=>LinguaStrike._game.modal));
  // pause
  await page.click('#ls-pause-btn');
  await page.waitForTimeout(400);
  await shot('5-pause');
  const t1=await ev(()=>LinguaStrike._game.gameTime); await page.waitForTimeout(500); const t2=await ev(()=>LinguaStrike._game.gameTime);
  console.log('paused time frozen:', t1===t2);
  await page.click('#pause-resume-btn');
  await page.waitForTimeout(500);
  console.log('resumed running:', (await ev(()=>LinguaStrike._game.gameTime))>t2);
  // rotate / resize mid-game
  if(device==='phone'){ await page.setViewportSize({width:664,height:390}); await page.waitForTimeout(600);
    console.log('after rotate W/H/canvas:', await ev(()=>{const g=LinguaStrike._game;return [g.W|0,g.H|0,g.canvas.width,g.canvas.height, Math.round(g.player.x),Math.round(g.player.y)]}));
    await shot('6-rotated'); await page.setViewportSize(devices.phone.viewport); await page.waitForTimeout(500); }
  // game over
  await ev(()=>{const g=LinguaStrike._game; g.player.inv=0; g.player.shieldHits=0; g.player.hp=1; g._hurtPlayer(50,'contact');});
  await page.waitForTimeout(800);
  await shot('7-gameover');
  console.log('back-btn visible at game over:', await ev(()=>getComputedStyle(document.getElementById('back-btn')).display));
  await page.click('#go-alias-input'); await page.keyboard.type('Test'); await page.waitForTimeout(200);
  console.log('player moved by typing? keys:', await ev(()=>JSON.stringify(LinguaStrike._game.player.keys)));
  // restart, then leave via pause menu, then come back
  await page.click('#restart-btn'); await page.waitForTimeout(600);
  console.log('restarted state:', await ev(()=>[LinguaStrike._game.state, LinguaStrike._game.level, LinguaStrike._game.kills]));
  await page.click('#ls-pause-btn'); await page.waitForTimeout(300);
  await page.click('#pause-menu-btn'); await page.waitForTimeout(1500);
  console.log('after menu: view/spil-active/raf/meta:', await ev(()=>[document.querySelector('.view.active')&&document.querySelector('.view.active').id, document.body.classList.contains('spil-active'), LinguaStrike._game._raf, document.querySelector('meta[name=viewport]').content]));
  await ev(()=>document.getElementById('card-spil').click()); await page.waitForTimeout(1500);
  console.log('re-enter: state/startOverlay:', await ev(()=>[LinguaStrike._game.state, document.getElementById('start-overlay').style.display]));
  await shot('8-reenter');
  console.log(errors.length?errors.join('\n'):'NO ERRORS');
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
