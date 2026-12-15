import { SPEED_PRESETS, SPEED_MAX_KMH, SPEED_MIN_KMH, ROPE } from '../config';
import { FALL_TEXT } from '../core/types';
import type { Settings, Quality } from '../core/SettingsManager';
import { CAMERA_LABEL, CAMERA_MODES, CameraMode } from '../render/CameraController';
import type { Simulation } from '../sim/Simulation';
import type { TrickAttempt } from '../tricks/TrickRecognitionEngine';
import type { RunResult, ScoredTrick } from '../tricks/TrickScoringSystem';
import type { CompetitionManager } from '../game/CompetitionManager';
import { CareerManager, CHALLENGES, LEVELS } from '../game/CareerManager';
import { getTricks } from '../rules/trickDatabase';

const STATUS_TEXT: Record<string, string> = {
  basic: 'scored', reverse: 'reverse — scored', repeat: 'repeat — 0 (9.21a)', 'not-credited': 'no credit', 'out-of-time': 'after 20 s — 0 (9.17a)',
  positional: 'before entrance buoy — positional (9.07)', 'flip-limit': 'over 6 flips — 0 (9.19)', 'not-in-chart': 'not in chart', 'no-reverse-value': 'no reverse value',
};
const esc = (x: string) => x.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const $ = (id: string) => document.getElementById(id)!;

