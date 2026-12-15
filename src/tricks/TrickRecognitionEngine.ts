import { findTrick, DEFAULT_VERSION, RulebookVersion, trickValue } from '../rules/trickDatabase';
import type { Simulation } from '../sim/Simulation';
import { wrap } from '../core/vec';

/**
 * Recognises tricks from MEASURED motion only (yaw relative to travel, yaw rate, airborne state,
 * falls) — never from buttons or animations.
 *
 * Rule 9.21a: "A trick is any activity which occurs between two hesitations."
 * Hesitation = ski steady within ±hesTol of forward (F) or backward (B) for ≥ hesTime.
 * Between hesitations we integrate the rotation, record the extreme offset, any stop while
 * sideways (side slides, 9.21c), airborne time, wake crossing and falls.
 *
 * Milestone 2 classifies SURFACE tricks (hand-held): S, B, F, O, BB, 5B, 5F, 7F, 7B.
 * Airborne attempts are recorded as 'wake-attempt' and left to Milestone 3.
 */
export type Facing = 'F' | 'B';
export type TrickPhase = 'stable' | 'rotating' | 'pending-credit';

export interface TrickAttempt {
  id: number;
  startTime: number; endTime: number;
  /** when the trick was completed: landing for airborne tricks, reaching the end orientation for surface tricks (9.15) */
  completeTime: number;
  landTime: number | null;
  startFacing: Facing; endFacing: Facing | null;
  rotationDeg: number; // signed integrated yaw rotation (+ = clockwise from above / toward the right)
  maxOffsetDeg: number; // largest |offset| from the start orientation
  peakYawRateDeg: number;
  stoppedSideways: boolean; stopSide: number;
  airborne: boolean; maxAir: number;
  takeoffOffsetDeg: number | null; // rotation already done when the ski left the water (pre-turn check)
  crossedCrest: boolean; // binding passed over a wake crest while airborne (9.21d)
  flipDeg: number; // somersault at landing (+ = forward along the travel direction)
  maxFlipDeg: number; feetAboveHead: boolean;
  category: 'surface' | 'wake' | 'flip' | null;
  hold: 'hand' | 'toe';
  toeTouch?: boolean;
  quiet?: boolean; // not shown to the player (plain wake jump)
  minTension: number; maxTension: number;
  code: string | null;
  direction: 'right' | 'left' | null;
  reverse: boolean;
  credited: boolean | null; // null while waiting for the recovery window
  reasons: string[];
  value: number | null;
  log: string[];
}

export const RECOG = {
  hesTol: 25, // ° from F/B
  hesRate: 40, // °/s
  hesTime: 0.15, // s
  startOffset: 20, // ° from start orientation before a trick is considered started
  rotTol: 35, // ° tolerance on 180·n
  sideSlideMin: 70, sideSlideMax: 115,
  stopRate: 45, stopTime: 0.1,
  preTurnDeg: 30, // rotation already done at takeoff that counts as a pre-turn
  flipTol: 60, // ° tolerance on a complete somersault
  recoveryTime: 0.8, // s the skier must stay up (skiing position) after completion — 9.16a / 9.17b
};

export class TrickRecognitionEngine {
  phase: TrickPhase = 'stable';
  facing: Facing = 'F';
  attempts: TrickAttempt[] = [];
  current: TrickAttempt | null = null;
  pending: TrickAttempt[] = [];
  scoringLog: string[] = [];
  onResult?: (a: TrickAttempt) => void;
  private lastRel = 0;
  private unwrapped = 0;
  private startUnwrapped = 0;
  private steadyT = 0;
  private stopT = 0;
  private nextId = 1;
  private init = false;
  private lastFlipSigned = 0;
  private lastLat = 0;
  private lastPop = 0;
  private popOffsetStable: number | null = null;
  private lastPopT = 0;
  private spanMin = 0; private spanMax = 0; private spanHw = 0;
  /** lateral span of the current flight, starting at the last point on the water */
  private crossTrack(sim: Simulation, onWater: boolean) {
    const w = sim.wake, x = sim.skier.pos[0];
    const z = Math.abs(sim.skier.pos[2] - w.boatZ);
    if (onWater) { this.spanMin = this.spanMax = z; this.spanHw = w.crestHalfWidth(w.distBehind(x)); return; }
    this.spanMin = Math.min(this.spanMin, z); this.spanMax = Math.max(this.spanMax, z);
  }
  private takeoffLat = 0;

