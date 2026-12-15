import { SPEED_PRESETS, SPEED_MAX_KMH, SPEED_MIN_KMH, ROPE } from '../config';
import { FALL_TEXT } from '../core/types';
import type { Settings, Quality } from '../core/SettingsManager';
import { CAMERA_LABEL, CAMERA_MODES, CameraMode } from '../render/CameraController';
import type { Simulation } from '../sim/Simulation';
import type { TrickAttempt } from '../tricks/TrickRecognitionEngine';

const $ = (id: string) => document.getElementById(id)!;

export class UIManager {
  private lastLanding = 0;
  constructor(private settings: Settings, private onStart: () => void, private onChange: () => void) {}

  showMenu(show: boolean) { $('menu').style.display = show ? 'flex' : 'none'; if (show) this.buildMenu(); }

  private seg<T extends string | number>(label: string, opts: { v: T; t: string }[], get: () => T, set: (v: T) => void) {
    const f = document.createElement('div'); f.className = 'field';
    f.innerHTML = `<label>${label}</label>`;
    const row = document.createElement('div'); row.className = 'seg';
    for (const o of opts) {
      const b = document.createElement('button'); b.textContent = o.t; b.className = get() === o.v ? 'on' : '';
      b.onclick = () => { set(o.v); this.onChange(); this.buildMenu(); };
      row.appendChild(b);
    }
    f.appendChild(row); return f;
  }

  private range(label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string) {
    const f = document.createElement('div'); f.className = 'field';
    const l = document.createElement('label'); l.textContent = `${label}: ${fmt(get())}`;
    const r = document.createElement('input'); r.type = 'range'; r.min = String(min); r.max = String(max); r.step = String(step); r.value = String(get());
    r.oninput = () => { set(Number(r.value)); l.textContent = `${label}: ${fmt(get())}`; this.onChange(); };
    f.append(l, r); return f;
  }

  buildMenu() {
    const s = this.settings;
    const c = $('menu-card'); c.innerHTML = '';
    const h = document.createElement('h1');
    h.innerHTML = 'Waterski Tricks <small>Skiing, surface tricks, wake spins and flips (practice) — official pass scoring and toe-hold come next</small>';
    c.appendChild(h);
    // hidden developer mode: tap the title 5 times
    let taps = 0; h.onclick = () => { if (++taps >= 5) { taps = 0; s.debug = !s.debug; this.onChange(); document.getElementById('btn-dbg')!.style.display = s.debug ? '' : 'none'; } };
    c.appendChild(this.seg('Boat speed (game presets — Rule 9.03: skier\'s choice)', SPEED_PRESETS.map((p) => ({ v: p.kmh, t: `${p.label} ${p.kmh}` })), () => s.speedKmh, (v) => (s.speedKmh = v)));
    c.appendChild(this.range('Exact speed', SPEED_MIN_KMH, SPEED_MAX_KMH, 0.5, () => s.speedKmh, (v) => (s.speedKmh = v), (v) => `${v.toFixed(1)} km/h`));
    c.appendChild(this.range('Rope length (Rule 5.10: any length)', ROPE.minLength, ROPE.maxLength, 0.5, () => s.ropeLength, (v) => (s.ropeLength = v), (v) => `${v.toFixed(1)} m`));
    c.appendChild(this.range('Wake size (hull/ballast)', 0.6, 1.5, 0.05, () => s.wakeScale, (v) => (s.wakeScale = v), (v) => `${Math.round(v * 100)}%`));
    c.appendChild(this.seg('Balance', [{ v: 'normal', t: 'Normal (reflex help)' }, { v: 'pro', t: 'Pro (less reflex help)' }] as { v: Settings['difficulty']; t: string }[], () => s.difficulty, (v) => (s.difficulty = v)));
    c.appendChild(this.seg('Camera', CAMERA_MODES.map((m) => ({ v: m, t: CAMERA_LABEL[m] })) as { v: CameraMode; t: string }[], () => s.camera, (v) => (s.camera = v)));
    c.appendChild(this.seg('Graphics', (['low', 'medium', 'high'] as Quality[]).map((q) => ({ v: q, t: q[0].toUpperCase() + q.slice(1) })), () => s.quality, (v) => (s.quality = v)));
    c.appendChild(this.seg('Controls', [{ v: 'r', t: 'Stick left' }, { v: 'l', t: 'Stick right' }], () => (s.leftHanded ? 'l' : 'r'), (v) => (s.leftHanded = v === 'l')));
    c.appendChild(this.range('Stick sensitivity', 0.6, 1.8, 0.05, () => s.sensitivity, (v) => (s.sensitivity = v), (v) => v.toFixed(2)));
    c.appendChild(this.seg('Haptics', [{ v: 'on', t: 'On' }, { v: 'off', t: 'Off' }], () => (s.haptics ? 'on' : 'off'), (v) => (s.haptics = v === 'on')));
    const go = document.createElement('button'); go.id = 'go'; go.textContent = 'SKI ▶'; go.onclick = () => this.onStart();
    c.appendChild(go);
    const n = document.createElement('div'); n.className = 'note';
    n.innerHTML = 'How to ski: drag the left stick sideways to lean and edge the ski; pull it down to lean back against the rope. Cut toward the wake, HOLD the right pad while you edge up the wake to load, and RELEASE at the top to pop. Over-lean, hit the wake badly or land sideways and you fall.<br>Surface tricks: quick sideways DRAG on the right pad rotates the ski (180, 360, 540, 720); let go to stop. Side slide = turn 90°, let go (stop), drag back. Keep the ski flat (stick centred) while turning or you catch an edge.<br><br>Wake tricks: cut hard at the wake, HOLD the pad to load, and while holding drag sideways (one step = 180°, up to 720°) or up = front flip / down = back flip. RELEASE at the top of the wake: the spin or flip starts with the pop. Turning before the pop is a pre-turn (0 points). In the air, hold the pad to tuck (spin faster), let go to open (slower) and land facing forward or backward.<br>Keyboard: ←/→ lean, ↓ lean back, Space hold/release = load/pop, Q/E = turn (with Space held: spin wind-up; keys 1–4 = 180…720), R/F with Space = front/back flip. A mouse can drag the stick and pad too.<br>Rulebook: IWWF World Waterski Rules 2026 — trick values effective 1 Nov 2026 loaded (scoring not active yet).';
    c.appendChild(n);
  }

