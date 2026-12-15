import * as THREE from 'three';
import { ROPE } from '../config';

/**
 * Visual towline: verlet chain between the pylon and the handle. When the physics line is taut
 * the chain is straight; when slack it sags and drags on the water. When released, the handle end
 * is free and trails behind the boat. The chain never applies force — RopeController does.
 */
export class RopeView {
  private n = ROPE.visualSegments;
  private p: THREE.Vector3[] = [];
  private prev: THREE.Vector3[] = [];
  private line: THREE.Mesh;
  private geo: THREE.BufferGeometry;
  private radial = 5;
  private radius = 0.022; // slightly thicker than a real 6–8 mm line so it stays readable on a phone
  private bridle: THREE.LineSegments;

  constructor(scene: THREE.Scene) {
    for (let i = 0; i <= this.n; i++) { this.p.push(new THREE.Vector3()); this.prev.push(new THREE.Vector3()); }
    // tube mesh rebuilt each frame from the chain points
    this.geo = new THREE.BufferGeometry();
    const R = this.radial, N = this.n + 1;
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * R * 3), 3));
    this.geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(N * R * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < R; k++) {
      const a = i * R + k, b = i * R + ((k + 1) % R), c = (i + 1) * R + k, d = (i + 1) * R + ((k + 1) % R);
      idx.push(a, c, b, b, c, d);
    }
    this.geo.setIndex(idx);
    this.line = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ color: '#fbf7e4', roughness: 0.6, emissive: '#3a3628' }));
    this.line.frustumCulled = false;
    scene.add(this.line);
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    this.bridle = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: '#f2f2e6' }));
    this.bridle.frustumCulled = false;
    scene.add(this.bridle);
  }

  private t = new THREE.Vector3(); private u = new THREE.Vector3(); private w = new THREE.Vector3();
  private writeTube() {
    const pos = this.geo.attributes.position.array as Float32Array;
    const nor = this.geo.attributes.normal.array as Float32Array;
    const R = this.radial;
    for (let i = 0; i <= this.n; i++) {
      const a = this.p[Math.max(0, i - 1)], b = this.p[Math.min(this.n, i + 1)];
      this.t.subVectors(b, a).normalize();
      this.u.set(0, 1, 0).cross(this.t);
      if (this.u.lengthSq() < 1e-6) this.u.set(1, 0, 0);
      this.u.normalize(); this.w.crossVectors(this.t, this.u);
      for (let k = 0; k < R; k++) {
        const ang = (k / R) * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang);
        const nx = this.u.x * c + this.w.x * s, ny = this.u.y * c + this.w.y * s, nz = this.u.z * c + this.w.z * s;
        const j = (i * R + k) * 3;
        nor[j] = nx; nor[j + 1] = ny; nor[j + 2] = nz;
        pos[j] = this.p[i].x + nx * this.radius; pos[j + 1] = this.p[i].y + ny * this.radius; pos[j + 2] = this.p[i].z + nz * this.radius;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }

  reset(a: THREE.Vector3, b: THREE.Vector3) {
    for (let i = 0; i <= this.n; i++) { this.p[i].lerpVectors(a, b, i / this.n); this.prev[i].copy(this.p[i]); }
  }

  /** a = pylon, b = handle (or null when released). */
  update(dt: number, a: THREE.Vector3, b: THREE.Vector3 | null, length: number, waterY: (x: number, z: number) => number, boatVel: THREE.Vector3) {
    const seg = (length - 0.6) / this.n; // last 0.6 m is the bridle
    const g = -9.81 * dt * dt;
    for (let i = 1; i <= this.n; i++) {
      if (i === this.n && b) continue;
      const p = this.p[i], q = this.prev[i];
      const vx = (p.x - q.x) * 0.985, vy = (p.y - q.y) * 0.985, vz = (p.z - q.z) * 0.985;
      q.copy(p);
      p.x += vx; p.y += vy + g; p.z += vz;
      const wy = waterY(p.x, p.z);
      if (p.y < wy + 0.01) { // floating line drags in the water (water is still)
        p.y = wy + 0.01;
        q.x = p.x - vx * 0.6; q.z = p.z - vz * 0.6;
      }
    }
    this.p[0].copy(a); this.prev[0].copy(a).addScaledVector(boatVel, -dt);
    const bridleEnd = new THREE.Vector3();
    for (let it = 0; it < 14; it++) {
      if (b) {
        // the chain ends at the bridle apex, 0.6 m from the handle toward the boat
        bridleEnd.subVectors(this.p[this.n - 1], b).setLength(0.6).add(b);
        this.p[this.n].copy(bridleEnd);
      }
      for (let i = 0; i < this.n; i++) {
        const p1 = this.p[i], p2 = this.p[i + 1];
        const dx = p2.x - p1.x, dy = p2.y - p1.y, dz = p2.z - p1.z;
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        if (d <= seg) continue; // a rope only resists stretching
        const diff = (d - seg) / d;
        const w1 = i === 0 ? 0 : 0.5, w2 = i + 1 === this.n && b ? 0 : i === 0 ? 1 : 0.5;
        p1.x += dx * diff * w1; p1.y += dy * diff * w1; p1.z += dz * diff * w1;
        p2.x -= dx * diff * w2; p2.y -= dy * diff * w2; p2.z -= dz * diff * w2;
      }
    }
    this.writeTube();

    const ba = this.bridle.geometry.attributes.position.array as Float32Array;
    const apex = this.p[this.n];
    const end = b ?? apex;
    const dir = new THREE.Vector3().subVectors(apex, this.p[this.n - 1]);
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(0.15);
    ba.set([apex.x, apex.y, apex.z, end.x + side.x, end.y, end.z + side.z, apex.x, apex.y, apex.z, end.x - side.x, end.y, end.z - side.z]);
    this.bridle.geometry.attributes.position.needsUpdate = true;
    return { freeEnd: this.p[this.n], freeDir: dir };
  }
}
