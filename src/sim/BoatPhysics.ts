import { BOAT } from '../config';

/**
 * Tournament inboard boat. In competition the path is a straight line (+x) and the
 * player cannot steer (Rule 9.02 / 9.09). Speed is set before the pass and held constant
 * by a speed-control loop (like Zero Off / Perfect Pass), with a limited acceleration.
 */
export class BoatPhysics {
  x = 0;
  z = 0;
  speed = 0; // m/s
  targetSpeed = 0;
  maxAccel = 2.2; // m/s²
  pitch = 0; // visual bow rise
  time = 0;

  constructor(targetKmh: number) {
    this.setTargetKmh(targetKmh);
    this.speed = this.targetSpeed;
  }

  setTargetKmh(kmh: number) { this.targetSpeed = kmh / 3.6; }
  get speedKmh() { return this.speed * 3.6; }

  step(dt: number) {
    this.time += dt;
    const dv = this.targetSpeed - this.speed;
    const maxDv = this.maxAccel * dt;
    this.speed += Math.max(-maxDv, Math.min(maxDv, dv));
    this.x += this.speed * dt;
    // bow rise is largest around hump speed and settles when planing (visual only)
    const v = this.speed;
    this.pitch = 0.05 * Math.exp(-((v - 5.5) ** 2) / 6) + 0.012;
  }

  pylon(): [number, number, number] {
    return [this.x + BOAT.pylonForward, BOAT.pylonHeight, this.z];
  }
}
