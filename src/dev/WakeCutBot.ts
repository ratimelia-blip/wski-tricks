import type { Simulation } from '../sim/Simulation';
import type { SkierInput } from '../core/types';

/**
 * Scripted "skilled player" used by automated tests and the attract demo.
 * It only produces the same SkierInput a touchscreen produces — it cannot touch physics state.
 */
export class WakeCutBot {
  phase: 'settle' | 'cut' | 'done' = 'settle';
  settleT = 0;
  constructor(public side: 1 | -1 = 1, public outside = 2.6, public pop = true) {}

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
      const window = 1.9 * Math.min(1, Math.max(0.45, 0.27 / Math.max(0.05, sim.wake.amp)));
      const load = this.pop && !t.airborne && lat > hw + 0.1 && lat < hw + window && vz < -1;
      return { steer: -1 * this.side, lean: 0.75, load };
    }
    // after takeoff: hold the crouch to absorb the landing, then release once settled
    if (sim.skier.airborne) return { steer: 0, lean: 0.3, load: true };
    if (this.landT === 1e9) this.landT = sim.time;
    return { steer: 0, lean: 0.3, load: sim.time - this.landT < 0.3 };
  }
  private landT = 0;
}