  constructor(public skis: 1 | 2 = 1, public version: RulebookVersion = DEFAULT_VERSION) {}

  /** New run (restart): forget the previous run's attempts. */
  reset() {
    this.phase = 'stable'; this.current = null; this.pending = []; this.init = false; this.steadyT = 0;
    this.attempts = []; this.scoringLog = [];
  }

  update(sim: Simulation, dt: number) {
    const s = sim.skier;
    const t = sim.time;
    // credit window for completed attempts: a fall within the recovery window cancels credit (9.17b)
    for (const p of this.pending) {
      if (s.fallen) this.finalise(p, false, 'fell as a result of the trick');
      else if (t - p.endTime >= RECOG.recoveryTime) this.finalise(p, true);
    }
    this.pending = this.pending.filter((p) => p.credited === null);

    if (s.fallen) {
      if (this.current) { this.current.reasons.push('fall during the trick'); this.close(this.current, t, null, false); }
      this.init = false;
      return;
    }
    const speed = Math.hypot(s.vel[0], s.vel[2]);
    if (speed < 2) return;
    if (!s.airborne) this.lastLat = s.pos[2] - sim.wake.boatZ;
    const rel = wrap(s.yaw - Math.atan2(s.vel[2], s.vel[0]));
    if (!this.init) { this.init = true; this.lastPop = s.popCount; this.lastRel = rel; this.unwrapped = rel; this.facing = Math.abs(rel) > Math.PI / 2 ? 'B' : 'F'; this.startUnwrapped = this.unwrapped; }
    this.unwrapped += wrap(rel - this.lastRel);
    this.lastRel = rel;
    const relDeg = (rel * 180) / Math.PI;
    const rateDeg = (s.yawRate * 180) / Math.PI;
    const nearF = Math.abs(relDeg) < RECOG.hesTol, nearB = 180 - Math.abs(relDeg) < RECOG.hesTol;
    const steady = (nearF || nearB) && Math.abs(rateDeg) < RECOG.hesRate && !s.airborne;
    this.steadyT = steady ? this.steadyT + dt : 0;
    const offsetDeg = ((this.unwrapped - this.startUnwrapped) * 180) / Math.PI;

    if (this.phase !== 'rotating') {
      if (s.popCount !== this.lastPop) { this.lastPop = s.popCount; this.popOffsetStable = offsetDeg; this.lastPopT = t; }
      if (this.steadyT >= RECOG.hesTime) { this.facing = nearF ? 'F' : 'B'; this.startUnwrapped = this.unwrapped - (nearF ? rel : wrap(rel - Math.PI)); }
      if (Math.abs(offsetDeg) > RECOG.startOffset || s.airborne) {
        this.phase = 'rotating';
        this.current = {
          id: this.nextId++, startTime: t, endTime: t, completeTime: t, landTime: null, startFacing: this.facing, endFacing: null,
          rotationDeg: 0, maxOffsetDeg: 0, peakYawRateDeg: 0, stoppedSideways: false, stopSide: 0,
          airborne: false, maxAir: 0, takeoffOffsetDeg: null, crossedCrest: false, flipDeg: 0, maxFlipDeg: 0, feetAboveHead: false, category: null, hold: s.hold,
          minTension: sim.rope.tension, maxTension: sim.rope.tension,
          code: null, direction: null, reverse: false, credited: null, reasons: [], value: null, log: [],
        };
        this.current.log.push(`${t.toFixed(2)} start from ${this.facing} (offset ${offsetDeg.toFixed(0)}°)`);
        if (this.popOffsetStable !== null && t - this.lastPopT < 0.5) { this.current.takeoffOffsetDeg = this.popOffsetStable; }
        this.popOffsetStable = null;
        this.stopT = 0;
      }
      return;
    }
    // rotating
    const c = this.current!;
    c.rotationDeg = offsetDeg;
    c.maxOffsetDeg = Math.max(c.maxOffsetDeg, Math.abs(offsetDeg));
    c.peakYawRateDeg = Math.max(c.peakYawRateDeg, Math.abs(rateDeg));
    if (s.hold !== c.hold && !c.reasons.includes('changed hold during the trick')) c.reasons.push('changed hold during the trick');
    if (s.events.length && s.events[s.events.length - 1] === 'toe-foot-touch' && !c.toeTouch) { c.toeTouch = true; c.log.push(`${t.toFixed(2)} strap foot touched the ski`); }
    c.minTension = Math.min(c.minTension, sim.rope.tension); c.maxTension = Math.max(c.maxTension, sim.rope.tension);
    if (s.popCount !== this.lastPop) { this.lastPop = s.popCount; if (c.takeoffOffsetDeg === null) { c.takeoffOffsetDeg = offsetDeg; c.log.push(`${t.toFixed(2)} pop, rotation already ${offsetDeg.toFixed(0)}°`); } }
    if (!s.airborne) this.crossTrack(sim, true);
    if (s.airborne) {
      this.crossTrack(sim, false);
      if (!c.airborne) {
        if (c.takeoffOffsetDeg === null) c.takeoffOffsetDeg = offsetDeg;
        this.takeoffLat = this.lastLat;
        c.log.push(`${t.toFixed(2)} takeoff, rotation already ${offsetDeg.toFixed(0)}°`);
      }
      c.airborne = true; c.maxAir = Math.max(c.maxAir, s.airTime);
      // across the crest: the airborne span (from the last water contact) covers the crest line
      if (this.spanMin <= this.spanHw && this.spanMax >= this.spanHw && !c.crossedCrest) { c.log.push(`${t.toFixed(2)} crossed a wake crest in the air`); c.crossedCrest = true; }
      // somersault measured from the body, signed along the travel direction
      const fdeg = (s.flipAngle * 180) / Math.PI * (Math.abs(s.relYaw) > Math.PI / 2 ? -1 : 1);
      c.maxFlipDeg = Math.max(c.maxFlipDeg, Math.abs(fdeg));
      const a = Math.abs(fdeg) % 360;
      if (a > 120 && a < 240) c.feetAboveHead = true; // inverted: both feet above the head (9.21g)
      this.lastFlipSigned = fdeg;
    } else if (c.airborne && this.lastFlipSigned !== 0) {
      c.flipDeg = this.lastFlipSigned; this.lastFlipSigned = 0;
    }
    if (!s.airborne && c.airborne && c.landTime === null) c.landTime = t;
    const absOff = Math.abs(offsetDeg);
    if (absOff >= RECOG.sideSlideMin && absOff <= RECOG.sideSlideMax && Math.abs(rateDeg) < RECOG.stopRate) {
      this.stopT += dt;
      if (this.stopT >= RECOG.stopTime && !c.stoppedSideways) { c.stoppedSideways = true; c.stopSide = Math.sign(offsetDeg); c.log.push(`${t.toFixed(2)} stop at ${offsetDeg.toFixed(0)}°`); }
    } else this.stopT = 0;
    if (this.steadyT >= RECOG.hesTime) this.close(c, t, nearF ? 'F' : 'B', true);
  }

