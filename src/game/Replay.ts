import type { Simulation } from '../sim/Simulation';
import type { V3 } from '../core/vec';

/** One rendered frame of simulation state — enough to redraw skier, boat, rope and wake. */
export interface Snap {
  t: number;
  pos: V3; yaw: number; roll: number; pitch: number; crouch: number; airborne: boolean; flipAngle: number;
  legUp: boolean; skiLineUp: boolean; toe: boolean; toeTransition: number; fallen: boolean; fallTimer: number; surfaceH: number; relYaw: number;
  boatX: number; boatZ: number; boatPitch: number; boatSpeed: number; handle: V3; ropeDir: V3; ropeLen: number; amp: number;
}

/** Ring buffer of the last `seconds` of play, for the slow-motion replay. */
export class ReplayBuffer {
  private buf: Snap[] = [];
  constructor(public seconds = 8) {}
  clear() { this.buf = []; }
  push(sim: Simulation) {
    const s = sim.skier;
    this.buf.push({
      t: sim.time, pos: [...s.pos] as V3, yaw: s.yaw, roll: s.roll, pitch: s.pitch, crouch: s.crouch, airborne: s.airborne, flipAngle: s.flipAngle,
      legUp: s.legUp, skiLineUp: s.skiLineUp, toe: s.toe, toeTransition: s.toeTransition, fallen: s.fallen, fallTimer: s.fallTimer, surfaceH: s.surfaceH, relYaw: s.relYaw,
      boatX: sim.boat.x, boatZ: sim.boat.z, boatPitch: sim.boat.pitch, boatSpeed: sim.boat.speed, handle: [...sim.handle] as V3, ropeDir: [...sim.rope.dir] as V3,
      ropeLen: sim.rope.length, amp: sim.wake.amp,
    });
    const cut = sim.time - this.seconds;
    while (this.buf.length && this.buf[0].t < cut) this.buf.shift();
  }
  get length() { return this.buf.length; }
  get start() { return this.buf[0]?.t ?? 0; }
  get end() { return this.buf[this.buf.length - 1]?.t ?? 0; }
  /** frame at time t (nearest earlier) */
  at(t: number): Snap | null {
    if (!this.buf.length) return null;
    let lo = 0, hi = this.buf.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.buf[mid].t <= t) lo = mid; else hi = mid - 1; }
    return this.buf[lo];
  }
}
