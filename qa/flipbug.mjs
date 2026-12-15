import { chromium } from 'playwright';
const W=780,H=360;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true });
const page = await ctx.newPage();
await page.goto('http://localhost:4173/'); await page.evaluate(()=>localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
await page.tap('#go'); await page.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(page); const tp=(id,x,y)=>({x,y,id,radiusX:8,radiusY:8,force:1}); const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
const px=W-130, py=H-80;
const st=()=>page.evaluate(()=>({...window.__wski.input.state}));
const res={};
// A: press and immediately drag down, hold, read state
await T('touchStart',[tp(1,px,py)]); await T('touchMove',[tp(1,px,py+20)]); await T('touchMove',[tp(1,px,py+40)]);
await page.waitForTimeout(400); res.quickDragDown = await st(); await T('touchEnd',[]); await page.waitForTimeout(300);
// B: press, wait, drag down
await T('touchStart',[tp(2,px,py)]); await page.waitForTimeout(200); await T('touchMove',[tp(2,px,py+40)]); await page.waitForTimeout(300); res.slowDragDown = await st(); await T('touchEnd',[]);
console.log(JSON.stringify(res)); await browser.close();
