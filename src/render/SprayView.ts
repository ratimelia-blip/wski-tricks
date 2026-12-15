import * as THREE from 'three';

/** Pooled spray particles. Emission rates come from simulation telemetry (ski speed, slip, landings). */
export class SprayView {
  private max: number;
  private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private size: Float32Array;
  private geo: THREE.BufferGeometry;
  private next = 0;
  private mat!: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene, max = 700) {
    this.max = max;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.size = new Float32Array(max);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    const mat = this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 300 } },
      vertexShader: `attribute float aLife; attribute float aSize; varying float vL; uniform float uScale;
        void main(){ vL = aLife; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = aLife > 0.0 ? aSize * uScale / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vL; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
          if (d > 0.5 || vL <= 0.0) discard; float a = smoothstep(0.5, 0.1, d) * clamp(vL*1.6, 0.0, 0.75);
          gl_FragColor = vec4(0.95, 0.98, 1.0, a); }`,
    });
    const pts = new THREE.Points(this.geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
  }

  /** Point size scale ∝ viewport height so particles look the same on every screen. */
  setScale(viewportH: number) { this.mat.uniforms.uScale.value = viewportH * 0.9; }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number) {
    const i = this.next; this.next = (this.next + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.size[i] = size;
  }

  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 9.81 * dt;
      const k = Math.exp(-1.5 * dt);
      this.vel[i * 3] *= k; this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] *= 1 + dt * 0.8;
      if (this.pos[i * 3 + 1] < -0.05) this.life[i] = 0;
    }
    this.geo.attributes.position.needsUpdate = true;
    (this.geo.attributes.aLife as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  }
}
