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
      if (t.airborne) this.phase = 'done';
      const load = this.pop && !t.airborne && lat > hw + 0.1 && lat < hw + 1.9 && vz < -1;
      return { steer: -1 * this.side, lean: 0.75, load };
    }
    return { steer: 0, lean: 0.3, load: false };
  }
}
