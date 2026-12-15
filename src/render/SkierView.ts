import * as THREE from 'three';
import { SKI, TOE } from '../config';
import type { SkierPhysics } from '../sim/SkierPhysics';
import type { V3 } from '../core/vec';

/**
 * Procedural athlete. Every joint is solved each frame from the PHYSICS state:
 *  - feet are locked to the ski bindings (ski pose = physics yaw + edge + surface pitch),
 *  - hips/torso follow the simulated roll/pitch lean and crouch,
 *  - two-bone IK puts the hands on the actual handle position and the knees between hip and binding.
 * Nothing here feeds back into physics.
 */
const UP = new THREE.Vector3(0, 1, 0);
const SEG = { thigh: 0.45, shin: 0.45, upperArm: 0.3, foreArm: 0.29, torso: 0.52, neck: 0.1 };

export class SkierView {
  group = new THREE.Group();
  ski: THREE.Group;
  handle: THREE.Mesh;
  private limbs: Record<string, THREE.Mesh> = {};
  private joints: Record<string, THREE.Mesh> = {};
  private head: THREE.Mesh;
  private bib!: THREE.Mesh;
  vestMat!: THREE.MeshStandardMaterial;
  skiMat!: THREE.MeshStandardMaterial;
  setColors(vest: string, ski: string) { this.vestMat.color.set(vest); this.skiMat.color.set(ski); }
  private torso: THREE.Mesh;
  private pelvis: THREE.Mesh;
  private tmp = new THREE.Vector3();
  private q = new THREE.Quaternion();
  handleL = new THREE.Vector3(); handleR = new THREE.Vector3();

