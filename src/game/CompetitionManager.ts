import type { Simulation } from '../sim/Simulation';
import type { TrickAttempt } from '../tricks/TrickRecognitionEngine';
import { scoreRun, RunResult, ScoredInput, PASS_SECONDS } from '../tricks/TrickScoringSystem';
import { RECOG } from '../tricks/TrickRecognitionEngine';

/**
 * Official competition run: two 20-second passes (9.02), pass 2 in the opposite direction (9.09).
 * Course (9.02/9.23 text): red entrance timing buoy; green buoy 50 m before it where the speed must be
 * constant (9.03). The 9.23 drawing is not machine-readable, so only these distances are used.
 *
 * Pass start (9.07d): first measurable trick start after the entrance buoy. The rule makes starting
 * within 15 m of the gate the skier's responsibility; the game starts the clock at +15 m if no trick
 * has begun (simplification, documented).
 * Pass end (9.08): 20 s after the start, or a fall.
 * 9.06a: a fall before pass 1 starts loses pass 1. (Between-pass falls are not modelled: the boat
 * always returns for pass 2.)
 */
export type CompPhase = 'approach' | 'in-pass' | 'settling' | 'pass-over' | 'finished';

export const COURSE = {
  leadIn: 60, // m from the skier's start to the entrance (red) buoy
  greenBefore: 50, // m: green buoy before the red one (constant speed from here, 9.03)
  lateStart: 15, // m after the red buoy (9.07e)
  buoyLateral: 7, // m beside the boat path
};

export interface PassRecord { pass: 1 | 2; speedKmh: number; entryX: number; startT: number | null; endT: number | null; lost: boolean; fell: boolean; attempts: TrickAttempt[] }

export class CompetitionManager {
  phase: CompPhase = 'approach';
  pass: 1 | 2 = 1;
  passes: PassRecord[] = [];
  result: RunResult | null = null;
  onPassOver?: (p: PassRecord, r: RunResult) => void;
  onFinished?: (r: RunResult) => void;
  private settleUntil = 0;

  /** Call right after the simulation (re)starts for a pass. */
  beginPass(sim: Simulation, pass: 1 | 2, speedKmh: number) {
    this.pass = pass;
    this.phase = 'approach';
    const entryX = sim.skier.pos[0] + COURSE.leadIn;
    this.passes[pass - 1] = { pass, speedKmh, entryX, startT: null, endT: null, lost: false, fell: false, attempts: [] };
    sim.tricks.attempts = []; sim.tricks.scoringLog = [];
  }

  get current() { return this.passes[this.pass - 1]; }

  /** metres to the entrance buoy (negative once past it) */
  toEntry(sim: Simulation) { return this.current.entryX - sim.skier.pos[0]; }

  /** seconds left in the pass (20 → 0), or null before the start */
  timeLeft(sim: Simulation) {
    const p = this.current;
    if (p.startT === null) return null;
    return Math.max(0, PASS_SECONDS - (sim.time - p.startT));
  }

  update(sim: Simulation) {
    const p = this.current;
    const s = sim.skier;
    if (this.phase === 'approach') {
      const past = s.pos[0] >= p.entryX;
      const trickStarted = sim.tricks.current && sim.tricks.current.startTime >= this.timeAtEntry(sim, p);
      if (past && (trickStarted || s.pos[0] >= p.entryX + COURSE.lateStart)) {
        p.startT = trickStarted ? sim.tricks.current!.startTime : sim.time;
        this.phase = 'in-pass';
      } else if (s.fallen) {
        // 9.06a — fall before the first pass loses it (applied to either pass here)
        p.lost = true; p.fell = true; this.endPass(sim);
      }
      return;
    }
    if (this.phase === 'in-pass') {
      if (s.fallen) { p.fell = true; p.endT = sim.time; this.phase = 'settling'; this.settleUntil = sim.time + 0.1; return; }
      if (sim.time - p.startT! >= PASS_SECONDS) { p.endT = p.startT! + PASS_SECONDS; this.phase = 'settling'; this.settleUntil = sim.time + RECOG.recoveryTime + 0.3; }
      return;
    }
    if (this.phase === 'settling') {
      // a trick completed in time but ending in a fall after the pass still scores 0 (9.17b):
      // wait for the recogniser's recovery window before closing the pass
      if (sim.time >= this.settleUntil && !sim.tricks.pending.length) this.endPass(sim);
    }
  }

  private entryTimes = new Map<number, number>();
  private timeAtEntry(sim: Simulation, p: PassRecord) {
    if (!this.entryTimes.has(p.pass) && sim.skier.pos[0] >= p.entryX) this.entryTimes.set(p.pass, sim.time);
    return this.entryTimes.get(p.pass) ?? Infinity;
  }

  private endPass(sim: Simulation) {
    const p = this.current;
    p.attempts = [...sim.tricks.attempts];
    this.phase = 'pass-over';
    this.result = this.score();
    this.onPassOver?.(p, this.result);
    if (this.pass === 2) { this.phase = 'finished'; this.onFinished?.(this.result); }
  }

  score(): RunResult {
    const input: ScoredInput[] = [];
    for (const p of this.passes) {
      if (!p || p.lost) continue;
      for (const a of p.attempts) {
        if (a.quiet) continue;
        input.push({ pass: p.pass, code: a.code, direction: a.direction, credited: !!a.credited, completeTime: p.startT === null ? -1 : a.completeTime - p.startT, reasons: a.reasons });
      }
    }
    return scoreRun(input, 1);
  }
}
