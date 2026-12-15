import { BALANCE, FLIP, GRAVITY, POP, ROPE, SKI, SKIER, TOE } from '../config';
import { V3, clamp, wrap } from '../core/vec';
import { FallReason, SkierInput } from '../core/types';
import { skiHydro, carveFactor } from './SkiController';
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
  gBal = GRAVITY;
  private absorbHeld = false;
  private takeoffPitch = 0.3;
  private windRot = 0;
  private loadFromWater = false;
  private landedThisStep = false;
  private windFlip = 0;
  /** somersault angle in the air (+ = forward: head toward the facing direction) */
  flipAngle = 0; flipRate = 0; maxFlipAbs = 0;
  lastFlipAngle = 0; lastMaxFlip = 0;
  popCount = 0;
  private spinFree = 0;
  /** Optional yaw command override for trick systems (Milestone 2+). */
  yawCommand: number | null = null;
  /** ski yaw relative to the direction of travel (0 = forward, ±π = backward) */
  relYaw = 0;
  private holdRel: number | null = null;
  /** rad: how far beyond the supported lean the skier will go (difficulty). */
  balanceMargin = BALANCE.assistedMargin;
  /** 'hand' = handle in the hands; 'toe' = rope's toe strap on the free (rear) foot — a different
   *  load path: the rope pulls low (at the foot), the skier balances on ONE leg (9.21i, Part 8). */
  hold: 'hand' | 'toe' = 'hand';
  toeTransition = 0;
  handTransition = 0; // s left while the foot comes out of the strap and the hands take the handle
  /** free leg lifted (stepover) / ski tucked over the line (ski-line) — measured by the recogniser */
  legUp = false; skiLineUp = false; // s left while the free foot goes into the strap (unstable, hands letting go)
  get toe() { return this.hold === 'toe'; }
  events: string[] = [];

  reset(x: number, z: number, speed: number, yaw = 0) {
    this.pos = [x, 0, z]; // y snapped to the surface on the first step
    this.vel = [speed, 0, 0];
    this.hold = 'hand'; this.toeTransition = 0; this.handTransition = 0;
    this.yaw = yaw; this.yawRate = 0; this.relYaw = 0; this.flipAngle = 0; this.flipRate = 0; this.maxFlipAbs = 0; this.windRot = 0; this.windFlip = 0; this.gBal = GRAVITY; this.loadAvg = GRAVITY; this.gEff = GRAVITY;
    this.roll = 0; this.rollRate = 0;
    this.pitch = 0.33; this.pitchRate = 0; this.rollEqSeen = 0; this.pitchEqSeen = 0.33;
    this.crouch = 0; this.airborne = false; this.airTime = 0;
    this.fallen = false; this.fallReason = 'none'; this.fallTimer = 0;
    this.rollDevT = this.pitchDevT = this.gripT = 0;
    this.yawCommand = null;
    this.firstStep = true;
  }

  /**
   * Handle (hands) position: in front of the hips when facing the boat, at the side when sideways,
   * behind the back when skiing backward (hands follow the body, the rope follows the hands).
   */
  handlePos(ropeDir: V3): V3 {
    if (this.toe) {
      const hx = ropeDir[0], hz = ropeDir[2];
      const n = Math.hypot(hx, hz) || 1;
      const reach = TOE.footReach * (1 - 0.3 * this.crouch);
      const toeP: V3 = [this.pos[0] + (hx / n) * reach, this.pos[1] + TOE.strapHeight * (1 - 0.3 * this.crouch), this.pos[2] + (hz / n) * reach];
      if (this.toeTransition <= 0) return toeP;
      // foot going into the strap: the attachment moves smoothly from the hands to the foot
      const a = 1 - this.toeTransition / TOE.transitionTime, sm = a * a * (3 - 2 * a);
      const handP = this.handHandlePos(ropeDir);
      return [handP[0] + (toeP[0] - handP[0]) * sm, handP[1] + (toeP[1] - handP[1]) * sm, handP[2] + (toeP[2] - handP[2]) * sm];
    }
    if (this.handTransition > 0) {
      // reverse of the above: the hands take the handle off the foot
      const hx = ropeDir[0], hz = ropeDir[2];
      const n = Math.hypot(hx, hz) || 1;
      const toeP: V3 = [this.pos[0] + (hx / n) * TOE.footReach, this.pos[1] + TOE.strapHeight, this.pos[2] + (hz / n) * TOE.footReach];
      const a = 1 - this.handTransition / TOE.transitionTime, sm = a * a * (3 - 2 * a);
      const handP = this.handHandlePos(ropeDir);
      return [toeP[0] + (handP[0] - toeP[0]) * sm, toeP[1] + (handP[1] - toeP[1]) * sm, toeP[2] + (handP[2] - toeP[2]) * sm];
    }
    return this.handHandlePos(ropeDir);
  }

  private handHandlePos(ropeDir: V3): V3 {
    // The hands keep the handle close to the hips on the boat side in every orientation (the arms pass it
    // around the body); only lean and crouch move it. Keeping the reach smooth avoids fake rope jerks.
    const c = this.facingRope(ropeDir);
    const h = SKIER.comHeight * (0.95 - 0.25 * this.crouch) * Math.cos(this.pitch) - (c < 0 ? 0.1 * -c : 0);
    const hx = ropeDir[0], hz = ropeDir[2];
    const n = Math.hypot(hx, hz) || 1;
    // body lean toward/away from the boat carries the hips (and hands) with it
    const leanToBoat = (-this.pitch * Math.cos(this.relYaw) - this.roll * Math.sin(this.relYaw)) * SKIER.comHeight * 0.8;
    const reach = SKIER.armReach + leanToBoat;
    return [this.pos[0] + (hx / n) * reach, this.pos[1] + h, this.pos[2] + (hz / n) * reach];
  }

  /** cos of the angle between the skier's facing (ski tip) and the direction to the boat. */
  facingRope(ropeDir: V3) {
    const n = Math.hypot(ropeDir[0], ropeDir[2]) || 1;
    return (Math.cos(this.yaw) * ropeDir[0] + Math.sin(this.yaw) * ropeDir[2]) / n;
  }

  /** Put the free foot into the toe strap. Only from a steady skiing position. */
  startToeHold(): boolean {
    if (this.hold === 'toe' || this.airborne || this.fallen || Math.abs(this.yawRate) > 1 || Math.abs(this.relYaw) > 0.4) return false;
    this.hold = 'toe'; this.toeTransition = TOE.transitionTime; this.events.push('toe-on');
    return true;
  }

  /** Take the foot out of the strap and the handle back in the hands. Only from a steady position. */
  endToeHold(): boolean {
    if (this.hold !== 'toe' || this.toeTransition > 0 || this.airborne || this.fallen || Math.abs(this.yawRate) > 1) return false;
    this.hold = 'hand'; this.handTransition = TOE.transitionTime; this.events.push('toe-off');
    return true;
  }

  private doPop(strength: number) {
    // Pop strength depends on how hard the skier was loaded into the water over the last ~0.25 s
    // (edging up the wake face compresses the legs); popping while unweighted is weak.
    const loadFactor = clamp(this.loadAvg / GRAVITY, 0.5, 1.5);
    this.vel[1] += POP.maxDv * this.crouch * loadFactor * strength * (this.toe ? TOE.popFactor : 1);
    this.events.push('pop');
    this.popCount++;
    // the wound-up hips/shoulders release the spin / somersault together with the pop
    if (Math.abs(this.windRot) > 0.05) { this.yawRate += this.windRot * SKI.spinImpulse; this.spinFree = 0.35; this.events.push('spin'); }
    // a somersault needs a real set against the wake: a half-hearted crouch cannot start one
    if (Math.abs(this.windFlip) > 0.05 && this.toe) this.events.push('flip-toe-impossible');
    else if (Math.abs(this.windFlip) > 0.05) {
      if (this.crouch >= FLIP.minCrouch) { this.flipRate = Math.sign(this.windFlip) * FLIP.impulse; this.events.push(this.windFlip > 0 ? 'flip-front' : 'flip-back'); }
      else this.events.push('flip-weak');
    }
    this.windRot = 0; this.windFlip = 0;
    this.crouch *= 0.3;
  }

  /**
   * Body lean is a WORLD quantity (e.g. leaning back from the boat). roll/pitch are its components in
   * the ski frame, so when the ski turns under the skier they must be re-projected, not carried along.
   */
  private rotateLean(d: number) {
    if (d === 0) return;
    const c = Math.cos(d), sn = Math.sin(d);
    const rot = (r: number, p: number): [number, number] => [p * sn + r * c, p * c - r * sn];
    [this.roll, this.pitch] = rot(this.roll, this.pitch);
    [this.rollRate, this.pitchRate] = rot(this.rollRate, this.pitchRate);
    [this.rollEqSeen, this.pitchEqSeen] = rot(this.rollEqSeen, this.pitchEqSeen);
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

    this.legUp = !!input.leg;
    this.skiLineUp = !!input.skiLine && this.airborne && !this.toe;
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
      // Edge angle: when the ski runs along its travel the body's inclination puts it on edge; when it is
      // turned across the travel (rotations, side slides) the skier keeps it flat with ankles/knees
      // (angulation), otherwise the uphill edge would hockey-stop the ski.
      const align = speedH > 0.5 ? (uf / speedH) ** 4 : 1;
      const edgeAngle = this.roll * align;
      // support load, low-passed: the legs/water don't change the load step-to-step (avoids contact chatter)
      this.gBal += (this.gEff - this.gBal) * Math.min(1, dt / 0.08);
      const hyd = skiHydro(uf, us, edgeAngle, speedH, m * Math.max(2, this.gBal));
      const cap = BALANCE.maxLateralForceBW * m * GRAVITY;
      hyd.fs = clamp(hyd.fs, -cap, cap);
      this.edge = hyd.edge * Math.sign(edgeAngle);
      this.slipAngle = hyd.slipAngle;
      this.spray = hyd.spray;
      Fx += hyd.ff * fx + hyd.fs * sx;
      Fz += hyd.ff * fz + hyd.fs * sz;

      // ---- balance: equilibrium lean where water reaction passes through CoM ----
      const N = m * Math.max(2, this.gBal);
      // Rope applied at height hR above the ski: with the handle (≈ CoM height) the rope needs no lean;
      // on the toe strap (low) part of the rope pull must be balanced by the lean too.
      const hC = SKIER.comHeight, hR = this.toe ? TOE.strapHeight : hC;
      const rf = ropeForce[0] * fx + ropeForce[2] * fz, rs = ropeForce[0] * sx + ropeForce[2] * sz;
      const k = (hC - hR) / hC;
      this.rollEq = Math.atan2(hyd.fs + rs * k, N);
      // Rope pulls at the hands (≈CoM height) forward; ski drag resists at the feet → lean back.
      this.pitchEq = Math.atan2(-(hyd.ff + rf * k), N);

      // skier perceives the equilibrium with a reaction lag
      const a = Math.min(1, dt / BALANCE.reactionTime);
      this.rollEqSeen += (this.rollEq - this.rollEqSeen) * a;
      this.pitchEqSeen += (this.pitchEq - this.pitchEqSeen) * a;
      // Player lean is given in the TRAVEL frame (stick right = lean to screen-right, pull down = lean
      // back from the boat) and projected onto the ski frame, so it works facing forward, backward or sideways.
      // (travel frame = direction of the skier's velocity, so a cut angle does not mix the axes)
      const relV = speedH > 0.5 ? wrap(this.yaw - Math.atan2(this.vel[2], this.vel[0])) : 0;
      const lp = input.lean * BALANCE.playerPitchRange, ls = input.steer * BALANCE.playerLeanRange;
      const pRoll = lp * Math.sin(relV) + ls * Math.cos(relV);
      const pPitch = lp * Math.cos(relV) - ls * Math.sin(relV);
      // The lateral (edge) lean is only partly auto-balanced when the ski is planing forward/backward,
      // because edging itself creates the side force (full auto-tracking would run away). When the ski
      // slides sideways (side slide / rotation) there is no carve feedback, so reflexes track it fully.
      const plane = carveFactor(uf, us);
      const assist = 1 - (1 - BALANCE.rollAssist) * plane;
      let rollCmd = this.rollEqSeen * assist + pRoll;
      const oneLeg = (this.toe ? TOE.balanceFactor * (this.toeTransition > 0 ? 0.6 : 1) : this.handTransition > 0 ? TOE.balanceFactor * 0.6 : 1) * (this.legUp ? TOE.balanceFactor : 1);
      const margin = this.balanceMargin * oneLeg;
      rollCmd = clamp(rollCmd, this.rollEqSeen - margin, this.rollEqSeen + margin);
      rollCmd = clamp(rollCmd, -BALANCE.maxRoll, BALANCE.maxRoll);
      const pitchCmd = this.pitchEqSeen + pPitch;
      const h = SKIER.comHeight;
      const gOverH = Math.max(2, this.gBal) / h;
      // Reflexes can move the body TOWARD the force equilibrium quickly (recovering), but can only
      // hold a small lean AWAY from it (over-leaning) — so imbalance is recoverable if caught early.
      const lim = (ctl: number, toEq: number, hold: number) => {
        const m = (Math.sign(ctl) === Math.sign(toEq) ? BALANCE.maxRecoverAcc : hold) * oneLeg;
        return clamp(ctl, -m, m);
      };
      const rollCtl = lim(BALANCE.rollKp * (rollCmd - this.roll) - BALANCE.rollKd * this.rollRate, this.rollEq - this.roll, BALANCE.maxRollAcc);
      const pitchCtl = lim(BALANCE.pitchKp * (pitchCmd - this.pitch) - BALANCE.pitchKd * this.pitchRate, this.pitchEq - this.pitch, BALANCE.maxPitchAcc);
      this.rollRate += (gOverH * Math.sin(this.roll - this.rollEq) + rollCtl) * dt;
      this.pitchRate += (gOverH * Math.sin(this.pitch - this.pitchEq) + pitchCtl) * dt;
      this.roll += this.rollRate * dt;
      this.pitch += this.pitchRate * dt;

      // ---- ski yaw ----
      // (1) Player rotation: hips/legs twist the ski on the water (limited torque).
      // (2) Tracking reflex: only when the ski is within ±trackWindow of forward or backward and the
      //     player is not rotating — it never completes a rotation for the player.
      // (3) Rope: a handle held at the hips pulls the body toward facing / backing the boat; the
      //     sideways position (90°) is unstable, which is what makes side slides hard to hold.
      // (4) Water yaw damping grows with speed.
      const velYaw = speedH > 0.5 ? Math.atan2(this.vel[2], this.vel[0]) : this.yaw;
      const rel = wrap(this.yaw - velYaw);
      const backward = Math.abs(rel) > Math.PI / 2;
      const track = backward ? velYaw + Math.PI : velYaw;
      const offTrack = Math.abs(wrap(this.yaw - track));
      let tq = 0;
      // While LOADING, a turn or flip input is a wind-up released with the pop (pop and rotation
      // together — 9.21d). Only a turn input WITHOUT load twists the ski on the water (which, before a
      // wake, is exactly a pre-turn).
      if (input.load) { this.windRot = input.rotate ?? 0; this.windFlip = input.flip ?? 0; }
      else if (!this.prevLoad) { this.windRot = 0; this.windFlip = 0; }
      this.loadFromWater = input.load;
      const rot = input.load ? 0 : input.rotate ?? 0;
      if (Math.abs(rot) > 0.05) {
        // muscle force–velocity: twisting torque fades as the spin approaches what legs can drive
        const along = Math.sign(rot) === Math.sign(this.yawRate) ? Math.abs(this.yawRate) / SKI.maxSpin : 0;
        tq += rot * SKI.rotTorque * (this.toe ? TOE.rotFactor : 1) * Math.max(0, 1 - along);
        this.holdRel = null;
      }
      else if (offTrack >= SKI.trackWindow) {
        // Rotation released while turned across the travel: the legs stop the spin and hold that
        // angle (a "stop", e.g. the 90° of a side slide) with limited torque — the rope can still win.
        if (this.holdRel === null) this.holdRel = rel;
        tq += clamp(SKI.yawKp * 1.5 * wrap(this.holdRel - rel) - SKI.yawKd * 2 * this.yawRate, -SKI.maxHoldTorque, SKI.maxHoldTorque);
      } else if (this.spinFree > 0) {
        // just popped with a released spin: the legs let it go until the ski is back on the water
        this.spinFree -= dt;
      } else {
        this.holdRel = null;
        const yawCmd = this.yawCommand ?? track;
        tq += clamp(SKI.yawKp * wrap(yawCmd - this.yaw) - SKI.yawKd * this.yawRate, -SKI.maxYawTorque, SKI.maxYawTorque);
      }
      if (tension > 0 && (offTrack >= SKI.trackWindow || Math.abs(rot) > 0.05)) {
        // (inside the tracking window the legs absorb this; it matters mid-rotation)
        const ropeYaw = Math.atan2(ropeForce[2], ropeForce[0]);
        tq -= (this.toe ? TOE.ropeYawArm : SKI.ropeYawArm) * tension * Math.sin(2 * wrap(this.yaw - ropeYaw));
      }
      if (this.spinFree <= 0) tq -= SKI.yawHydroDamp * this.yawRate * Math.min(1.5, speedH / 8);
      this.yawRate += (tq / SKIER.inertiaYaw) * dt;
      this.yaw = wrap(this.yaw + this.yawRate * dt);
      // lean lives in the TRAVEL frame: re-project only by the ski's rotation relative to travel
      this.rotateLean(wrap(wrap(this.yaw - velYaw) - this.relYaw));
      this.relYaw = wrap(this.yaw - velYaw);

      // ---- caught edge: big side-slip with the ski edged INTO the slide ----
      if (speedH > 3 && Math.abs(us) > 2.2 && Math.sign(us) === Math.sign(edgeAngle) && Math.abs(edgeAngle) > SKI.catchEdge) {
        this.fall('caught-edge');
      }
      // ---- pop on release ----
      if (this.prevLoad && !input.load && this.crouch > POP.minLoadForPop && !this.absorbHeld) this.doPop(1);
    } else {
      this.spray = 0;
      this.airTime += dt;
      // Late pop: the wake often lifts the ski a moment before the player lets go. Within a short
      // window the legs are still pushing off the last water contact, with fading strength.
      if (this.prevLoad && !input.load && !this.absorbHeld && this.airTime < POP.lateWindow && this.crouch > POP.minLoadForPop) {
        this.doPop(1 - 0.5 * (this.airTime / POP.lateWindow));
        this.events.push('pop-late');
      }
      // No contact → no balance reaction; body keeps its lean and momentum (small air damping).
      // Angular momentum is conserved in the air except for what the skier can pull from a taut rope
      // through the handle — a weak effect compared with rotation started on the water.
      if (tension > 0 && Math.abs(input.rotate ?? 0) > 0.05) this.yawRate += ((input.rotate ?? 0) * SKI.rotTorque * SKI.airHandleFactor / SKIER.inertiaYaw) * dt;
      this.yawRate *= 1 - 0.05 * dt;
      // Holding the pad in the air = tucked (arms and knees in): smaller moment of inertia, faster
      // rotation for the same angular momentum. Letting go = open = slower. This is how the skier
      // "spots" the landing.
      const tuck = input.load || this.skiLineUp ? FLIP.tuckFactor : 1;
      this.yaw = wrap(this.yaw + this.yawRate * tuck * dt);
      // somersault: free rotation about the lateral axis (tucking speeds it up a little)
      this.flipAngle += this.flipRate * tuck * dt;
      this.maxFlipAbs = Math.max(this.maxFlipAbs, Math.abs(this.flipAngle));
      const vY = Math.atan2(this.vel[2], this.vel[0]);
      this.rotateLean(wrap(wrap(this.yaw - vY) - this.relYaw));
      this.relYaw = wrap(this.yaw - vY);
      // In the air the skier can only change posture (ski vs. body), relaxing toward the commanded
      // lean and a landing stance; there is no water reaction to balance against.
      const rollCmd = input.steer * BALANCE.playerLeanRange * 0.5;
      // keep the lean-back stance from the takeoff (a skier does not stand up in the air): the body
      // relaxes only slowly toward a neutral 0.2 rad, and the stick can add or remove a little
      const pitchCmd = Math.max(0.2, this.takeoffPitch - 0.15 * this.airTime) + input.lean * BALANCE.playerPitchRange * 0.5;
      this.rollRate += (BALANCE.rollKp * 0.5 * (rollCmd - this.roll) - BALANCE.rollKd * this.rollRate) * dt;
      this.pitchRate += (BALANCE.pitchKp * 0.5 * (pitchCmd - this.pitch) - BALANCE.pitchKd * this.pitchRate) * dt;
      this.roll += this.rollRate * dt; this.pitch += this.pitchRate * dt;
      this.rollEqSeen = this.roll; this.pitchEqSeen = this.pitch;
    }
    // a crouch held through a landing is used to absorb it, not as a new pop when released
    // A press that STARTS in the air is a tuck/absorb, never a pop. A load carried off the water stays a
    // pending pop for POP.lateWindow, then becomes a tuck/absorb as well.
    if (this.airborne && input.load && (!this.prevLoad || !this.loadFromWater || this.airTime >= POP.lateWindow)) this.absorbHeld = true;
    if (this.airborne && input.load && this.loadFromWater) { this.windRot = input.rotate ?? this.windRot; this.windFlip = input.flip ?? this.windFlip; }
    if (!this.airborne && this.landedThisStep && input.load) this.absorbHeld = true;
    if (!input.load) { this.absorbHeld = false; this.loadFromWater = false; }
    this.prevLoad = input.load;

    // ---- grip limit ----
    const limit = this.toe ? TOE.strapLimitN : ROPE.gripLimitN;
    if (tension > limit * m * GRAVITY) { this.gripT += dt; if (this.gripT > ROPE.gripLimitTime) this.fall(this.toe ? 'toe-strap-pulled-off' : 'handle-pulled-away'); }
    else this.gripT = 0;
    if (this.toeTransition > 0) this.toeTransition = Math.max(0, this.toeTransition - dt);
    if (this.handTransition > 0) this.handTransition = Math.max(0, this.handTransition - dt);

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
    this.landedThisStep = false;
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
        // somersault must be finished: feet back under the body
        this.spinFree = 0;
        this.landedThisStep = true;
        // the ski slapping onto the water stops most of the remaining spin
        this.yawRate *= POP.landingSpinKeep;
        this.lastFlipAngle = this.flipAngle; this.lastMaxFlip = this.maxFlipAbs;
        const flipOff = Math.abs(wrap(this.flipAngle));
        this.flipAngle = 0; this.flipRate = 0; this.maxFlipAbs = 0;
        if (this.toe && impact > TOE.footTouchImpact) this.events.push('toe-foot-touch');
        if (flipOff > FLIP.landTol) this.fall('landed-mid-flip');
        else if (misAlign > POP.landingMaxMisalign) this.fall('bad-landing-orientation');
        else if (impact > POP.landingImpactFall * absorb) this.fall('hard-landing');
        // landing jolt to the pitch balance
        this.pitchRate -= (impact * 0.15) / (1 + this.crouch); // knees take most of it
      }
      this.pos[1] = hNew;
      this.vel[1] = surfRate;
      this.gEff = GRAVITY + clamp((this.vel[1] - prevVy) / dt, -GRAVITY * 0.9, GRAVITY * 2);
    } else {
      // Separation must exceed a small gap before the ski counts as airborne (skimming hysteresis),
      // otherwise tiny surface ripples would chatter between takeoff and landing.
      if (!this.airborne && yBallistic - hNew > 0.02) { this.airborne = true; this.airTime = 0; this.takeoffCount++; this.events.push('takeoff'); this.takeoffPitch = this.pitch; }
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
