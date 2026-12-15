import { BALANCE, GRAVITY, POP, ROPE, SKI, SKIER } from '../config';
import { V3, clamp, wrap } from '../core/vec';
import { FallReason, SkierInput } from '../core/types';
import { skiHydro } from './SkiController';
import type { WakeGenerator } from './WakeGenerator';

/**
 * Skier + ski as one physical body:
 *  - translational point mass at the ski (x, y, z) driven by rope, hydrodynamic and aero forces;
 *  - ski yaw ψ with yaw inertia, steered by the skier's legs (limited torque) and damped by water;
 *  - body lean (roll λ, pitch θ) as inverted pendulums around the feet, balanced by a limited-torque
 *    reflex controller. The equilibrium lean is where the water's reaction passes through the CoM,
 *    so leaning more or less than the forces allow genuinely topples the skier;
 *  - vertical motion: the ski follows the wake surface while in contact and goes ballistic as soon as
 *    the surface falls away faster than gravity (natural wake "pop"), plus leg-extension pop.
 * Yaw rotation in the air is conserved (no torque), so rotation must be started on/at the wake.
 */
export class SkierPhysics {
  pos: V3 = [0, 0, 0];
  vel: V3 = [0, 0, 0];
  yaw = 0; // ski heading (0 = +x), rad
  yawRate = 0;
  roll = 0; rollRate = 0; // + = lean right
  pitch = 0; pitchRate = 0; // + = lean back
  rollEq = 0; pitchEq = 0; rollEqSeen = 0; pitchEqSeen = 0.33;
  crouch = 0; // 0 standing, 1 fully loaded
  airborne = false;
  airTime = 0;
  lastAirTime = 0;
  gEff = GRAVITY;
  fallen = false;
  fallReason: FallReason = 'none';
  fallTimer = 0;
  // telemetry
  edge = 0; slipAngle = 0; spray = 0; surfaceH = 0; surfaceRate = 0;
  lastLandingImpact = 0;
  takeoffCount = 0;
  private rollDevT = 0; private pitchDevT = 0; private gripT = 0;
  private prevLoad = false;
  private firstStep = true;
  loadAvg = GRAVITY;
  /** Optional yaw command override for trick systems (Milestone 2+). */
  yawCommand: number | null = null;
  /** rad: how far beyond the supported lean the skier will go (difficulty). */
  balanceMargin = BALANCE.assistedMargin;
  events: string[] = [];

  reset(x: number, z: number, speed: number, yaw = 0) {
    this.pos = [x, 0, z]; // y snapped to the surface on the first step
    this.vel = [speed, 0, 0];
    this.yaw = yaw; this.yawRate = 0;
    this.roll = 0; this.rollRate = 0;
    this.pitch = 0.33; this.pitchRate = 0; this.rollEqSeen = 0; this.pitchEqSeen = 0.33;
    this.crouch = 0; this.airborne = false; this.airTime = 0;
    this.fallen = false; this.fallReason = 'none'; this.fallTimer = 0;
    this.rollDevT = this.pitchDevT = this.gripT = 0;
    this.yawCommand = null;
    this.firstStep = true;
  }

  /** Handle (hands) position: in front of the hips, toward the rope. */
  handlePos(ropeDir: V3): V3 {
    const h = SKIER.comHeight * (0.95 - 0.25 * this.crouch) * Math.cos(this.pitch);
    const back = Math.sin(this.pitch) * SKIER.comHeight * 0.8;
    const hx = ropeDir[0], hz = ropeDir[2];
    const n = Math.hypot(hx, hz) || 1;
    return [
      this.pos[0] + (hx / n) * (SKIER.armReach - back),
      this.pos[1] + h,
      this.pos[2] + (hz / n) * (SKIER.armReach - back),
    ];
  }

  fall(reason: FallReason) {
    if (this.fallen) return;
    this.fallen = true;
    this.fallReason = reason;
    this.fallTimer = 0;
    this.events.push('fall:' + reason);
  }

