import * as THREE from 'three';
import { BALANCE, SKI } from './config';
import { loadSettings, saveSettings } from './core/SettingsManager';
import { Simulation } from './sim/Simulation';
import { WaterView } from './render/WaterView';
import { BoatView } from './render/BoatView';
import { SkierView } from './render/SkierView';
import { RopeView } from './render/RopeView';
import { SprayView } from './render/SprayView';
import { EnvironmentView } from './render/EnvironmentView';
import { CameraController, CAMERA_MODES } from './render/CameraController';
import { MobileInputController } from './input/MobileInputController';
import { UIManager } from './ui/UIManager';
import { NEUTRAL_INPUT } from './core/types';
import { App } from '@capacitor/app';
import { WakeCutBot, BotTrick } from './dev/WakeCutBot';
import { CompetitionManager } from './game/CompetitionManager';
import { CourseView } from './render/CourseView';
import { SPEED_PRESETS } from './config';
import { AudioManager } from './audio/AudioManager';
import { CareerManager, LEVELS } from './game/CareerManager';
import { ReplayBuffer, Snap } from './game/Replay';
import { WakeGenerator } from './sim/WakeGenerator';

const settings = loadSettings();
const $ = (id: string) => document.getElementById(id)!;
const canvas = $('gl') as HTMLCanvasElement;

const QUALITY = {
  low: { pr: 1, seg: [100, 64], shadows: false, aa: false },
  medium: { pr: 1.5, seg: [160, 100], shadows: false, aa: true },
  high: { pr: 2, seg: [220, 140], shadows: true, aa: true },
} as const;

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let sim: Simulation;
let course: CourseView;
const audio = new AudioManager();
const career = new CareerManager();
const replay = new ReplayBuffer(8);
let replayT: number | null = null;
let slowMo = false;
let rideStart = 0, rideCredited = false;
let comp: CompetitionManager | null = null;
let water: WaterView, boatView: BoatView, skierView: SkierView, ropeView: RopeView, spray: SprayView, env: EnvironmentView;
const camera = new CameraController(innerWidth / innerHeight);
let running = false;
let paused = true;

function buildWorld() {
  const q = QUALITY[settings.quality];
  if (scene) scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()); });
  renderer?.dispose();
  renderer = new THREE.WebGLRenderer({ canvas, antialias: q.aa, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pr));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = q.shadows;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene();
  env = new EnvironmentView(scene, q.shadows);
  water = new WaterView(scene, q.seg[0], q.seg[1]);
  boatView = new BoatView(scene);
  skierView = new SkierView(scene, q.shadows);
  ropeView = new RopeView(scene);
  spray = new SprayView(scene, settings.quality === 'low' ? 350 : 700);
  course = new CourseView(scene);
  applyLook();
  spray.setScale(innerHeight);
}

function applyLook() {
  skierView?.setColors(settings.vest, settings.ski);
  const lake = career.unlocked().lakes.has(settings.lake) ? settings.lake : 'day';
  env?.setLake(lake); water?.setLake(lake);
}

function newSim(speedKmh = settings.speedKmh) {
  sim = new Simulation({ speedKmh, ropeLength: settings.ropeLength, wakeScale: settings.wakeScale });
  sim.skier.balanceMargin = settings.difficulty === 'pro' ? BALANCE.proMargin : BALANCE.assistedMargin;
  camera.mode = settings.camera; camera.distanceScale = settings.cameraDistance; camera.snap();
  const pyl = sim.boat.pylon();
  ropeView.reset(new THREE.Vector3(...pyl), new THREE.Vector3(...sim.handle));
  lastEvents = 0;
  sim.tricks.onResult = (a) => {
    ui.trickResult(a); input.vibrate(a.credited ? 30 : 10);
    if (a.credited) audio.credited(); else audio.rejected();
    career.record({ kind: 'trick', a });
  };
  ui.clearTricks();
  replay.clear(); replayT = null; rideStart = sim.time; rideCredited = false;
}

/** Simulated opponents for the results table (clearly labelled as simulated, not real results). */
function simulatedField(kmh: number) {
  const level = Math.min(1, Math.max(0, (kmh - 20) / 14));
  const base = 200 + level * level * 9000;
  let seed = Math.round(kmh * 10);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return 'ABCDEFG'.split('').map((l) => ({ name: `Skier ${l} (sim)`, score: Math.round((base * (0.5 + rnd() * 0.8)) / 10) * 10 }));
}

