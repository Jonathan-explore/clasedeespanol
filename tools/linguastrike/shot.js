// Usage: node shot.js <outPrefix> [device] [playSeconds]
// Opens the SPA, enters LinguaStrike, starts, plays with a scripted joystick, takes screenshots.
const { chromium } = require('playwright-core');
const path = require('path');
const out = process.argv[2] || 'shot';
const device = process.argv[3] || 'phone';
const playSec = +(process.argv[4] || 6);
const devices = {
  phone:     { viewport:{width:390,height:664}, screen:{width:390,height:844}, deviceScaleFactor:3, isMobile:true, hasTouch:true },
  landscape: { viewport:{width:844,height:340}, screen:{width:844,height:390}, deviceScaleFactor:3, isMobile:true, hasTouch:true },
  desktop:   { viewport:{width:1366,height:768}, deviceScaleFactor:1, isMobile:false, hasTouch:false },
  tablet:    { viewport:{width:820,height:1100}, deviceScaleFactor:2, isMobile:true, hasTouch:true },
};
(async()=>{
  const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
  const ctx = await browser.newContext(devices[device]);
  const page = await ctx.newPage();
  const errors=[];
  page.on('pageerror', e=>errors.push('PAGEERROR '+e.message));
  page.on('console', m=>{ if(m.type()==='error'||m.type()==='warning') errors.push(m.type()+': '+m.text()); });
  await page.goto('http://127.0.0.1:8765/index.html', { waitUntil:'domcontentloaded' });
  await page.waitForTimeout(800);
  await page.evaluate(()=>{ const c=document.getElementById('card-spil'); c && c.click(); });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: out+'-1start.png' });
  await page.evaluate(()=>document.getElementById('start-btn').click());
  await page.waitForTimeout(500);
  const info = await page.evaluate(()=>{
    const v=document.getElementById('view-spil').getBoundingClientRect();
    const c=document.getElementById('gameCanvas');
    return { inner:[innerWidth,innerHeight], vv: window.visualViewport?[visualViewport.width,visualViewport.height]:null,
      view:[v.width,v.height], canvasCss:[c.clientWidth,c.clientHeight], canvasPx:[c.width,c.height] };
  });
  console.log(JSON.stringify(info));
  // scripted joystick drag (touch) if mobile
  if (devices[device].hasTouch) {
    const cdp = await ctx.newCDPSession(page);
    const sx=devices[device].viewport.width*0.5, sy=devices[device].viewport.height*0.7;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy}]});
    for(let i=0;i<playSec*10;i++){
      const a=i/7; await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx+Math.cos(a)*45,y:sy+Math.sin(a)*45}]});
      await page.waitForTimeout(100);
      if(i===Math.floor(playSec*5)) await page.screenshot({ path: out+'-2mid.png' });
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else {
    for(let i=0;i<playSec;i++){ const k=['KeyW','KeyD','KeyS','KeyA'][i%4]; await page.keyboard.down(k); await page.waitForTimeout(1000); await page.keyboard.up(k); if(i===Math.floor(playSec/2)) await page.screenshot({ path: out+'-2mid.png' }); }
  }
  await page.screenshot({ path: out+'-3end.png' });
  console.log(errors.join('\n')||'no errors');
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