  constructor(scene: THREE.Scene, shadows: boolean) {
    const skin = new THREE.MeshStandardMaterial({ color: '#c08a64', roughness: 0.65 });
    const suit = new THREE.MeshStandardMaterial({ color: '#16324f', roughness: 0.55 });
    const shorts = new THREE.MeshStandardMaterial({ color: '#111418', roughness: 0.7 });
    const vest = this.vestMat = new THREE.MeshStandardMaterial({ color: '#d43a2f', roughness: 0.5 });
    const capsule = (r: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1, 4, 10), mat); m.castShadow = shadows; this.group.add(m); return m; };
    const sphere = (r: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mat); m.castShadow = shadows; this.group.add(m); return m; };
    for (const s of ['L', 'R']) {
      this.limbs['thigh' + s] = capsule(0.075, shorts);
      this.limbs['shin' + s] = capsule(0.055, skin);
      this.limbs['upper' + s] = capsule(0.05, suit);
      this.limbs['fore' + s] = capsule(0.042, skin);
      this.joints['hand' + s] = sphere(0.045, skin);
      this.joints['knee' + s] = sphere(0.06, skin);
    }
    this.torso = capsule(0.15, vest);
    // facing cues: competition bib on the chest and a nose, so F/B position is readable at a glance
    const bib = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.22), new THREE.MeshStandardMaterial({ color: '#f4f4f4', side: THREE.DoubleSide }));
    bib.position.set(0.152, 0.05, 0); bib.rotation.y = Math.PI / 2; bib.scale.y = 0.5;
    this.torso.add(bib); this.bib = bib;
    this.pelvis = sphere(0.15, shorts); this.pelvis.scale.set(1, 0.8, 1.25);
    this.head = sphere(0.115, skin);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 6), skin);
    nose.rotation.x = Math.PI / 2; nose.position.set(0, -0.01, 0.12); this.head.add(nose);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: '#2b1d14' }));
    this.head.add(hair);

    // trick ski: short, wide, rounded both ends, two bindings
    this.ski = new THREE.Group();
    const shape = new THREE.Shape();
    const l = SKI.length / 2, w = SKI.width / 2, r = w * 0.95;
    shape.moveTo(-l + r, -w); shape.lineTo(l - r, -w); shape.absarc(l - r, 0, w, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-l + r, w); shape.absarc(-l + r, 0, w, Math.PI / 2, Math.PI * 1.5, false);
    const skiGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.008, bevelSegments: 2 });
    skiGeo.rotateX(-Math.PI / 2);
    const skiMesh = new THREE.Mesh(skiGeo, this.skiMat = new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.35 }));
    skiMesh.castShadow = shadows; this.ski.add(skiMesh);
    const bindMat = new THREE.MeshStandardMaterial({ color: '#202020', roughness: 0.6 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.13), bindMat); b1.position.set(SKI.frontBindingOffset, 0.08, 0); this.ski.add(b1);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.12), bindMat); b2.position.set(SKI.rearBindingOffset, 0.05, 0); b2.rotation.y = 0.35; this.ski.add(b2);
    scene.add(this.ski);

    this.handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 8), new THREE.MeshStandardMaterial({ color: '#222' }));
    this.handle.castShadow = shadows;
    scene.add(this.handle);
    scene.add(this.group);
  }

  private place(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    this.tmp.subVectors(b, a);
    const L = this.tmp.length();
    m.position.copy(a).addScaledVector(this.tmp, 0.5);
    this.q.setFromUnitVectors(UP, this.tmp.normalize());
    m.quaternion.copy(this.q);
    m.scale.set(1, Math.max(0.01, L - 0.08), 1);
  }

  /** Two-bone IK: returns the middle joint given root, target, lengths and a pole direction. */
  private ik(root: THREE.Vector3, target: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3): { mid: THREE.Vector3; end: THREE.Vector3 } {
    const d = new THREE.Vector3().subVectors(target, root);
    let dist = d.length();
    const maxR = l1 + l2 - 1e-3;
    const end = target.clone();
    if (dist > maxR) { d.setLength(maxR); end.copy(root).add(d); dist = maxR; }
    const dir = d.clone().normalize();
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const mid = root.clone().addScaledVector(dir, a).addScaledVector(p, h);
    return { mid, end };
  }

  update(s: SkierPhysics, handle: V3, ropeDir: V3, released: boolean, surfaceGrad: [number, number]) {
    const yaw = s.yaw;
    const fwd = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const right = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    const base = new THREE.Vector3(s.pos[0], s.pos[1] + 0.02, s.pos[2]);
    if (s.fallen) base.y = s.surfaceH - Math.min(0.45, s.fallTimer * 0.9); // body settles into the water

    // ski pose: yaw from physics, edge = body roll (scaled), pitch follows the surface slope
    const slopeF = surfaceGrad[0] * fwd.x + surfaceGrad[1] * fwd.z;
    const slopeS = surfaceGrad[0] * right.x + surfaceGrad[1] * right.z;
    const edge = s.fallen ? 0 : Math.max(-0.6, Math.min(0.6, s.roll * 0.8));
    this.ski.position.copy(base);
    this.ski.rotation.set(0, 0, 0);
    this.ski.quaternion.setFromEuler(new THREE.Euler(edge - Math.atan(slopeS), -yaw, Math.atan(slopeF), 'YXZ'));

    const skiQ = this.ski.quaternion;
    const footF = new THREE.Vector3(SKI.frontBindingOffset, 0.1, 0).applyQuaternion(skiQ).add(this.ski.position);
    const footR = new THREE.Vector3(SKI.rearBindingOffset, 0.08, 0).applyQuaternion(skiQ).add(this.ski.position);

    // lean vector from physics roll/pitch
    const lean = UP.clone()
      .applyAxisAngle(right, s.pitch) // + pitch = lean back (top moves to -fwd)
      .applyAxisAngle(fwd, s.roll); // + roll = lean right (top moves to +right)
    const crouch = s.crouch;
    const mid = footF.clone().add(footR).multiplyScalar(0.5);
    const hipH = 0.86 * (1 - 0.3 * crouch) * (s.skiLineUp ? 0.62 : 1);
    const hip = mid.clone().addScaledVector(lean, hipH);
    const chestLean = UP.clone().applyAxisAngle(right, s.pitch * 0.55).applyAxisAngle(fwd, s.roll * 0.8);
    const chest = hip.clone().addScaledVector(chestLean, SEG.torso).addScaledVector(fwd, 0.06 * crouch);
    const headP = chest.clone().addScaledVector(chestLean, SEG.neck + 0.2);

    this.pelvis.position.copy(hip);
    this.pelvis.quaternion.setFromUnitVectors(UP, lean);
    this.place(this.torso, hip.clone().addScaledVector(lean, 0.08), chest);
    // give the torso a facing (the capsule alone is rotationally symmetric)
    {
      const y = new THREE.Vector3().subVectors(chest, hip).normalize();
      const x = fwd.clone().addScaledVector(y, -fwd.dot(y)).normalize();
      const z = new THREE.Vector3().crossVectors(x, y);
      this.torso.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      // scale.y holds the capsule length; keep the bib undistorted
      this.bib.scale.y = 0.5 / Math.max(0.2, this.torso.scale.y);
    }
    this.head.position.copy(headP);
    this.head.lookAt(headP.clone().add(fwd));

    // legs: hips L/R, knee pole forward
    const hipL = hip.clone().addScaledVector(right, -0.1), hipR = hip.clone().addScaledVector(right, 0.1);
    const kneePole = fwd.clone().multiplyScalar(1).add(UP.clone().multiplyScalar(0.2));
    // front foot is the one nearer the tip: assign left leg → front binding (regular stance)
    const legF = this.ik(hipL, footF, SEG.thigh, SEG.shin, kneePole);
    // toe-hold: the rear foot leaves its toe plate and goes into the rope's strap (blending in while
    // the skier gets into it); the standing leg carries everything
    const H0 = new THREE.Vector3(handle[0], handle[1], handle[2]);
    const toeBlend = s.toe ? 1 - s.toeTransition / TOE.transitionTime : s.handTransition > 0 ? s.handTransition / TOE.transitionTime : 0;
    let footRT = footR.clone().lerp(H0, toeBlend);
    // stepover: free leg lifted high and swung over the line; ski-line: knees tucked to the chest
    if (s.legUp && !s.toe) footRT = hip.clone().addScaledVector(UP, -0.25).addScaledVector(right, 0.35).addScaledVector(fwd, 0.25);
    const legR = this.ik(hipR, footRT, SEG.thigh, SEG.shin, kneePole.clone().addScaledVector(right, 0.4));
    this.place(this.limbs.thighL, hipL, legF.mid); this.place(this.limbs.shinL, legF.mid, legF.end); this.joints.kneeL.position.copy(legF.mid);
    this.place(this.limbs.thighR, hipR, legR.mid); this.place(this.limbs.shinR, legR.mid, legR.end); this.joints.kneeR.position.copy(legR.mid);

    // handle + arms
    const rd = new THREE.Vector3(ropeDir[0], 0, ropeDir[2]).normalize();
    const barAxis = new THREE.Vector3(-rd.z, 0, rd.x);
    const H = new THREE.Vector3(handle[0], handle[1], handle[2]);
    const shL = chest.clone().addScaledVector(right, -0.2).addScaledVector(chestLean, -0.04);
    const shR = chest.clone().addScaledVector(right, 0.2).addScaledVector(chestLean, -0.04);
    if (toeBlend > 0.5) {
      // hands free: arms out for balance on one leg
      this.handleL.copy(shL).addScaledVector(right, -0.5).addScaledVector(UP, -0.15).addScaledVector(fwd, 0.1);
      this.handleR.copy(shR).addScaledVector(right, 0.5).addScaledVector(UP, -0.15).addScaledVector(fwd, 0.1);
    } else if (!released) {
      this.handleL.copy(H).addScaledVector(barAxis, -0.09);
      this.handleR.copy(H).addScaledVector(barAxis, 0.09);
      // keep the hand that is on the skier's left side on the left end of the bar
      if (this.handleL.distanceTo(shL) > this.handleR.distanceTo(shL)) { const t = this.handleL.clone(); this.handleL.copy(this.handleR); this.handleR.copy(t); }
    } else {
      this.handleL.copy(shL).addScaledVector(UP, 0.35).addScaledVector(right, -0.25);
      this.handleR.copy(shR).addScaledVector(UP, 0.35).addScaledVector(right, 0.25);
    }
    const elbowPole = UP.clone().multiplyScalar(-1).addScaledVector(fwd, -0.3);
    const armL = this.ik(shL, this.handleL, SEG.upperArm, SEG.foreArm, elbowPole.clone().addScaledVector(right, -0.6));
    const armR = this.ik(shR, this.handleR, SEG.upperArm, SEG.foreArm, elbowPole.clone().addScaledVector(right, 0.6));
    this.place(this.limbs.upperL, shL, armL.mid); this.place(this.limbs.foreL, armL.mid, armL.end); this.joints.handL.position.copy(armL.end);
    this.place(this.limbs.upperR, shR, armR.mid); this.place(this.limbs.foreR, armR.mid, armR.end); this.joints.handR.position.copy(armR.end);

    this.handle.position.copy(H);
    this.handle.quaternion.setFromUnitVectors(UP, barAxis);

    // somersault: rotate the whole athlete + ski + handle about the hips around the lateral axis
    const fa = s.airborne ? s.flipAngle : 0;
    if (fa !== 0) {
      const q = new THREE.Quaternion().setFromAxisAngle(right, -fa); // + = head toward the facing direction
      const pivot = hip.clone();
      const apply = (o: THREE.Object3D) => { o.position.sub(pivot).applyQuaternion(q).add(pivot); o.quaternion.premultiply(q); };
      for (const c of this.group.children) apply(c);
      apply(this.ski); apply(this.handle);
    }
  }

  /** Where the rope's free end (handle) is drawn when released. */
  setHandleFree(p: THREE.Vector3, dir: THREE.Vector3) {
    this.handle.position.copy(p);
    this.handle.quaternion.setFromUnitVectors(UP, new THREE.Vector3(-dir.z, 0, dir.x).normalize());
  }
}