function startCompetitionPass(pass: 1 | 2, kmh: number) {
  newSim(kmh);
  comp!.beginPass(sim, pass, kmh);
  course.show(comp!.current.entryX, 1);
  env.setDirection(pass === 1 ? 1 : -1);
  sim.onStep = () => comp!.update(sim);
  ui.hideOverlay();
  paused = false; last = performance.now();
}

function startCompetition() {
  comp = new CompetitionManager();
  let p2speed = settings.speedKmh;
  comp.onPassOver = (p, r) => {
    if (p.pass !== 1) return;
    paused = true;
    ui.passOver(1, r, p.fell, p.lost, SPEED_PRESETS.map((x) => x.kmh), (v) => (p2speed = v), () => startCompetitionPass(2, p2speed));
  };
  comp.onFinished = (r) => {
    paused = true;
    const pb = settings.bestScore;
    if (r.total > pb) { settings.bestScore = r.total; saveSettings(settings); }
    const field = simulatedField(settings.speedKmh);
    const place = [...field.map((f) => f.score), r.total].sort((a, b) => b - a).indexOf(r.total) + 1;
    career.record({ kind: 'run', r, fellInPass: comp!.passes.map((p) => p.fell), speed: settings.speedKmh, place });
    ui.results(r, field, pb, () => startCompetition(), () => { ui.hideOverlay(); comp = null; course.hide(); ui.showMenu(true); });
  };
  startCompetitionPass(1, settings.speedKmh);
}

const input = new MobileInputController($('controls'), $('stick'), $('knob'), $('pop'), {
  sensitivity: settings.sensitivity, joystickRadius: settings.joystickRadius, leftHanded: settings.leftHanded, haptics: settings.haptics,
});
input.onPopPress = () => input.vibrate(8);

const ui = new UIManager(settings, () => start(), () => {
  audio.setEnabled(settings.sound); audio.music = settings.music; audio.setMenuMusic($('menu').style.display !== 'none');
  applyLook();
  saveSettings(settings);
  Object.assign(input.settings, { sensitivity: settings.sensitivity, leftHanded: settings.leftHanded, haptics: settings.haptics });
  input.applyLayout();
});

ui.career = career;
career.onComplete = (c) => { ui.toast(`Challenge complete: ${c.text}`); audio.tone([523, 659, 784, 1047], 0.12); };
career.onLevelUp = (l) => ui.toast(`Career level up: ${LEVELS[l]} — new colours/lake unlocked (Athlete)`);
let builtQuality = '';
function start() {
  saveSettings(settings);
  audio.start(); audio.setEnabled(settings.sound); audio.music = settings.music; audio.setMenuMusic(false);
  if (builtQuality !== settings.quality) { buildWorld(); builtQuality = settings.quality; }
  comp = null; course.hide(); env.setDirection(1);
  if (settings.mode === 'competition') startCompetition(); else newSim();
  ui.showMenu(false);
  paused = false;
  try { (screen.orientation as any)?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
}

$('btn-menu').addEventListener('click', () => { paused = true; ui.showMenu(true); audio.setMenuMusic(true); });
$('btn-slow').addEventListener('click', () => { slowMo = !slowMo; $('btn-slow').textContent = slowMo ? '1×' : '0.5×'; });
$('btn-replay').addEventListener('click', () => { if (replay.length > 30) replayT = replay.start; });
$('replay-tag').addEventListener('click', () => { replayT = null; });
$('btn-cam').addEventListener('click', () => {
  const i = CAMERA_MODES.indexOf(camera.mode);
  camera.mode = CAMERA_MODES[(i + 1) % CAMERA_MODES.length]; settings.camera = camera.mode; saveSettings(settings); camera.snap();
  $('btn-cam').textContent = 'Cam';
});
$('btn-toe').addEventListener('click', () => {
  if (!sim || sim.skier.fallen) return;
  if (sim.skier.toe) { if (!sim.skier.endToeHold()) ui.toast('Ski straight and steady to take the handle back in your hands'); return; }
  if (!sim.skier.startToeHold()) ui.toast('Ski straight and steady (facing forward) to put your foot in the toe strap');
});
$('btn-dbg').style.display = settings.debug ? '' : 'none';
$('btn-dbg').addEventListener('click', () => { settings.debug = !settings.debug; saveSettings(settings); });
$('restart').addEventListener('click', () => { sim.restart(); ui.clearTricks(); demoBot = null; camera.snap(); const pyl = sim.boat.pylon(); ropeView.reset(new THREE.Vector3(...pyl), new THREE.Vector3(...sim.handle)); lastEvents = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden) paused = true; else if ($('menu').style.display === 'none') { paused = false; last = performance.now(); } });
addEventListener('resize', () => {
  if (!renderer) return;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.cam.aspect = innerWidth / innerHeight;
  // keep horizontal framing on narrow/tall aspect ratios
  camera.cam.fov = innerWidth / innerHeight < 1.6 ? 68 : 60;
  camera.cam.updateProjectionMatrix();
  spray.setScale(innerHeight);
});