export class UIManager {
  private lastLanding = 0;
  career?: CareerManager;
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
    h.innerHTML = 'Waterski Tricks <small>IWWF Tricks — surface, wake, flips, toe-hold, stepovers, ski-line · official 2026 scoring</small>';
    c.appendChild(h);
    // hidden developer mode: tap the title 5 times
    let taps = 0; h.onclick = () => { if (++taps >= 5) { taps = 0; s.debug = !s.debug; this.onChange(); document.getElementById('btn-dbg')!.style.display = s.debug ? '' : 'none'; } };
    const nav = document.createElement('div'); nav.className = 'nav';
    for (const [t, fn] of [['Career', () => this.showCareer()], ['Athlete & stats', () => this.showAthlete()], ['Leaderboard', () => this.showLeaderboard()], ['Trick guide', () => this.showTrickGuide()], ['How to play', () => this.showTutorial(0)]] as [string, () => void][]) {
      const b = document.createElement('button'); b.textContent = t; b.onclick = fn; nav.appendChild(b);
    }
    c.appendChild(nav);
    c.appendChild(this.seg('Mode', [{ v: 'free', t: 'Free ski' }, { v: 'training', t: 'Training (slow-mo, replay)' }, { v: 'competition', t: 'Competition (2 × 20 s, official scoring)' }] as { v: Settings['mode']; t: string }[], () => s.mode, (v) => (s.mode = v)));
    c.appendChild(this.seg('Boat speed (game presets — Rule 9.03: skier\'s choice)', SPEED_PRESETS.map((p) => ({ v: p.kmh, t: `${p.label} ${p.kmh}` })), () => s.speedKmh, (v) => (s.speedKmh = v)));
    c.appendChild(this.range('Exact speed', SPEED_MIN_KMH, SPEED_MAX_KMH, 0.5, () => s.speedKmh, (v) => (s.speedKmh = v), (v) => `${v.toFixed(1)} km/h`));
    c.appendChild(this.range('Rope length (Rule 5.10: any length)', ROPE.minLength, ROPE.maxLength, 0.5, () => s.ropeLength, (v) => (s.ropeLength = v), (v) => `${v.toFixed(1)} m`));
    c.appendChild(this.range('Wake size (hull/ballast)', 0.6, 1.5, 0.05, () => s.wakeScale, (v) => (s.wakeScale = v), (v) => `${Math.round(v * 100)}%`));
    c.appendChild(this.seg('Balance', [{ v: 'normal', t: 'Normal (reflex help)' }, { v: 'pro', t: 'Pro (less reflex help)' }] as { v: Settings['difficulty']; t: string }[], () => s.difficulty, (v) => (s.difficulty = v)));
    c.appendChild(this.seg('Camera', CAMERA_MODES.map((m) => ({ v: m, t: CAMERA_LABEL[m] })) as { v: CameraMode; t: string }[], () => s.camera, (v) => (s.camera = v)));
    c.appendChild(this.seg('Graphics', (['low', 'medium', 'high'] as Quality[]).map((q) => ({ v: q, t: q[0].toUpperCase() + q.slice(1) })), () => s.quality, (v) => (s.quality = v)));
    c.appendChild(this.seg('Controls', [{ v: 'r', t: 'Stick left' }, { v: 'l', t: 'Stick right' }], () => (s.leftHanded ? 'l' : 'r'), (v) => (s.leftHanded = v === 'l')));
    c.appendChild(this.range('Stick sensitivity', 0.6, 1.8, 0.05, () => s.sensitivity, (v) => (s.sensitivity = v), (v) => v.toFixed(2)));
    c.appendChild(this.seg('Sound', [{ v: 'on', t: 'On' }, { v: 'off', t: 'Off' }], () => (s.sound ? 'on' : 'off'), (v) => (s.sound = v === 'on')));
    c.appendChild(this.seg('Menu music', [{ v: 'on', t: 'On' }, { v: 'off', t: 'Off' }], () => (s.music ? 'on' : 'off'), (v) => (s.music = v === 'on')));
    c.appendChild(this.seg('Haptics', [{ v: 'on', t: 'On' }, { v: 'off', t: 'Off' }], () => (s.haptics ? 'on' : 'off'), (v) => (s.haptics = v === 'on')));
    const go = document.createElement('button'); go.id = 'go'; go.textContent = 'SKI ▶'; go.onclick = () => this.onStart();
    c.appendChild(go);
    const n = document.createElement('div'); n.className = 'note';
    n.innerHTML = 'How to ski: drag the left stick sideways to lean and edge the ski; pull it down to lean back against the rope. Cut toward the wake, HOLD the right pad while you edge up the wake to load, and RELEASE at the top to pop. Over-lean, hit the wake badly or land sideways and you fall.<br>Surface tricks: quick sideways DRAG on the right pad rotates the ski (180, 360, 540, 720); let go to stop. Side slide = turn 90°, let go (stop), drag back. Keep the ski flat (stick centred) while turning or you catch an edge.<br><br>Wake tricks: cut hard at the wake, HOLD the pad to load, and while holding drag sideways (one step = 180°, up to 720°) or up = front flip / down = back flip. RELEASE at the top of the wake: the spin or flip starts with the pop. Turning before the pop is a pre-turn (0 points). In the air, hold the pad to tuck (spin faster), let go to open (slower) and land facing forward or backward.<br>Stepovers: hold STEP while you turn (leg over the line together with the turn) and let go before you land — WLB, WLO, WL5B; lift twice in a 540 for the double stepover. Ski-line: hold LINE in the air while spinning (ski over a tight line, high enough) — SLB, SLO… Twisting flips: drag up/down for the flip and sideways for the twist (BFLB, BFLO, FFLB…).<br>Toe-hold: press Toe while skiing straight — your free foot goes into the rope’s strap (hands free, one leg). Same turn and wake controls give the toe tricks (TS, TB, TF, TO, TBB, T5B, T5F, T7F, TWB … TW7B). No flips on the toe. Hands takes the handle back in your hands.<br>Keyboard: ←/→ lean, ↓ lean back, Space hold/release = load/pop, Q/E = turn (with Space held: spin wind-up; keys 1–4 = 180…720), R/F with Space = front/back flip, Z = stepover leg, X = ski-line. A mouse can drag the stick and pad too.<br>Rulebook: IWWF World Waterski Rules 2026 — trick values effective 1 Nov 2026 loaded (scoring not active yet).';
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

