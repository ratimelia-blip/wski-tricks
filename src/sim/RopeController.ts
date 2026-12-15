import { ROPE } from '../config';
import { V3, sub, len, scale, dot } from '../core/vec';

/**
 * Force-transmitting towline: a stiff, damped, tension-only spring from pylon to handle.
 * Tension is computed from the actual pylon–handle distance and its rate, so it responds to
 * every movement of the skier (cuts, rotations, jumps). Slack line carries no force.
 * The visual rope (render/RopeView) is a separate verlet chain constrained to the same endpoints.
 */
export class RopeController {
  tension = 0;
  stretch = 0;
  distance = 0;
  dir: V3 = [1, 0, 0]; // unit vector handle → pylon
  attached = true;

  constructor(public length = ROPE.defaultLength) {}

  /** Returns force on the handle (N). */
  compute(pylon: V3, pylonVel: V3, handle: V3, handleVel: V3): V3 {
    const d = sub(pylon, handle);
    const dist = len(d);
    this.distance = dist;
    this.dir = dist > 1e-6 ? scale(d, 1 / dist) : [1, 0, 0];
    if (!this.attached) { this.tension = 0; this.stretch = 0; return [0, 0, 0]; }
    this.stretch = dist - this.length;
    const relVel = sub(pylonVel, handleVel);
    const rate = dot(relVel, this.dir); // >0 → separating
    let t = this.stretch > 0 ? ROPE.stiffness * this.stretch + ROPE.damping * rate : 0;
    if (t < 0) t = 0;
    this.tension = t;
    return scale(this.dir, t);
  }
}