let last = 0;
let lastBeep = 99;
let lastEvents = 0;
/** scripted demo/QA driver: produces the same inputs a player would (see dev/WakeCutBot) */
let demoBot: WakeCutBot | null = null;
const fps = { t: 0, n: 0, v: 0 };
const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fps.t += dt; fps.n++; if (fps.t > 0.5) { fps.v = fps.n / fps.t; fps.t = 0; fps.n = 0; }
  if (paused) return;
  const training = settings.mode === 'training' && !comp;
  $('btn-slow').style.display = training ? '' : 'none';
  $('btn-replay').style.display = training ? '' : 'none';
  if (replayT !== null) { renderReplay(dt); return; }
  $('replay-tag').style.display = 'none';
  const simDt = training && slowMo ? dt * 0.5 : dt;

  if (demoBot && sim.skier.fallen) demoBot = null;
  if (demoBot) { const n = sim.advanceWith(simDt, () => demoBot!.input(sim)); void n; }
  else sim.advance(simDt, sim.skier.fallen ? NEUTRAL_INPUT : input.state);
  replay.push(sim);
  // training: automatic reset after a fall
  if (training && sim.skier.fallen && sim.skier.fallTimer > 2.2) $('restart').click();
  // career: a clean 20 s ride
  if (!sim.skier.fallen && !rideCredited && sim.time - rideStart >= 20) { rideCredited = true; career.record({ kind: 'clean-ride', seconds: 20 }); }
  if (sim.skier.fallen) { rideStart = sim.time; }
  // competition clock beeps
  if (comp && comp.phase === 'in-pass') { const left = comp.timeLeft(sim)!; const sec = Math.ceil(left); if (sec <= 3 && sec !== lastBeep) { audio.beep(sec === 0); lastBeep = sec; } } else lastBeep = 99;
  if (!comp && sim.skier.fallen && sim.skier.fallTimer > 3.5) $('restart').style.display = 'block';

  const s = sim.skier;
  // events → haptics / spray bursts
  const ev = sim.skier.events;
  for (; lastEvents < ev.length; lastEvents++) {
    const e = ev[lastEvents];
    if (e === 'land') { input.vibrate(20); ui.noteLanding(sim.time); burst(14, 2.2); audio.splash(Math.min(1, sim.skier.lastLandingImpact / 5)); }
    else if (e === 'takeoff') audio.splash(0.15);
    else if (e === 'pop') input.vibrate(12);
    else if (e === 'pop-late') ui.toast('Late pop — you released after the wake lifted you (weaker)');
    else if (e === 'flip-weak') ui.toast('No flip: not loaded enough — hold the pad longer on the wake before releasing');
    else if (e.startsWith('fall')) { input.vibrate(80); burst(30, 3); audio.splash(1); }
  }
  if (ev.length > 400) { ev.splice(0, 300); lastEvents = Math.max(0, lastEvents - 300); }

  const boatPos = new THREE.Vector3(sim.boat.x, 0, sim.boat.z);
  boatView.update(sim.boat.x, sim.boat.z, sim.boat.pitch, sim.time);
  const grad = sim.wake.gradient(s.pos[0], s.pos[2]);
  skierView.update(s, sim.handle, sim.rope.dir, s.fallen, grad);

  const pyl = v3(sim.boat.pylon());
  const handleWorld = s.fallen ? null : skierView.handle.position.clone();
  const r = ropeView.update(dt, pyl, handleWorld, sim.rope.length, (x, z) => sim.wake.height(x, z), new THREE.Vector3(sim.boat.speed, 0, 0));
  if (s.fallen) skierView.setHandleFree(r.freeEnd, r.freeDir);

  // spray from the ski: rate from simulated speed / slip / edge
  if (!s.airborne && !s.fallen && s.spray > 0.05) {
    const n = Math.min(6, Math.floor(s.spray * 5 * (settings.quality === 'low' ? 0.5 : 1) + Math.random()));
    const fx = Math.cos(s.yaw), fz = Math.sin(s.yaw);
    const tail = SKI.length * 0.45;
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const out = 0.6 + Math.random() * 1.2 + Math.abs(s.vel[2]) * 0.15;
      spray.emit(s.pos[0] - fx * tail, s.pos[1] + 0.03, s.pos[2] - fz * tail + side * 0.1,
        s.vel[0] * 0.35 + (Math.random() - 0.5), 1.2 + Math.random() * 1.6 * s.spray, s.vel[2] * 0.5 + side * out * 0.7, 0.5 + Math.random() * 0.4, 0.07 + Math.random() * 0.06);
    }
  }
  // boat spray at the transom corners
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    spray.emit(sim.boat.x - 3.0, 0.15, sim.boat.z + side * 0.9, sim.boat.speed * 0.7, 0.8 + Math.random(), side * (0.8 + Math.random()), 0.4, 0.12);
  }
  spray.update(dt);

  const skierPos = v3(s.pos);
  camera.update(dt, skierPos, boatPos, s.airborne);
  water.update(sim.time, sim.wake, camera.cam.position.x + 30, camera.cam.position.z * 0.5);
  env.update(skierPos);
  renderer.render(scene, camera.cam);
  audio.update(sim.boat.speed, camera.cam.position.distanceTo(boatPos), Math.hypot(s.vel[0], s.vel[2]), s.spray, s.airborne, true);
  ui.hud(sim, settings.debug);
  if (comp) { $('restart').style.display = 'none'; course.bob(sim.time); }
  ui.compHud(comp, sim);
  $('btn-toe').textContent = sim.skier.toe ? 'Hands' : 'Toe';
  if (settings.debug) $('debug').textContent += `\nfps ${fps.v.toFixed(0)}  draw calls ${renderer.info.render.calls}`;

  function burst(n: number, up: number) {
    for (let i = 0; i < n; i++) spray.emit(s.pos[0], s.surfaceH + 0.05, s.pos[2], s.vel[0] * 0.3 + (Math.random() - 0.5) * 2, up * (0.5 + Math.random()), s.vel[2] * 0.3 + (Math.random() - 0.5) * 3, 0.7, 0.12);
  }
}

