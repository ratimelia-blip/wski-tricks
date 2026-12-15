import { chromium } from 'playwright';
const sizes = [['s24-landscape',780,360,3],['small-640x360',640,360,2],['iphone-se-667x375',667,375,2],['iphone-15pm-932x430',932,430,3],['tablet-1024x768',1024,768,2],['ultrawide-800x360',800,340,3]];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[];
for (const [n,w,h,dpr] of sizes) {
  const ctx = await browser.newContext({ viewport:{width:w,height:h}, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  const page = await ctx.newPage(); page.on('pageerror',e=>errs.push(n+': '+e.message));
  await page.goto('http://localhost:4173/'); await page.waitForTimeout(500);
  await page.screenshot({ path:`qa/shots/L-${n}-menu.png` });
  await page.tap('#go'); await page.waitForTimeout(1800);
  await page.screenshot({ path:`qa/shots/L-${n}-game.png` });
  const goVisible = await page.evaluate(()=>{ const r=document.getElementById('pop').getBoundingClientRect(); return {pop:[r.left,r.top,r.right,r.bottom], w:innerWidth,h:innerHeight}; });
  console.log(n, JSON.stringify(goVisible));
  await ctx.close();
}
// portrait → rotate hint
const ctx = await browser.newContext({ viewport:{width:360,height:780}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); await page.goto('http://localhost:4173/'); await page.waitForTimeout(400); await page.screenshot({path:'qa/shots/L-portrait.png'});
console.log('errors', errs); await browser.close();
