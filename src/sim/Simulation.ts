import { BOAT, DT, ROPE, SKIER } from '../config';
import { SkierInput, NEUTRAL_INPUT } from '../core/types';
import { V3 } from '../core/vec';
import { BoatPhysics } from './BoatPhysics';
import { RopeController } from './RopeController';
import { SkierPhysics } from './SkierPhysics';
import { WakeGenerator } from './WakeGenerator';
import { TrickRecognitionEngine } from '../tricks/TrickRecognitionEngine';

export interface SimSettings { speedKmh: number; ropeLength: number; wakeScale: number }

/**
 * Deterministic fixed-step world (120 Hz). Rendering, UI and input never touch physics state
 * directly — they read telemetry or pass a SkierInput. This keeps the core testable headless.
 */
export class Simulation {
  boat: BoatPhysics;
  rope: RopeController;
  skier = new SkierPhysics();
  wake: WakeGenerator;
  time = 0;
  handle: V3 = [0, 0, 0];
  ropeForce: V3 = [0, 0, 0];
  private acc = 0;
  /** Trick recognition observes the simulation after every physics step (never drives it). */
  tricks = new TrickRecognitionEngine(1);
  /** observers called after every physics step (competition clock etc.) */
  onStep?: () => void;

  constructor(public settings: SimSettings) {
    this.boat = new BoatPhysics(settings.speedKmh);
    this.rope = new RopeController(settings.ropeLength);
    this.wake = new WakeGenerator({ heightScale: settings.wakeScale, speedKmh: settings.speedKmh });
    this.wake.transomOffset = BOAT.transomX;
    this.restart();
  }

  restart() {
    this.boat.speed = this.boat.targetSpeed;
    const [px, , pz] = this.boat.pylon();
    this.rope.attached = true;
    // place skier so the line carries about the steady towing load
    const steady = 0.34 * SKIER.mass * 9.81;
    const L = this.rope.length + steady / ROPE.stiffness;
    const dy = 1.05 - SKIER.comHeight * 0.9;
    const horiz = Math.sqrt(Math.max(1, L * L - dy * dy));
    this.skier.reset(px - horiz - SKIER.armReach, pz, this.boat.speed);
    this.skier.pitch = 0.33;
    this.wake.boatX = this.boat.x;
    this.syncHandle();
    // shift so the handle (not the feet) sits at the line's loaded length
    // (+ one step of boat travel, because the boat moves before the line is evaluated each step)
    this.skier.pos[0] += px - horiz - this.handle[0] + this.boat.speed * DT;
    this.syncHandle();
    this.tricks?.reset();
  }

  private syncHandle() {
    const pyl = this.boat.pylon() as V3;
    const dir: V3 = [pyl[0] - this.skier.pos[0], 0, pyl[2] - this.skier.pos[2]];
    this.handle = this.skier.handlePos(dir);
  }

  /** Advance by real elapsed time; returns number of physics steps taken. */
  advance(elapsed: number, input: SkierInput = NEUTRAL_INPUT): number {
    this.acc = Math.min(this.acc + elapsed, DT * 10);
    let n = 0;
    while (this.acc >= DT) { this.step(input); this.acc -= DT; n++; }
    return n;
  }

  /** Like advance(), but asks for a fresh input every physics step (scripted drivers). */
  advanceWith(elapsed: number, inputFn: () => SkierInput): number {
    this.acc = Math.min(this.acc + elapsed, DT * 10);
    let n = 0;
    while (this.acc >= DT) { this.step(inputFn()); this.acc -= DT; n++; }
    return n;
  }

  step(input: SkierInput = NEUTRAL_INPUT) {
    this.time += DT;
    this.boat.step(DT);
    this.wake.boatX = this.boat.x;
    this.wake.boatZ = this.boat.z;
    if (this.skier.fallen) this.rope.attached = false;
    const pyl = this.boat.pylon() as V3;
    const dir: V3 = [pyl[0] - this.skier.pos[0], 0, pyl[2] - this.skier.pos[2]];
    this.handle = this.skier.handlePos(dir);
    const handleVel: V3 = [this.skier.vel[0], this.skier.vel[1], this.skier.vel[2]];
    this.ropeForce = this.rope.compute(pyl, [this.boat.speed, 0, 0], this.handle, handleVel);
    this.skier.step(DT, input, this.ropeForce, this.rope.tension, this.wake);
    this.tricks.update(this, DT);
    this.onStep?.();
  }

  /** Lateral offset of the skier from the boat path, and wake region. */
  telemetry() {
    const s = this.skier;
    return {
      t: this.time,
      boatKmh: this.boat.speedKmh,
      skierSpeed: Math.hypot(s.vel[0], s.vel[2]),
      lateral: s.pos[2] - this.boat.z,
      lateralVel: s.vel[2],
      vy: s.vel[1],
      height: s.pos[1] - s.surfaceH,
      yawDeg: (s.yaw * 180) / Math.PI,
      yawRateDeg: (s.yawRate * 180) / Math.PI,
      rollDeg: (s.roll * 180) / Math.PI,
      rollEqDeg: (s.rollEq * 180) / Math.PI,
      pitchDeg: (s.pitch * 180) / Math.PI,
      pitchEqDeg: (s.pitchEq * 180) / Math.PI,
      edgeEngagement: s.edge, // signed 0..1
      slipDeg: (s.slipAngle * 180) / Math.PI,
      tension: this.rope.tension,
      tensionBW: this.rope.tension / (SKIER.mass * 9.81),
      airborne: s.airborne,
      airTime: s.airborne ? s.airTime : s.lastAirTime,
      wakeRegion: this.wake.region(s.pos[0], s.pos[2]),
      wakeHalfWidth: this.wake.crestHalfWidth(this.wake.distBehind(s.pos[0])),
      fallen: s.fallen,
      fallReason: s.fallReason,
      crouch: s.crouch,
    };
  }
}