  hud(sim: Simulation, debug: boolean) {
    const t = sim.telemetry();
    $('spd').textContent = t.boatKmh.toFixed(1);
    ($('tension').firstElementChild as HTMLElement).style.width = `${Math.min(100, (t.tensionBW / 2.4) * 100)}%`;
    $('tn').textContent = `rope ${Math.round(t.tension)} N`;
    let st = '';
    if (t.fallen) st = `FALL — ${FALL_TEXT[t.fallReason]}`;
    else if (t.airborne) st = `AIR ${t.airTime.toFixed(2)} s`;
    else if (sim.time - this.lastLanding < 1.2 && sim.skier.lastAirTime > 0.15) st = `Landed · air ${sim.skier.lastAirTime.toFixed(2)} s`;
    if (!$('state').dataset.toast) $('state').textContent = st;
    $('restart').style.display = t.fallen && sim.skier.fallTimer > 0.6 ? 'block' : 'none';
    const dbg = $('debug');
    dbg.style.display = debug ? 'block' : 'none';
    if (debug) {
      dbg.textContent = [
        `t ${t.t.toFixed(2)}  boat ${t.boatKmh.toFixed(1)} km/h`,
        `skier v ${t.skierSpeed.toFixed(2)} m/s  lat ${t.lateral.toFixed(2)} m  vz ${t.lateralVel.toFixed(2)}`,
        `yaw ${t.yawDeg.toFixed(1)}°  ω ${t.yawRateDeg.toFixed(0)}°/s`,
        `roll ${t.rollDeg.toFixed(1)}° (eq ${t.rollEqDeg.toFixed(1)})  pitch ${t.pitchDeg.toFixed(1)}° (eq ${t.pitchEqDeg.toFixed(1)})`,
        `edge ${(t.edgeEngagement * 100).toFixed(0)}%  slip ${t.slipDeg.toFixed(1)}°`,
        `rope ${t.tension.toFixed(0)} N (${t.tensionBW.toFixed(2)} BW)  len ${sim.rope.length.toFixed(1)}  dist ${sim.rope.distance.toFixed(2)}`,
        `height ${t.height.toFixed(2)} m  vy ${t.vy.toFixed(2)}  air ${t.airborne}`,
        `wake ${t.wakeRegion}  half-width ${t.wakeHalfWidth.toFixed(2)} m  amp ${sim.wake.amp.toFixed(2)} m`,
        `load ${(t.crouch * 100).toFixed(0)}%  g_eff ${sim.skier.gEff.toFixed(1)}`,
        `trick ${sim.tricks.phase}  facing ${sim.tricks.facing}  rel ${(sim.skier.relYaw * 57.3).toFixed(0)}°  rot ${sim.tricks.current ? sim.tricks.current.rotationDeg.toFixed(0) + '°' : '—'}`,
        `last: ${sim.tricks.scoringLog[sim.tricks.scoringLog.length - 1] ?? '—'}`,
        `fall ${t.fallReason}`,
      ].join('\n');
    }
  }

  noteLanding(time: number) { this.lastLanding = time; }

  private trickTimer = 0;
  private recent: string[] = [];
  /** Feedback shows what was MEASURED (rotation, stop, fall) — not just a verdict. */
  trickResult(a: TrickAttempt) {
    const el = $('trick');
    const name = a.code ? `${a.reverse ? 'R' : ''}${a.code}` : 'No trick';
    if (a.credited) {
      el.className = 'ok';
      el.innerHTML = `${name} ✓ ${a.value ?? ''}<small>${a.direction} · ${Math.abs(a.rotationDeg).toFixed(0)}° measured · trick credited (practice)</small>`;
    } else {
      el.className = 'no';
      el.innerHTML = `${name} ✗<small>${a.reasons.join(' · ')} (${Math.abs(a.rotationDeg).toFixed(0)}° measured)</small>`;
    }
    clearTimeout(this.trickTimer);
    this.trickTimer = window.setTimeout(() => { el.textContent = ''; }, 2600);
    this.recent.unshift(a.credited ? `${name} ✓ ${a.value ?? ''}` : `${name} ✗`);
    this.recent = this.recent.slice(0, 5);
    $('tlog').innerHTML = this.recent.join('<br>');
  }
  private toastTimer = 0;
  toast(msg: string) {
    const el = $('state');
    el.dataset.toast = msg; el.textContent = msg;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { delete el.dataset.toast; }, 2200);
  }
  clearTricks() { this.recent = []; $('tlog').innerHTML = ''; $('trick').textContent = ''; }
}