  private close(c: TrickAttempt, t: number, end: Facing | null, upright: boolean) {
    c.endTime = t; c.endFacing = end;
    c.completeTime = c.landTime ?? Math.max(c.startTime, t - RECOG.hesTime);
    this.phase = 'stable'; this.current = null;
    if (end) { this.facing = end; this.startUnwrapped = this.unwrapped - (end === 'F' ? this.lastRel : wrap(this.lastRel - Math.PI)); }
    this.classify(c, upright);
    this.attempts.push(c);
    if (c.credited === null) this.pending.push(c); else this.emit(c);
  }

  private classify(c: TrickAttempt, upright: boolean) {
    const R = c.rotationDeg, absR = Math.abs(R);
    c.direction = R > 0 ? 'right' : 'left';
    c.log.push(`end ${c.endFacing ?? '—'} rotation ${R.toFixed(0)}° max offset ${c.maxOffsetDeg.toFixed(0)}° peak ${c.peakYawRateDeg.toFixed(0)}°/s air ${c.airborne}`);
    if (!upright) { c.credited = false; return; }
    if (c.airborne) { this.classifyAir(c); if (c.credited === false || !c.code) return; this.finishLabel(c); return; }
    c.category = 'surface';
    const n = Math.round(absR / 180);
    if (n === 0) {
      // return to the starting orientation: only a side slide can be credited
      if (c.maxOffsetDeg < RECOG.sideSlideMin) { c.reasons.push(`insufficient rotation for a side slide (${c.maxOffsetDeg.toFixed(0)}° < ${RECOG.sideSlideMin}°)`); c.credited = false; return; }
      if (c.maxOffsetDeg > RECOG.sideSlideMax) { c.reasons.push(`over-rotated side slide (${c.maxOffsetDeg.toFixed(0)}°)`); c.credited = false; return; }
      if (!c.stoppedSideways) { c.reasons.push('side slide without a stop at 90° (9.21c)'); c.credited = false; return; }
      c.code = 'S'; c.direction = c.stopSide > 0 ? 'right' : 'left';
    } else {
      if (Math.abs(absR - n * 180) > RECOG.rotTol) { c.reasons.push(`rotation ${absR.toFixed(0)}° is not a whole 180° multiple`); c.credited = false; return; }
      if (n > 4) { c.reasons.push(`${n * 180}° surface turn is not in the chart`); c.credited = false; return; }
      const expectEnd: Facing = n % 2 === 0 ? c.startFacing : c.startFacing === 'F' ? 'B' : 'F';
      if (c.endFacing !== expectEnd) { c.reasons.push('end orientation does not match the rotation'); c.credited = false; return; }
      const codes: Record<string, string> = { '1F': 'B', '1B': 'F', '2F': 'O', '2B': 'BB', '3F': '5B', '3B': '5F', '4F': '7F', '4B': '7B' };
      c.code = codes[`${n}${c.startFacing}`];
    }
    this.finishLabel(c);
  }

