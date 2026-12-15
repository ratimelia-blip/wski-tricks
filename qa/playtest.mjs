import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const out = process.argv[3] || 'qa/shots';
const W = 780, H = 360; // Galaxy S24 landscape CSS viewport
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
await page.goto(url);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/01-menu.png` });
await page.tap('#go');
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/02-skiing.png` });
const cdp = await ctx.newCDPSession(page);
const tp = (id, x, y) => ({ x, y, id, radiusX: 8, radiusY: 8, force: 1 });
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const tel = () => page.evaluate(() => { const t = window.__wski.sim.telemetry(); return { t: +t.t.toFixed(2), lat: +t.lateral.toFixed(2), roll: +t.rollDeg.toFixed(1), T: +t.tensionBW.toFixed(2), air: t.airborne, h: +t.height.toFixed(2), fall: t.fallReason, steer: +window.__wski.input.state.steer.toFixed(2), lean: +window.__wski.input.state.lean.toFixed(2), load: window.__wski.input.state.load }; });
const log = [];
// 1) neutral 
log.push(['neutral', await tel()]);
// 2) left stick: touch down at (150,250) drag right 60px → steer right, down 25 → lean back
const sx = 150, sy = 250;
await touch('touchStart', [tp(1, sx, sy)]);
for (let i = 1; i <= 6; i++) { await touch('touchMove', [tp(1, sx + i * 10, sy + i * 4)]); await page.waitForTimeout(16); }
for (let k = 0; k < 8; k++) { await page.waitForTimeout(250); log.push(['stick-right', await tel()]); }
await page.screenshot({ path: `${out}/03-cut-right.png` });
// 3) swing left: move stick to the left while holding
for (let i = 1; i <= 12; i++) { await touch('touchMove', [tp(1, sx + 60 - i * 10, sy + 20)]); await page.waitForTimeout(16); }
let shotAir = false;
// multi-touch: hold the pop pad with a second finger during the cut, release at the wake
for (let k = 0; k < 40; k++) {
  const t = await tel();
  log.push(['cut-left', t]);
  const hw = await page.evaluate(() => window.__wski.sim.telemetry().wakeHalfWidth);
  if (!t.load && t.lat < hw + 1.9 && t.lat > hw + 0.1 && !t.air) await touch('touchStart', [tp(1, sx - 60, sy + 20), tp(2, W - 100, H - 80)]);
  if (t.load && t.lat <= hw + 0.1) await touch('touchEnd', [tp(1, sx - 60, sy + 20)]);
  if (t.air && !shotAir) { await page.screenshot({ path: `${out}/04-air.png` }); shotAir = true; }
  await page.waitForTimeout(60);
}
await touch('touchEnd', []);
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/05-after.png` });
// 4) debug overlay + other cameras
await page.tap('#btn-dbg'); await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/06-debug.png` });
await page.tap('#btn-dbg');
for (const n of [1, 2, 3, 4]) { await page.tap('#btn-cam'); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/07-cam${n}.png` }); }
await page.tap('#btn-cam');
// 5) force a fall at Pro + low speed via the menu, through the real UI
const events = await page.evaluate(() => window.__wski.sim.skier.events.slice(-20));
const fps = await page.evaluate(() => window.__wski.fps);
console.log(JSON.stringify({ log, events, fps, errors }, null, 1));
await browser.close();
