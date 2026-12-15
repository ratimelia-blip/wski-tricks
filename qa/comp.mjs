import { chromium } from 'playwright';
const W=780,H=360;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto('http://localhost:4173/'); await page.evaluate(()=>localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
await page.tap('text=Competition (2 × 20 s, official scoring)'); await page.tap('text=Professional 32'); await page.tap('#go'); await page.waitForTimeout(800);
await page.screenshot({path:'qa/shots/C-approach.png'});
async function doPass(tricks){
  for (const [t,side] of tricks){
    for(let i=0;i<200;i++){ const ok=await page.evaluate(()=>{const s=window.__wski.sim; return !s.skier.airborne && s.tricks.phase==='stable' && window.__wski.demoPhase!=='settle' && window.__wski.demoPhase!=='cut'}); if(ok) break; await page.waitForTimeout(50);}
    await page.evaluate(([t,s])=>window.__wski.demo(t,s), [t,side]);
    for(let i=0;i<300;i++){ const ph=await page.evaluate(()=>window.__wski.demoPhase); if(ph==='done'||ph===null) break; await page.waitForTimeout(50); }
  }
  for(let i=0;i<600;i++){ if(await page.isVisible('#overlay')) break; await page.waitForTimeout(100); }
}
// wait until near the buoy
for(let i=0;i<200;i++){ const d=await page.evaluate(()=>document.getElementById('comp').textContent); if(!/buoy in [1-9][0-9]/.test(d)) break; await page.waitForTimeout(100); }
await page.screenshot({path:'qa/shots/C-buoy.png'});
await doPass([[{spin:-0.72,targetDeg:360},1],[{spin:0.72,targetDeg:360},-1]]);
await page.screenshot({path:'qa/shots/C-pass1.png'});
const p1 = await page.evaluate(()=>document.getElementById('overlay-card').innerText);
await page.tap('text=Start pass 2 ▶'); await page.waitForTimeout(500);
for(let i=0;i<200;i++){ const d=await page.evaluate(()=>document.getElementById('comp').textContent); if(!/buoy in [1-9][0-9]/.test(d)) break; await page.waitForTimeout(100); }
await doPass([[{flip:-1,targetDeg:360},1]]);
await page.screenshot({path:'qa/shots/C-results.png', fullPage:false});
const res = await page.evaluate(()=>document.getElementById('overlay-card').innerText);
console.log(JSON.stringify({p1: p1.slice(0,400), res: res.slice(0,700), errs}, null, 1));
await browser.close();
