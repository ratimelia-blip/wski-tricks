import { chromium } from 'playwright';
const W=780,H=360, kind=process.argv[2]||'back';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto('http://localhost:4173/'); await page.evaluate(()=>localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
await page.tap('text=Professional 32'); await page.tap('#go'); await page.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(page);
const tp=(id,x,y)=>({x,y,id,radiusX:8,radiusY:8,force:1});
const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
const tel=()=>page.evaluate(()=>{const t=window.__wski.sim.telemetry(); const s=window.__wski.sim.skier; return {lat:t.lateral,vz:t.lateralVel,hw:t.wakeHalfWidth,air:t.airborne,flip:s.flipAngle*57.3,yaw:s.relYaw*57.3,fall:t.fallReason}});
const sx=150, sy=250, px=W-100, py=H-80;
// swing out to the right, settle, then cut left
await T('touchStart',[tp(1,sx,sy)]); await T('touchMove',[tp(1,sx+60,sy+15)]);
for(let i=0;i<60;i++){ const t=await tel(); if(t.lat>t.hw+2.2) break; await page.waitForTimeout(40); }
await T('touchMove',[tp(1,sx,sy+15)]); await page.waitForTimeout(600);
await T('touchMove',[tp(1,sx-60,sy+25)]);
let loaded=false, shot=false, popped=false;
for(let k=0;k<200;k++){
  const t=await tel();
  if(!loaded && !t.air && t.lat < t.hw+1.9 && t.lat > t.hw+0.1 && t.vz < -1){ await T('touchStart',[tp(1,sx-60,sy+25),tp(2,px,py)]); await page.waitForTimeout(140);
     const dy = kind==='front' ? -40 : kind==='back' ? 40 : 0, dx = kind==='spin' ? -45 : 0;
     await T('touchMove',[tp(1,sx-60,sy+25),tp(2,px+dx,py+dy)]); loaded=true; continue; }
  if(loaded && !popped && t.lat <= t.hw+0.1){ await T('touchEnd',[tp(1,sx-60,sy+25)]); popped=true; await page.waitForTimeout(60); await T('touchStart',[tp(1,sx-60,sy+25),tp(3,px,py)]); continue; }
  if(popped && t.air && Math.abs(t.flip)>120 && !shot){ await page.screenshot({path:`qa/shots/M3-${kind}-air.png`}); shot=true; }
  if(popped && !t.air && k>5 && shot) break;
  if(popped && t.air && kind!=='spin' && Math.abs(t.flip)>250) await T('touchEnd',[tp(1,sx-60,sy+25)]);
  await page.waitForTimeout(15);
}
await T('touchEnd',[]); await page.waitForTimeout(1500);
await page.screenshot({path:`qa/shots/M3-${kind}-result.png`});
console.log(kind, JSON.stringify({log: await page.evaluate(()=>window.__wski.sim.tricks.scoringLog), fall: (await tel()).fall, events: await page.evaluate(()=>window.__wski.sim.skier.events.slice(-8)), errs}));
await browser.close();
