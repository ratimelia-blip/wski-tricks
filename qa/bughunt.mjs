import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport:{width:780,height:360}, isMobile:true, hasTouch:true });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto('http://localhost:4173/'); await page.evaluate(()=>{localStorage.clear(); localStorage.setItem('wski-tricks.settings.v1', JSON.stringify({tutorialSeen:true}));}); await page.reload(); await page.waitForTimeout(400);
// Pro + very low speed to force a real fall through the UI
await page.tap('text=Pro (less reflex help)');
await page.tap('#go'); await page.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(page);
const tp=(x,y)=>({x,y,id:1,radiusX:8,radiusY:8,force:1});
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[tp(150,250)]});
await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[tp(150,186)]});
await page.waitForTimeout(2500);
await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[tp(200,200)]});
let fell=null; for(let i=0;i<40 && !fell;i++){ await page.waitForTimeout(150); fell = await page.evaluate(()=>window.__wski.sim.skier.fallen ? window.__wski.sim.skier.fallReason : null); }
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
await page.waitForTimeout(1200);
await page.screenshot({path:'qa/shots/B-fall.png'});
const restartVisible = await page.isVisible('#restart');
await page.tap('#restart'); await page.waitForTimeout(1500);
const after = await page.evaluate(()=>{const t=window.__wski.sim.telemetry(); return {fallen:t.fallen, T:+t.tensionBW.toFixed(2), lat:+t.lateral.toFixed(2)}});
// resize / orientation flip mid-game
await page.setViewportSize({width:360,height:780}); await page.waitForTimeout(400);
const rotateShown = await page.isVisible('#rotate');
await page.setViewportSize({width:780,height:360}); await page.waitForTimeout(600);
const canvasSize = await page.evaluate(()=>{const c=document.getElementById('gl'); return [c.width,c.height]});
// pause via menu, change quality twice (rebuild world), resume
await page.tap('#btn-menu'); await page.waitForTimeout(300);
const tBefore = await page.evaluate(()=>window.__wski.sim.time); await page.waitForTimeout(800);
const tPaused = await page.evaluate(()=>window.__wski.sim.time);
for (const q of ['High','Low']) { await page.tap(`.seg button:text-is("${q}")`); await page.tap('#go'); await page.waitForTimeout(1200); await page.tap('#btn-menu'); await page.waitForTimeout(200); }
await page.tap('#go'); await page.waitForTimeout(1500);
await page.screenshot({path:'qa/shots/B-after-quality.png'});
const running = await page.evaluate(()=>window.__wski.sim.time > 1);
// settings persisted?
await page.reload(); await page.waitForTimeout(500);
const persisted = await page.evaluate(()=>JSON.parse(localStorage.getItem('wski-tricks.settings.v1')));
console.log(JSON.stringify({fell, restartVisible, after, rotateShown, canvasSize, pausedFrozen: tBefore===tPaused, running, persisted:{difficulty:persisted.difficulty,speed:persisted.speedKmh,quality:persisted.quality}, errs},null,1));
await browser.close();