  /** Toe-hold versions of the hand codes (9.22). null = not in the chart. */
  static TOE_CODE: Record<string, string | null> = {
    S: 'TS', B: 'TB', F: 'TF', O: 'TO', BB: 'TBB', '5B': 'T5B', '5F': 'T5F', '7F': 'T7F', '7B': null,
    WB: 'TWB', WF: 'TWF', WO: 'TWO', WBB: 'TWBB', W5B: 'TW5B', W5F: 'TW5F', W7F: 'TW7F', W7B: 'TW7B', W9B: null, W9F: null,
  };

  private finishLabel(c: TrickAttempt) {
    if (c.reasons.includes('changed hold during the trick')) { c.credited = false; c.code = null; return; }
    if (c.hold === 'toe' && c.code) {
      if (c.category === 'flip') { c.reasons.push('flips are not done on the toe-hold'); c.credited = false; return; }
      const tc = TrickRecognitionEngine.TOE_CODE[c.code];
      if (!tc) { c.reasons.push(`${c.code} has no toe-hold version in 9.22`); c.code = null; c.credited = false; return; }
      c.code = tc;
      if (c.toeTouch) { c.reasons.push('strap foot touched the ski (9.21i)'); c.credited = false; return; }
    }
    // reverse: same trick, opposite direction, immediately following (any 180 allowed in between) — 9.21h
    // (tentative label only — the official sequence scoring is Milestone 4)
    const is180 = (code: string | null) => ['B', 'F', 'WB', 'WF', 'TB', 'TF', 'TWB', 'TWF'].includes(code ?? '');
    const prev = [...this.attempts].reverse().find((a) => a.credited !== false && a.code && (is180(c.code) || !is180(a.code)));
    if (prev && prev.code === c.code && prev.direction !== c.direction && !prev.reverse) c.reverse = true;
    const def = findTrick(c.code!, this.version);
    c.value = def ? trickValue(c.code!, this.skis, c.reverse, this.version) : null;
    c.log.push(`classified ${c.reverse ? 'R' : ''}${c.code} ${c.direction} (pending recovery ${RECOG.recoveryTime}s)`);
  }

