import type { Simulation } from '../sim/Simulation';
import type { SkierInput } from '../core/types';
import { FLIP, GRAVITY } from '../config';

export interface BotTrick { spin?: number; flip?: 1 | -1; targetDeg?: number; leg?: 1 | 2; skiLine?: boolean }

/**
 * Scripted "skilled player" used by automated tests and the attract demo.
 * It only produces the same SkierInput a touchscreen produces — it cannot touch physics state.
 * Optional trick: wind-up held while loading (released with the pop), then in the air it tucks or
 * opens to land the target rotation, like a skier spotting the landing.
 */
export class WakeCutBot {
  phase: 'settle' | 'cut' | 'done' = 'settle';
  settleT = 0;
  private landT = 1e9;
  constructor(public side: 1 | -1 = 1, public outside = 2.6, public pop = true, public trick: BotTrick = {}) {}

  input(sim: Simulation, dt = 1 / 120): SkierInput {
    const t = sim.telemetry();
    const hw = t.wakeHalfWidth;
    const lat = t.lateral * this.side, vz = t.lateralVel * this.side;
    if (this.phase === 'settle') {
      const target = hw + this.outside;
      const steer = Math.max(-1, Math.min(1, 0.45 * (target - lat) - 0.5 * vz));
      if (Math.abs(target - lat) < 0.6 && Math.abs(vz) < 0.8) this.settleT += dt; else this.settleT = 0;
      if (this.settleT > 0.4) this.phase = 'cut';
      return { steer: steer * this.side, lean: 0.3, load: false };
    }
    if (this.phase === 'cut') {
      if (t.airborne) { this.phase = 'done'; this.landT = 1e9; }
      // a skilled skier pops less off a big (slow-speed) wake: start loading later → partial crouch
      const flipping = !!this.trick.flip;
      const window = flipping ? 1.9 : 1.9 * Math.min(1, Math.max(0.45, 0.27 / Math.max(0.05, sim.wake.amp)));
      const load = this.pop && !t.airborne && lat > hw + 0.1 && lat < hw + window && vz < -1;
      return { steer: -1 * this.side, lean: 0.75, load, rotate: load ? this.trick.spin ?? 0 : 0, flip: load ? this.trick.flip ?? 0 : 0 };
    }
    const s = sim.skier;
    if (s.airborne) {
      let tuck = true; // default: tuck to absorb
      if (this.trick.targetDeg) {
        // time to landing (surface ≈ s.surfaceH), then decide tuck (faster) vs open (slower)
        const h = s.pos[1] - s.surfaceH, vy = s.vel[1];
        const tl = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * h))) / GRAVITY;
        const isFlip = !!this.trick.flip;
        const done = isFlip ? Math.abs(s.flipAngle) : Math.abs(this.spun(sim));
        const rate = isFlip ? Math.abs(s.flipRate) : Math.abs(s.yawRate);
        const target = (this.trick.targetDeg * Math.PI) / 180;
        const open = done + rate * tl, tucked = done + rate * FLIP.tuckFactor * tl;
        tuck = Math.abs(tucked - target) < Math.abs(open - target);
      }
      // stepover / ski-line actions timed against the measured rotation progress
      const prog = this.trick.targetDeg ? Math.abs(this.spun(sim)) / ((this.trick.targetDeg * Math.PI) / 180) : 0;
      let leg = false, skiLine = false;
      if (this.trick.leg === 1) leg = prog < 0.7;
      if (this.trick.leg === 2) leg = prog < 0.3 || (prog > 0.45 && prog < 0.8);
      if (this.trick.skiLine) skiLine = s.pos[1] - s.surfaceH > 0.31 && prog < 0.85;
      return { steer: 0, lean: 0.3, load: tuck, leg, skiLine };
    }
    if (this.landT === 1e9) this.landT = sim.time;
    return { steer: 0, lean: 0.3, load: sim.time - this.landT < 0.3 };
  }

  private spun(sim: Simulation) { return ((sim.tricks.current?.rotationDeg ?? 0) * Math.PI) / 180; }
}
