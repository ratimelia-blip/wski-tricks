import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport:{width:780,height:360}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto('http://localhost:4173/'); await page.evaluate(()=>localStorage.clear()); await page.reload(); await page.waitForTimeout(500);
const out={};
out.tutorialVisible = await page.isVisible('#overlay'); await page.screenshot({path:'qa/shots/U-tutorial.png'});
for (let i=0;i<3;i++) await page.tap('text=Next'); await page.tap('text=Got it');
for (const b of ['Career','Athlete & stats','Leaderboard','Trick guide']) { await page.tap(`#menu .nav button:text-is("${b}")`); await page.waitForTimeout(150); await page.screenshot({path:`qa/shots/U-${b.replace(/\W/g,'')}.png`}); out[b]=(await page.evaluate(()=>document.getElementById('overlay-card').innerText)).slice(0,160); await page.tap('#overlay .btns button:text-is("Back")'); }
await page.tap('text=Training (slow-mo, replay)'); await page.tap('#go'); await page.waitForTimeout(800);
out.slowVisible = await page.isVisible('#btn-slow');
await page.tap('#btn-slow');
await page.evaluate(()=>window.__wski.demo({spin:-0.72,targetDeg:360},1));
for(let i=0;i<600;i++){ const n=await page.evaluate(()=>window.__wski.sim.tricks.scoringLog.length); if(n) break; await page.waitForTimeout(25); }
out.log = await page.evaluate(()=>window.__wski.sim.tricks.scoringLog);
await page.waitForTimeout(600);
await page.tap('#btn-replay'); await page.waitForTimeout(1200);
out.replayTag = await page.isVisible('#replay-tag'); await page.screenshot({path:'qa/shots/U-replay.png'});
await page.tap('#replay-tag'); await page.waitForTimeout(300);
out.career = await page.evaluate(()=>JSON.parse(localStorage.getItem('wski-tricks.career.v1')));
out.audio = await page.evaluate(()=>!!window.AudioContext);
out.errs = errs;
console.log(JSON.stringify(out,null,1)); await browser.close();
