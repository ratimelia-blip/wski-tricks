import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport:{width:780,height:360}, isMobile:true, hasTouch:true });
const page = await ctx.newPage();
await page.goto('http://localhost:4173/'); await page.evaluate(()=>{localStorage.clear()}); await page.reload(); await page.waitForTimeout(300);
await page.tap('text=Close'); await page.tap('#go'); await page.waitForTimeout(2000);
// keyboard E = rotate right until backward
await page.keyboard.down('KeyE');
for (let i=0;i<60;i++){ const r=await page.evaluate(()=>window.__wski.sim.skier.relYaw*57.3); if (Math.abs(r)>150) break; await page.waitForTimeout(15); }
await page.keyboard.up('KeyE'); await page.waitForTimeout(900);
await page.screenshot({path:'qa/shots/M2-backward-close.png'});
await page.keyboard.down('KeyE');
for (let i=0;i<60;i++){ const r=await page.evaluate(()=>window.__wski.sim.skier.relYaw*57.3); if (Math.abs(r)<120 && r<0) break; await page.waitForTimeout(15); }
await page.keyboard.up('KeyE');
await page.waitForTimeout(150); await page.screenshot({path:'qa/shots/M2-sideways-close.png'});
console.log(await page.evaluate(()=>window.__wski.sim.tricks.scoringLog));
await browser.close();
