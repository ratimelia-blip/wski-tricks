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
  startFacing: Facing; endFacing: Facing | null;
  rotationDeg: number; // signed integrated yaw rotation (+ = clockwise from above / toward the right)
  maxOffsetDeg: number; // largest |offset| from the start orientation
  peakYawRateDeg: number;
  stoppedSideways: boolean; stopSide: number;
  airborne: boolean; maxAir: number;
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

  constructor(public skis: 1 | 2 = 1, public version: RulebookVersion = DEFAULT_VERSION) {}

  reset() {
    this.phase = 'stable'; this.current = null; this.pending = []; this.init = false; this.steadyT = 0;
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
    const rel = wrap(s.yaw - Math.atan2(s.vel[2], s.vel[0]));
    if (!this.init) { this.init = true; this.lastRel = rel; this.unwrapped = rel; this.facing = Math.abs(rel) > Math.PI / 2 ? 'B' : 'F'; this.startUnwrapped = this.unwrapped; }
    this.unwrapped += wrap(rel - this.lastRel);
    this.lastRel = rel;
    const relDeg = (rel * 180) / Math.PI;
    const rateDeg = (s.yawRate * 180) / Math.PI;
    const nearF = Math.abs(relDeg) < RECOG.hesTol, nearB = 180 - Math.abs(relDeg) < RECOG.hesTol;
    const steady = (nearF || nearB) && Math.abs(rateDeg) < RECOG.hesRate && !s.airborne;
    this.steadyT = steady ? this.steadyT + dt : 0;
    const offsetDeg = ((this.unwrapped - this.startUnwrapped) * 180) / Math.PI;

    if (this.phase !== 'rotating') {
      if (this.steadyT >= RECOG.hesTime) { this.facing = nearF ? 'F' : 'B'; this.startUnwrapped = this.unwrapped - (nearF ? rel : wrap(rel - Math.PI)); }
      if (Math.abs(offsetDeg) > RECOG.startOffset || s.airborne) {
        this.phase = 'rotating';
        this.current = {
          id: this.nextId++, startTime: t, endTime: t, startFacing: this.facing, endFacing: null,
          rotationDeg: 0, maxOffsetDeg: 0, peakYawRateDeg: 0, stoppedSideways: false, stopSide: 0,
          airborne: false, maxAir: 0, minTension: sim.rope.tension, maxTension: sim.rope.tension,
          code: null, direction: null, reverse: false, credited: null, reasons: [], value: null, log: [],
        };
        this.current.log.push(`${t.toFixed(2)} start from ${this.facing} (offset ${offsetDeg.toFixed(0)}°)`);
        this.stopT = 0;
      }
      return;
    }
    // rotating
    const c = this.current!;
    c.rotationDeg = offsetDeg;
    c.maxOffsetDeg = Math.max(c.maxOffsetDeg, Math.abs(offsetDeg));
    c.peakYawRateDeg = Math.max(c.peakYawRateDeg, Math.abs(rateDeg));
    c.minTension = Math.min(c.minTension, sim.rope.tension); c.maxTension = Math.max(c.maxTension, sim.rope.tension);
    if (s.airborne) { c.airborne = true; c.maxAir = Math.max(c.maxAir, s.airTime); }
    const absOff = Math.abs(offsetDeg);
    if (absOff >= RECOG.sideSlideMin && absOff <= RECOG.sideSlideMax && Math.abs(rateDeg) < RECOG.stopRate) {
      this.stopT += dt;
      if (this.stopT >= RECOG.stopTime && !c.stoppedSideways) { c.stoppedSideways = true; c.stopSide = Math.sign(offsetDeg); c.log.push(`${t.toFixed(2)} stop at ${offsetDeg.toFixed(0)}°`); }
    } else this.stopT = 0;
    if (this.steadyT >= RECOG.hesTime) this.close(c, t, nearF ? 'F' : 'B', true);
  }

  private close(c: TrickAttempt, t: number, end: Facing | null, upright: boolean) {
    c.endTime = t; c.endFacing = end;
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
    if (c.airborne) { c.reasons.push('airborne — wake tricks arrive in Milestone 3'); c.credited = false; return; }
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
    // reverse: same trick, opposite direction, immediately following (any 180 allowed in between) — 9.21h
    // (tentative label only — the official sequence scoring is Milestone 4)
    const is180 = (code: string | null) => code === 'B' || code === 'F';
    const prev = [...this.attempts].reverse().find((a) => a.credited !== false && a.code && (is180(c.code) || !is180(a.code)));
    if (prev && prev.code === c.code && prev.direction !== c.direction && !prev.reverse) c.reverse = true;
    const def = findTrick(c.code!, this.version);
    c.value = def ? trickValue(c.code!, this.skis, c.reverse, this.version) : null;
    c.log.push(`classified ${c.reverse ? 'R' : ''}${c.code} ${c.direction} (pending recovery ${RECOG.recoveryTime}s)`);
  }

  private finalise(c: TrickAttempt, ok: boolean, reason?: string) {
    c.credited = ok;
    if (reason) c.reasons.push(reason);
    this.emit(c);
  }

  private emit(c: TrickAttempt) {
    const line = `#${c.id} ${c.code ? (c.reverse ? 'R' : '') + c.code : '—'} ${c.direction ?? ''} rot ${c.rotationDeg.toFixed(0)}° ` +
      `${c.credited ? `CREDIT ${c.value ?? '?'}` : 'NO CREDIT: ' + c.reasons.join('; ')}`;
    this.scoringLog.push(line);
    this.onResult?.(c);
  }
}
