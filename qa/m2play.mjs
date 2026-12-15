import { chromium } from 'playwright';
const W=780,H=360;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto('http://localhost:4173/'); await page.evaluate(()=>localStorage.clear()); await page.reload(); await page.waitForTimeout(400);
await page.tap('#go'); await page.waitForTimeout(2500);
const cdp = await ctx.newCDPSession(page);
const tp=(id,x,y)=>({x,y,id,radiusX:8,radiusY:8,force:1});
const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
const rel=()=>page.evaluate(()=>window.__wski.sim.skier.relYaw*57.3);
const st=()=>page.evaluate(()=>({...window.__wski.input.state}));
const px=W-100, py=H-80;
async function turn(dir, deg, shot, dragPx=72) {
  await T('touchStart',[tp(5,px,py)]);
  for (let i=1;i<=4;i++){ await T('touchMove',[tp(5,px+dir*i*dragPx/4,py)]); await page.waitForTimeout(10); }
  const s0 = await st();
  let acc=0, last=await rel(), shotDone=false;
  for (let k=0;k<80;k++){ const r=await rel(); let d=r-last; if(d>180)d-=360; if(d<-180)d+=360; acc+=d; last=r; if(!shotDone && Math.abs(acc)>70 && shot){ await page.screenshot({path:shot}); shotDone=true; } if(Math.abs(acc)>=deg) break; await page.waitForTimeout(8); }
  await T('touchEnd',[]);
  return { inputDuringDrag: s0, measured: Math.round(acc) };
}
const out={};
out.t180 = await turn(1,150,'qa/shots/M2-turning.png'); await page.waitForTimeout(1300);
await page.screenshot({path:'qa/shots/M2-result-180.png'});
out.t180back = await turn(-1,150); await page.waitForTimeout(1300);
out.t360 = await turn(1,320); await page.waitForTimeout(1300);
await page.screenshot({path:'qa/shots/M2-result-360.png'});
// side slide: turn to 80, release (stop), wait, turn back
out.ss1 = await turn(1,75,null,36); out.ssTrace=[]; for(let i=0;i<8;i++){ out.ssTrace.push(await page.evaluate(()=>{const s=window.__wski.sim.skier; return [ +(s.relYaw*57.3).toFixed(0), +(s.yawRate*57.3).toFixed(0), +(s.roll*57.3).toFixed(0), +(s.rollEq*57.3).toFixed(0), s.fallReason, +window.__wski.sim.rope.tension.toFixed(0)]})); await page.waitForTimeout(40);} await page.screenshot({path:'qa/shots/M2-sideslide.png'});
out.ss2 = await turn(-1,45,null,36); await page.waitForTimeout(1300);
// hold-then-drag mode: load + turn
await T('touchStart',[tp(6,px,py)]); await page.waitForTimeout(200); await T('touchMove',[tp(6,px+60,py)]); await page.waitForTimeout(30);
out.loadTurnMode = await st(); await T('touchEnd',[]); await page.waitForTimeout(1500);
out.log = await page.evaluate(()=>window.__wski.sim.tricks.scoringLog);
out.fallen = await page.evaluate(()=>window.__wski.sim.skier.fallReason);
out.errs = errs;
console.log(JSON.stringify(out,null,1));
await browser.close();