  /** Competition HUD: pass, distance to the entrance buoy, then the 20 s clock. */
  compHud(comp: CompetitionManager | null, sim: Simulation) {
    const el = $('comp');
    if (!comp) { el.textContent = ''; return; }
    const left = comp.timeLeft(sim);
    if (comp.phase === 'approach') el.innerHTML = `PASS ${comp.pass} · entrance buoy in <b>${Math.max(0, comp.toEntry(sim)).toFixed(0)} m</b>`;
    else if (comp.phase === 'in-pass') el.innerHTML = `PASS ${comp.pass} · <b>${left!.toFixed(1)}</b> s`;
    else el.innerHTML = `PASS ${comp.pass} · over`;
  }

  private rows(ts: ScoredTrick[]) {
    if (!ts.length) return '<tr><td class="muted">No tricks</td></tr>';
    return ts.map((t) => `<tr><td>${t.completeTime >= 0 ? t.completeTime.toFixed(1) + ' s' : '—'}</td><td><b>${esc(t.label)}</b> ${esc(t.direction ?? '')}</td>` +
      `<td class="${t.points > 0 ? 'ok' : 'no'}">${esc(STATUS_TEXT[t.status] ?? t.status)}${t.note && t.status === 'not-credited' ? '<br><span class="muted">' + esc(t.note) + '</span>' : ''}</td><td class="p">${t.points}</td></tr>`).join('');
  }

  showOverlay(html: string, buttons: { t: string; alt?: boolean; on: () => void }[]) {
    const o = $('overlay'); o.style.display = 'flex';
    $('overlay-card').innerHTML = html + '<div class="btns"></div>';
    const b = $('overlay-card').querySelector('.btns')!;
    for (const x of buttons) { const el = document.createElement('button'); el.textContent = x.t; if (x.alt) el.className = 'alt'; el.onclick = x.on; b.appendChild(el); }
  }
  hideOverlay() { $('overlay').style.display = 'none'; }

  passOver(pass: 1 | 2, r: RunResult, fell: boolean, lost: boolean, speeds: number[], onSpeed: (v: number) => void, onNext: () => void) {
    const p = r.passes[pass - 1];
    let speed = this.settings.speedKmh;
    const speedBtns = speeds.map((v) => `<button data-v="${v}" style="margin:2px;padding:8px 10px;border-radius:8px;border:1px solid #fff4;background:${v === speed ? 'var(--accent)' : '#ffffff14'};color:${v === speed ? '#111' : 'inherit'}">${v} km/h</button>`).join('');
    this.showOverlay(`<h2>Pass ${pass} · <b>${p.points}</b> points</h2>
      <div class="muted">${lost ? 'Fell before the pass started — pass lost (9.06a).' : fell ? 'The pass ended with a fall (9.08b).' : '20-second pass complete.'} Pass 2 runs the other way down the lake (9.09).</div>
      <table>${this.rows(p.tricks)}</table>
      <div class="muted">Speed for pass 2 (your choice, 9.10):</div><div id="p2speed">${speedBtns}</div>`,
      [{ t: 'Start pass 2 ▶', on: onNext }]);
    $('p2speed').querySelectorAll('button').forEach((b) => (b as HTMLButtonElement).onclick = () => { speed = Number((b as HTMLElement).dataset.v); onSpeed(speed); this.passOver(pass, r, fell, lost, speeds, onSpeed, onNext); });
  }