  /** Wake turns (9.21d) and flips (9.21g). */
  private classifyAir(c: TrickAttempt) {
    const R = c.rotationDeg, absR = Math.abs(R);
    const flipped = c.maxFlipDeg > 180;
    if (!flipped && absR < 45) { c.quiet = true; c.reasons.push('wake jump without rotation (not a trick)'); c.credited = false; return; }
    if (!c.crossedCrest) { c.reasons.push('not done in the air across the crest of the wake — scores 0, not a surface turn (9.21d)'); c.credited = false; return; }
    const pre = Math.abs(c.takeoffOffsetDeg ?? 0);
    if (pre > RECOG.preTurnDeg) { c.reasons.push(`pre-turn: ${pre.toFixed(0)}° of rotation before the ski left the water (9.21b) — scores 0`); c.credited = false; return; }
    if (flipped) {
      c.category = 'flip';
      const nFlips = Math.round(c.maxFlipDeg / 360);
      if (nFlips !== 1 || Math.abs(c.maxFlipDeg - 360) > RECOG.flipTol) { c.reasons.push(`somersault of ${c.maxFlipDeg.toFixed(0)}° is not one complete flip`); c.credited = false; return; }
      if (!c.feetAboveHead) { c.reasons.push('feet never above the head (9.21g)'); c.credited = false; return; }
      if (absR >= 45) { c.reasons.push(`flip with ${absR.toFixed(0)}° twist — twisting flips (BFLB, FFLB…) are not implemented yet`); c.credited = false; return; }
      c.code = c.flipDeg >= 0 ? 'FFL' : 'BFL';
      // a reverse flip travels the opposite way across the wake (right→left vs left→right) — 9.21h
      c.direction = this.takeoffLat > 0 ? 'left' : 'right';
      return;
    }
    c.category = 'wake';
    const n = Math.round(absR / 180);
    if (Math.abs(absR - n * 180) > RECOG.rotTol) { c.reasons.push(`rotation ${absR.toFixed(0)}° is not a whole 180° multiple`); c.credited = false; return; }
    if (n > 5) { c.reasons.push(`${n * 180}° wake turn is not in the chart`); c.credited = false; return; }
    const expectEnd: Facing = n % 2 === 0 ? c.startFacing : c.startFacing === 'F' ? 'B' : 'F';
    if (c.endFacing !== expectEnd) { c.reasons.push('end orientation does not match the rotation'); c.credited = false; return; }
    const codes: Record<string, string> = { '1F': 'WB', '1B': 'WF', '2F': 'WO', '2B': 'WBB', '3F': 'W5B', '3B': 'W5F', '4F': 'W7F', '4B': 'W7B', '5F': 'W9B', '5B': 'W9F' };
    c.code = codes[`${n}${c.startFacing}`];
  }

  private finalise(c: TrickAttempt, ok: boolean, reason?: string) {
    c.credited = ok;
    if (reason) c.reasons.push(reason);
    this.emit(c);
  }

  private emit(c: TrickAttempt) {
    if (c.quiet) return;
    const line = `#${c.id} ${c.code ? (c.reverse ? 'R' : '') + c.code : '—'} ${c.direction ?? ''} rot ${c.rotationDeg.toFixed(0)}° ` +
      `${c.credited ? `CREDIT ${c.value ?? '?'}` : 'NO CREDIT: ' + c.reasons.join('; ')}`;
    this.scoringLog.push(line);
    this.onResult?.(c);
  }
}
