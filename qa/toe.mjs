import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport:{width:780,height:360}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto('http://localhost:4173/'); await page.evaluate(()=>localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
await page.tap('text=Close'); await page.tap('#go'); await page.waitForTimeout(1500);
await page.tap('#btn-toe'); await page.waitForTimeout(1800);
await page.screenshot({path:'qa/shots/T-toe-close.png'});
await page.keyboard.down('KeyE');
for (let i=0;i<80;i++){ const r=await page.evaluate(()=>Math.abs(window.__wski.sim.skier.relYaw*57.3)); if (r>150) break; await page.waitForTimeout(15); }
await page.keyboard.up('KeyE'); await page.waitForTimeout(1500);
await page.screenshot({path:'qa/shots/T-toe-back.png'});
console.log(JSON.stringify({hold: await page.evaluate(()=>window.__wski.sim.skier.hold), log: await page.evaluate(()=>window.__wski.sim.tricks.scoringLog), btn: await page.textContent('#btn-toe'), errs}));
await browser.close();