  results(r: RunResult, field: { name: string; score: number }[], personalBest: number, onAgain: () => void, onMenu: () => void) {
    const all = [...field, { name: 'You', score: r.total }].sort((a, b) => b.score - a.score);
    const rank = all.findIndex((x) => x.name === 'You') + 1;
    const best = r.best ? `${esc(r.best.label)} (${r.best.points})` : '—';
    const pb = r.total > personalBest ? `<span class="ok">New personal best!</span>` : `Personal best: ${personalBest}`;
    this.showOverlay(`<h2>Total <b>${r.total}</b> · place ${rank} of ${all.length}</h2>
      <div class="muted">Pass 1: ${r.passes[0].points} · Pass 2: ${r.passes[1].points} · flips scored ${r.flipsScored}/6 · highest-value trick ${best} · ${pb}</div>
      <h3 style="margin:10px 0 0">Pass 1</h3><table>${this.rows(r.passes[0].tricks)}</table>
      <h3 style="margin:6px 0 0">Pass 2</h3><table>${this.rows(r.passes[1].tricks)}</table>
      <h3 style="margin:6px 0 0">Standings</h3><table>${all.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td class="p">${x.score}</td></tr>`).join('')}</table>
      <div class="muted">Other skiers are a simulated field for this speed, not real athletes or results. Scoring: IWWF 2026 Rule 9, trick values effective 1 Nov 2026, 1 ski.</div>`,
      [{ t: 'Ski again', on: onAgain }, { t: 'Menu', alt: true, on: onMenu }]);
  }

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
  private back() { this.hideOverlay(); }

  showCareer() {
    const k = this.career!; const lvl = k.level;
    const rows = CHALLENGES.map((list, i) => `<h3 style="margin:8px 0 2px">${LEVELS[i]} ${i < lvl ? '✓' : i === lvl ? '← current' : '🔒'}</h3><table>` +
      list.map((c) => `<tr><td class="${k.done.has(c.id) ? 'ok' : i > lvl ? 'muted' : ''}">${k.done.has(c.id) ? '✓' : '○'} ${esc(c.text)}</td></tr>`).join('') + '</table>').join('');
    this.showOverlay(`<h2>Career · <b>${LEVELS[lvl]}</b></h2><div class="muted">Complete every challenge of a level to reach the next. Levels unlock the evening lake and new vest and ski colours (Athlete). Challenges count in free ski, training and competition.</div>${rows}`, [{ t: 'Back', on: () => this.back() }]);
  }

  showAthlete() {
    const k = this.career!; const st = k.stats; const un = k.unlocked();
    const sw = (arr: string[], cur: string, key: 'vest' | 'ski') => arr.map((c) => `<button data-k="${key}" data-c="${c}" style="width:40px;height:40px;border-radius:50%;margin:3px;background:${c};border:3px solid ${c === cur ? '#f2c230' : '#fff4'}"></button>`).join('');
    const lakes = ['day', 'evening'].map((l) => `<button data-k="lake" data-c="${l}" ${un.lakes.has(l) ? '' : 'disabled'} style="margin:3px;padding:8px 12px;border-radius:8px;border:1px solid #fff4;background:${this.settings.lake === l ? 'var(--accent)' : '#ffffff14'};color:${this.settings.lake === l ? '#111' : 'inherit'}">${l === 'day' ? 'Day lake' : 'Evening lake' + (un.lakes.has(l) ? '' : ' 🔒 Advanced')}</button>`).join('');
    const top = Object.entries(st.perTrick).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c, n]) => `${esc(c)} ×${n}`).join(' · ') || '—';
    this.showOverlay(`<h2>Athlete</h2>
      <div class="muted">Vest</div>${sw(un.vests, this.settings.vest, 'vest')}
      <div class="muted">Ski</div>${sw(un.skis, this.settings.ski, 'ski')}
      <div class="muted">Lake</div>${lakes}
      <h3 style="margin:10px 0 2px">Statistics</h3><table>
      <tr><td>Tricks attempted</td><td class="p">${st.tricks}</td></tr><tr><td>Credited</td><td class="p">${st.credited}</td></tr><tr><td>Failed</td><td class="p">${st.failed}</td></tr>
      <tr><td>Success rate</td><td class="p">${(k.successRate * 100).toFixed(0)}%</td></tr><tr><td>Competitions</td><td class="p">${st.runs}</td></tr>
      <tr><td>Best score</td><td class="p">${st.bestScore}</td></tr><tr><td>Best pass</td><td class="p">${st.bestPass}</td></tr><tr><td>Average score</td><td class="p">${k.averageScore.toFixed(0)}</td></tr>
      <tr><td>Wins (vs simulated field)</td><td class="p">${st.wins}</td></tr></table>
      <div class="muted">Most credited tricks: ${top}</div>`, [{ t: 'Back', on: () => this.back() }]);
    $('overlay-card').querySelectorAll('button[data-k]').forEach((b) => (b as HTMLButtonElement).onclick = () => {
      const el = b as HTMLElement; (this.settings as any)[el.dataset.k!] = el.dataset.c; this.onChange(); this.showAthlete();
    });
  }

  showLeaderboard() {
    const lb = this.career!.stats.leaderboard;
    this.showOverlay(`<h2>Leaderboard</h2><div class="muted">Your best competition runs on this device (online leaderboards are not built — no server yet).</div><table>${lb.length ? lb.map((x, i) => `<tr><td>${i + 1}</td><td>${x.date}</td><td>${x.speed} km/h</td><td class="p">${x.score}</td></tr>`).join('') : '<tr><td class="muted">No competitions yet</td></tr>'}</table>`, [{ t: 'Back', on: () => this.back() }]);
  }

  showTrickGuide() {
    const how: Record<string, string> = {
      surface: 'Quick sideways drag on the pad (no load) turns the ski; let go to stop. Keep the stick centred.',
      wake: 'Cut at the wake, HOLD the pad, drag sideways (each step 180°), release at the top. Tuck in the air to rotate faster.',
      flip: 'Cut hard, HOLD the pad, drag DOWN (back) or UP (front), sideways adds a twist; release at the top, tuck to finish.',
    };
    const rows = getTricks().map((t) => `<tr><td><b>${esc(t.code)}</b></td><td>${esc(t.chartText)}${t.hold === 'toe' ? ' · toe' : ''}${t.stepover ? ' · STEP' : ''}${t.skiLine ? ' · LINE' : ''}</td><td class="p">${t.oneSki.bas ?? '—'}</td><td class="p">${t.oneSki.rev ?? '—'}</td></tr>`).join('');
    this.showOverlay(`<h2>Trick guide</h2><div class="muted">${esc(how.surface)}<br>${esc(how.wake)}<br>${esc(how.flip)}<br>Toe tricks: press Toe first. Stepovers: hold STEP with the turn. Ski-line: hold LINE in the air.</div>
      <table><tr><td class="muted">Code</td><td class="muted">Trick (IWWF 2026 9.22)</td><td class="muted p">1 ski</td><td class="muted p">reverse</td></tr>${rows}</table>`, [{ t: 'Back', on: () => this.back() }]);
  }

  showTutorial(i: number, onDone?: () => void) {
    const pages = [
      ['1 · Ski and cut', 'Drag anywhere on the LEFT half: sideways leans and edges the ski, pulling down leans back against the rope. Lean the other way to cut back across the wake. Over-lean or lean forward under load and you fall.'],
      ['2 · Load and pop', 'HOLD the round pad on the right while you edge up the wake — that loads your legs. RELEASE at the top of the wake to pop into the air. Land facing forward or backward.'],
      ['3 · Turns, spins and flips', 'On flat water: a quick sideways drag on the pad turns the ski (180, 360, side slide). On the wake: hold the pad, then drag sideways (180° steps) or up/down (front/back flip), release at the top. In the air hold to tuck (faster), let go to open (slower).'],
      ['4 · Toe-hold, stepovers, ski-line', 'Toe puts your free foot in the rope’s strap. Hold STEP during a turn for a stepover; hold LINE in the air for a ski-line. Competition mode: two 20-second passes, official IWWF scoring.'],
    ];
    const [h, b] = pages[i];
    this.showOverlay(`<h2>${esc(h)}</h2><p style="font-size:16px;line-height:1.5">${esc(b)}</p><div class="muted">${i + 1} / ${pages.length}</div>`,
      i < pages.length - 1 ? [{ t: 'Next', on: () => this.showTutorial(i + 1, onDone) }, { t: 'Skip', alt: true, on: () => { this.back(); onDone?.(); } }]
        : [{ t: 'Got it', on: () => { this.back(); onDone?.(); } }]);
  }

  clearTricks() { this.recent = []; $('tlog').innerHTML = ''; $('trick').textContent = ''; }
}