  step(dt: number, input: SkierInput, ropeForce: V3, tension: number, wake: WakeGenerator) {
    const m = SKIER.mass;
    if (this.fallen) { this.stepFallen(dt, wake); return; }

    const speedH = Math.hypot(this.vel[0], this.vel[2]);
    const fx = Math.cos(this.yaw), fz = Math.sin(this.yaw); // ski forward
    const sx = -Math.sin(this.yaw), sz = Math.cos(this.yaw); // ski right
    const uf = this.vel[0] * fx + this.vel[2] * fz;
    const us = this.vel[0] * sx + this.vel[2] * sz;

    let Fx = ropeForce[0], Fy = ropeForce[1] - m * GRAVITY, Fz = ropeForce[2];
    // aero drag on body
    Fx -= SKI.dragAirBody * this.vel[0] * speedH;
    Fz -= SKI.dragAirBody * this.vel[2] * speedH;

    // ---- crouch / load ----
    if (input.load) this.crouch = Math.min(1, this.crouch + dt / POP.loadTime);
    else this.crouch = Math.max(0, this.crouch - dt / 0.12);

    if (!this.airborne) {
      // Edge = signed body roll relative to the ski's right axis (skiing backward flips the sign
      // of the body lean relative to the travel direction, but roll is body-referenced so it holds).
      const hyd = skiHydro(uf, us, this.roll, speedH, m * Math.max(2, this.gEff));
      const cap = BALANCE.maxLateralForceBW * m * GRAVITY;
      hyd.fs = clamp(hyd.fs, -cap, cap);
      this.edge = hyd.edge * Math.sign(this.roll);
      this.slipAngle = hyd.slipAngle;
      this.spray = hyd.spray;
      Fx += hyd.ff * fx + hyd.fs * sx;
      Fz += hyd.ff * fz + hyd.fs * sz;

      // ---- balance: equilibrium lean where water reaction passes through CoM ----
      const N = m * Math.max(2, this.gEff);
      this.rollEq = Math.atan2(hyd.fs, N);
      // Rope pulls at the hands (≈CoM height) forward; ski drag resists at the feet → lean back.
      this.pitchEq = Math.atan2(-hyd.ff, N);

      // skier perceives the equilibrium with a reaction lag
      const a = Math.min(1, dt / BALANCE.reactionTime);
      this.rollEqSeen += (this.rollEq - this.rollEqSeen) * a;
      this.pitchEqSeen += (this.pitchEq - this.pitchEqSeen) * a;
      // The player asks for edge; the skier's reflexes keep the lean within `balanceMargin` of what the
      // water can support (as perceived, with lag). Pro margin lets the player over-lean and fall.
      let rollCmd = this.rollEqSeen * BALANCE.rollAssist + input.steer * BALANCE.playerLeanRange;
      rollCmd = clamp(rollCmd, this.rollEqSeen - this.balanceMargin, this.rollEqSeen + this.balanceMargin);
      rollCmd = clamp(rollCmd, -BALANCE.maxRoll, BALANCE.maxRoll);
      const pitchCmd = this.pitchEqSeen + input.lean * BALANCE.playerPitchRange;
      const h = SKIER.comHeight;
      const gOverH = Math.max(2, this.gEff) / h;
      const rollCtl = clamp(BALANCE.rollKp * (rollCmd - this.roll) - BALANCE.rollKd * this.rollRate, -BALANCE.maxRollAcc, BALANCE.maxRollAcc);
      const pitchCtl = clamp(BALANCE.pitchKp * (pitchCmd - this.pitch) - BALANCE.pitchKd * this.pitchRate, -BALANCE.maxPitchAcc, BALANCE.maxPitchAcc);
      this.rollRate += (gOverH * Math.sin(this.roll - this.rollEq) + rollCtl) * dt;
      this.pitchRate += (gOverH * Math.sin(this.pitch - this.pitchEq) + pitchCtl) * dt;
      this.roll += this.rollRate * dt;
      this.pitch += this.pitchRate * dt;

      // ---- ski yaw: legs steer the ski toward the travel direction + edge-induced carve ----
      const velYaw = speedH > 0.5 ? Math.atan2(this.vel[2], this.vel[0]) : this.yaw;
      const backward = Math.abs(wrap(this.yaw - velYaw)) > Math.PI / 2;
      const track = backward ? velYaw + Math.PI : velYaw;
      const carve = SKI.steerGain * this.roll * (backward ? -1 : 1);
      const yawCmd = this.yawCommand ?? track + carve;
      const tq = clamp(SKI.yawKp * wrap(yawCmd - this.yaw) - SKI.yawKd * this.yawRate, -SKI.maxYawTorque, SKI.maxYawTorque)
        - SKI.yawHydroDamp * this.yawRate * Math.min(1.5, speedH / 8);
      this.yawRate += (tq / SKIER.inertiaYaw) * dt;
      this.yaw = wrap(this.yaw + this.yawRate * dt);

      // ---- caught edge: big side-slip with the ski edged INTO the slide ----
      if (speedH > 3 && Math.abs(us) > 2.2 && Math.sign(us) === Math.sign(this.roll) && Math.abs(this.roll) > 0.35) {
        this.fall('caught-edge');
      }
      // ---- pop on release ----
      if (this.prevLoad && !input.load && this.crouch > POP.minLoadForPop) {
        // Pop strength depends on how hard the skier was loaded into the water over the last ~0.25 s
        // (edging up the wake face compresses the legs); popping while unweighted is weak.
        const loadFactor = clamp(this.loadAvg / GRAVITY, 0.5, 1.5);
        this.vel[1] += POP.maxDv * this.crouch * loadFactor;
        this.events.push('pop');
        this.crouch *= 0.3;
      }
    } else {
      this.spray = 0;
      this.airTime += dt;
      // No contact → no balance reaction; body keeps its lean and momentum (small air damping).
      this.yawRate *= 1 - 0.05 * dt;
      this.yaw = wrap(this.yaw + this.yawRate * dt);
      // In the air the skier can only change posture (ski vs. body), relaxing toward the commanded
      // lean and a landing stance; there is no water reaction to balance against.
      const rollCmd = input.steer * BALANCE.playerLeanRange * 0.5;
      const pitchCmd = 0.2 + input.lean * BALANCE.playerPitchRange * 0.5;
      this.rollRate += (BALANCE.rollKp * 0.5 * (rollCmd - this.roll) - BALANCE.rollKd * this.rollRate) * dt;
      this.pitchRate += (BALANCE.pitchKp * 0.5 * (pitchCmd - this.pitch) - BALANCE.pitchKd * this.pitchRate) * dt;
      this.roll += this.rollRate * dt; this.pitch += this.pitchRate * dt;
      this.rollEqSeen = this.roll; this.pitchEqSeen = this.pitch;
    }
    this.prevLoad = input.load;

    // ---- grip limit ----
    if (tension > ROPE.gripLimitN * m * GRAVITY) { this.gripT += dt; if (this.gripT > ROPE.gripLimitTime) this.fall('handle-pulled-away'); }
    else this.gripT = 0;

    // ---- fall checks from balance ----
    if (!this.airborne && !this.fallen) {
      const dr = Math.abs(this.roll - this.rollEq);
      this.rollDevT = dr > BALANCE.fallRoll ? this.rollDevT + dt : 0;
      if (this.rollDevT > BALANCE.fallTime) this.fall('lost-balance-sideways');
      const dp = this.pitch - this.pitchEq;
      this.pitchDevT = dp < -BALANCE.fallPitchForward || dp > BALANCE.fallPitchBack ? this.pitchDevT + dt : 0;
      if (this.pitchDevT > BALANCE.fallTime) this.fall(dp < 0 ? 'fell-forward' : 'fell-backward');
    }

    // ---- integrate translation (semi-implicit Euler) ----
    const ax = Fx / m, az = Fz / m;
    this.vel[0] += ax * dt;
    this.vel[2] += az * dt;
    const prevVy = this.vel[1];
    const vyBallistic = this.vel[1] + (Fy / m) * dt;
    const hPrev = wake.height(this.pos[0], this.pos[2]);
    this.pos[0] += this.vel[0] * dt;
    this.pos[2] += this.vel[2] * dt;
    const hNew = wake.height(this.pos[0], this.pos[2]);
    const surfRate = (hNew - hPrev) / dt;
    this.surfaceH = hNew; this.surfaceRate = surfRate;
    const yBallistic = this.pos[1] + vyBallistic * dt;
    if (this.firstStep) { this.firstStep = false; this.pos[1] = hNew; this.vel[1] = 0; return; }

    this.loadAvg += (this.gEff - this.loadAvg) * Math.min(1, dt / 0.25);
    if (yBallistic <= hNew) {
      if (this.airborne) {
        // landing (only after a genuine flight)
        const impact = surfRate - vyBallistic; // closing speed
        this.lastLandingImpact = impact;
        this.lastAirTime = this.airTime;
        this.airborne = false; this.airTime = 0;
        this.events.push('land');
        const velYaw = Math.atan2(this.vel[2], this.vel[0]);
        const mis = Math.abs(wrap(this.yaw - velYaw));
        const misAlign = Math.min(mis, Math.PI - mis);
        const absorb = 1 + 0.6 * this.crouch;
        if (misAlign > POP.landingMaxMisalign) this.fall('bad-landing-orientation');
        else if (impact > POP.landingImpactFall * absorb) this.fall('hard-landing');
        // landing jolt to the pitch balance
        this.pitchRate -= (impact * 0.4) / (1 + this.crouch);
      }
      this.pos[1] = hNew;
      this.vel[1] = surfRate;
      this.gEff = GRAVITY + clamp((this.vel[1] - prevVy) / dt, -GRAVITY * 0.9, GRAVITY * 2);
    } else {
      // Separation must exceed a small gap before the ski counts as airborne (skimming hysteresis),
      // otherwise tiny surface ripples would chatter between takeoff and landing.
      if (!this.airborne && yBallistic - hNew > 0.02) { this.airborne = true; this.airTime = 0; this.takeoffCount++; this.events.push('takeoff'); }
      this.pos[1] = yBallistic;
      this.vel[1] = vyBallistic;
      this.gEff = this.airborne ? 0 : GRAVITY * 0.5;
    }
  }

  private stepFallen(dt: number, wake: WakeGenerator) {
    this.fallTimer += dt;
    // body in the water: strong drag, sinks to chest depth, tumbles to rest
    const k = Math.exp(-2.2 * dt);
    this.vel[0] *= k; this.vel[2] *= k;
    this.pos[0] += this.vel[0] * dt; this.pos[2] += this.vel[2] * dt;
    const h = wake.height(this.pos[0], this.pos[2]);
    this.vel[1] += -GRAVITY * dt;
    this.pos[1] = Math.max(h - 0.85, this.pos[1] + this.vel[1] * dt);
    if (this.pos[1] <= h - 0.85) this.vel[1] = 0;
    const target = this.fallReason === 'fell-backward' ? 1.4 : this.fallReason === 'fell-forward' ? -1.4 : Math.sign(this.roll || 1) * 1.4;
    if (this.fallReason === 'lost-balance-sideways' || this.fallReason === 'caught-edge') this.roll += (target - this.roll) * Math.min(1, 4 * dt);
    else this.pitch += (target - this.pitch) * Math.min(1, 4 * dt);
    this.yaw = wrap(this.yaw + this.yawRate * dt); this.yawRate *= Math.exp(-3 * dt);
    this.spray = 0;
  }
}
