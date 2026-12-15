import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const out={};
for (const [w,h] of [[780,360],[640,360]]) {
const ctx = await browser.newContext({ viewport:{width:w,height:h}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto('http://localhost:4173/'); await page.evaluate(()=>localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
await page.tap('text=Professional 32'); await page.tap('#go'); await page.waitForTimeout(1200);
const cdp = await ctx.newCDPSession(page); const tp=(id,x,y)=>({x,y,id,radiusX:8,radiusY:8,force:1}); const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
const b = await page.evaluate(()=>{const r=document.getElementById('btn-leg').getBoundingClientRect(); const p=document.getElementById('pop').getBoundingClientRect(); const l=document.getElementById('btn-line').getBoundingClientRect(); return {leg:[r.x,r.y,r.width], line:[l.x,l.y], pop:[p.x,p.y,p.width]};});
await T('touchStart',[tp(1,b.leg[0]+29,b.leg[1]+29)]); await page.waitForTimeout(50);
const leg = await page.evaluate(()=>window.__wski.input.state.leg); await T('touchEnd',[]);
const legAfter = await page.evaluate(()=>window.__wski.input.state.leg);
// demo stepover
await page.evaluate(()=>window.__wski.demo({spin:-0.72,targetDeg:360,leg:1},1));
let shot=false; for(let i=0;i<400;i++){ const st=await page.evaluate(()=>({air:window.__wski.sim.skier.airborne, leg:window.__wski.sim.skier.legUp, n:window.__wski.sim.tricks.scoringLog.length})); if(!shot&&st.air&&st.leg){await page.screenshot({path:`qa/shots/A-stepover-${w}.png`}); shot=true;} if(st.n) break; await page.waitForTimeout(20);}
out[w]={b, leg, legAfter, log: await page.evaluate(()=>window.__wski.sim.tricks.scoringLog), errs};
await ctx.close(); }
console.log(JSON.stringify(out)); await browser.close();
