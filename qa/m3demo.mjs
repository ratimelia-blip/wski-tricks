import { chromium } from 'playwright';
const W=780,H=360;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto('http://localhost:4173/'); await page.evaluate(()=>localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
await page.tap('text=Professional 32'); await page.tap('#go'); await page.waitForTimeout(1200);
const out={};
for (const [name,trick,side] of [['back',{flip:-1,targetDeg:360},1],['front',{flip:1,targetDeg:360},-1],['w5b',{spin:-1.08,targetDeg:540},1]]) {
  await page.evaluate(()=>{ document.getElementById('restart').click(); });
  await page.evaluate(([t,s])=>window.__wski.demo(t,s), [trick,side]); let shot=false;
  for (let i=0;i<600;i++){ const st=await page.evaluate(()=>{const s=window.__wski.sim.skier; return {air:s.airborne, f:Math.abs(s.flipAngle*57.3), y:Math.abs(window.__wski.sim.tricks.current?.rotationDeg??0), ph:window.__wski.demoPhase, n:window.__wski.sim.tricks.scoringLog.length}});
    if (!shot && st.air && (st.f>150 || st.y>250)) { await page.screenshot({path:`qa/shots/M3-${name}-air.png`}); shot=true; }
    if (st.n>0) break; await page.waitForTimeout(20); }
  await page.waitForTimeout(400); await page.screenshot({path:`qa/shots/M3-${name}-result.png`});
  out[name]=await page.evaluate(()=>window.__wski.sim.tricks.scoringLog);
}
// pad gesture mapping with real touches
const cdp = await ctx.newCDPSession(page); const tp=(id,x,y)=>({x,y,id,radiusX:8,radiusY:8,force:1}); const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
const px=W-100, py=H-80; const st=()=>page.evaluate(()=>({...window.__wski.input.state, label: window.__wski.input.windLabel}));
await T('touchStart',[tp(9,px,py)]); await page.waitForTimeout(170); out.hold=await st();
await T('touchMove',[tp(9,px,py+40)]); out.dragDown=await st(); await page.screenshot({path:'qa/shots/M3-pad-backflip.png'});
await T('touchMove',[tp(9,px+45,py)]); out.dragRight45=await st();
await T('touchMove',[tp(9,px+130,py)]); out.dragRight130=await st();
await T('touchEnd',[]); out.release=await st();
await T('touchStart',[tp(10,px,py)]); await T('touchMove',[tp(10,px-40,py)]); out.quickTurn=await st(); await T('touchEnd',[]);
out.errs=errs; console.log(JSON.stringify(out,null,0)); await browser.close();