const replayWake = new WakeGenerator({ heightScale: 1, speedKmh: 30 });
function renderReplay(dt: number) {
  $('replay-tag').style.display = 'block';
  replayT! += dt * 0.5;
  if (replayT! > replay.end) { replayT = null; return; }
  const f = replay.at(replayT!) as Snap;
  replayWake.boatX = f.boatX; replayWake.boatZ = f.boatZ; replayWake.amp = f.amp; replayWake.transomOffset = sim.wake.transomOffset;
  const fake = { ...f, toe: f.toe, vel: [0, 0, 0] } as any;
  boatView.update(f.boatX, f.boatZ, f.boatPitch, f.t);
  skierView.update(fake, f.handle, f.ropeDir, f.fallen, replayWake.gradient(f.pos[0], f.pos[2]));
  const pyl = new THREE.Vector3(f.boatX - 0.3, 1.05, f.boatZ);
  const r = ropeView.update(dt * 0.5, pyl, f.fallen ? null : skierView.handle.position.clone(), f.ropeLen, (x, z) => replayWake.height(x, z), new THREE.Vector3(f.boatSpeed, 0, 0));
  if (f.fallen) skierView.setHandleFree(r.freeEnd, r.freeDir);
  // replay camera: slow orbit around the skier
  const a = f.t * 0.6;
  camera.cam.position.set(f.pos[0] - 4.5 * Math.cos(a), 2.0, f.pos[2] + 4.5 * Math.sin(a));
  camera.cam.lookAt(f.pos[0], f.pos[1] + 0.8, f.pos[2]);
  water.update(f.t, replayWake, f.pos[0] + 20, f.pos[2] * 0.5);
  env.update(new THREE.Vector3(f.pos[0], 0, f.pos[2]));
  renderer.render(scene, camera.cam);
}

// expose for automated tests (headless browser): read-only snapshot + scripted input hook
(window as any).__wski = { get sim() { return sim; }, input, settings, start, get fps() { return fps.v; }, demo: (trick: BotTrick, side: 1 | -1 = 1) => { demoBot = new WakeCutBot(side, 2.6, true, trick); }, get demoPhase() { return demoBot?.phase ?? null; } };

ui.showMenu(true);
if (!settings.tutorialSeen) ui.showTutorial(0, () => { settings.tutorialSeen = true; saveSettings(settings); });

// Android back button: open the pause menu instead of exiting; exit only from the menu.
App.addListener('backButton', () => {
  if ($('menu').style.display === 'none') { paused = true; ui.showMenu(true); } else App.exitApp();
}).catch(() => { /* running in a browser */ });
