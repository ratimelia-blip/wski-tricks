import * as THREE from 'three';

/** Sky dome, sun lighting and a recycled shoreline (hills + trees) on both sides of the lake. */
export class EnvironmentView {
  sun: THREE.DirectionalLight;
  private shore: THREE.Group[] = [];
  private segLen = 160;
  private sky: THREE.Mesh;

  constructor(scene: THREE.Scene, shadows: boolean) {
    scene.background = new THREE.Color('#cfe3ee');
    scene.fog = new THREE.Fog('#cfe3ee', 90, 520);
    const hemi = this.hemi = new THREE.HemisphereLight('#dfefff', '#2d4a3a', 0.9);
    scene.add(hemi);
    this.scene = scene;
    this.sun = new THREE.DirectionalLight('#fff4e0', 2.0);
    this.sun.position.set(30, 60, 40);
    if (shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(1024, 1024);
      const c = this.sun.shadow.camera; c.left = -6; c.right = 6; c.top = 6; c.bottom = -6; c.near = 1; c.far = 150;
      this.sun.shadow.bias = -0.0005;
    }
    scene.add(this.sun); scene.add(this.sun.target);

    const skyGeo = new THREE.SphereGeometry(700, 24, 12);
    this.sky = new THREE.Mesh(skyGeo, this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new THREE.Color('#548fd1') }, uBot: { value: new THREE.Color('#cfe3ee') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uTop, uBot; varying vec3 vP; void main(){ float h = clamp(vP.y,0.0,1.0); gl_FragColor = vec4(mix(uBot, uTop, pow(h,0.6)),1.0); }',
    }));
    scene.add(this.sky);

    const hillMat = new THREE.MeshStandardMaterial({ color: '#4d6b45', roughness: 1, flatShading: true });
    const treeMat = new THREE.MeshStandardMaterial({ color: '#2f4d2c', roughness: 1, flatShading: true });
    const beachMat = new THREE.MeshStandardMaterial({ color: '#b9a98a', roughness: 1 });
    let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 6; k++) {
      const g = new THREE.Group();
      for (const side of [-1, 1]) {
        const z0 = side * 135;
        const beach = new THREE.Mesh(new THREE.BoxGeometry(this.segLen, 0.4, 10), beachMat); beach.position.set(0, 0.1, z0); g.add(beach);
        for (let i = 0; i < 5; i++) {
          const h = 14 + rnd() * 22, r = 30 + rnd() * 25;
          const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), hillMat);
          hill.position.set(-this.segLen / 2 + (i + rnd()) * (this.segLen / 5), h / 2 - 1, z0 + side * (25 + rnd() * 25));
          g.add(hill);
        }
        const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(1.6, 7, 6), treeMat, 40);
        const m = new THREE.Matrix4();
        for (let i = 0; i < 40; i++) {
          const s = 0.7 + rnd() * 0.8;
          m.compose(new THREE.Vector3(-this.segLen / 2 + rnd() * this.segLen, 3.2 * s, z0 + side * (6 + rnd() * 14)), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
          trees.setMatrixAt(i, m);
        }
        g.add(trees);
      }
      g.position.x = (k - 2) * this.segLen;
      this.shore.push(g); scene.add(g);
    }
  }

  private dir = 1;
  private hemi!: THREE.HemisphereLight;
  private scene!: THREE.Scene;
  lake: 'day' | 'evening' = 'day';
  /** two lakes: bright day, and a warm low-sun evening */
  setLake(l: 'day' | 'evening') {
    this.lake = l;
    const ev = l === 'evening';
    const fogC = ev ? '#e8b48a' : '#cfe3ee';
    (this.scene.background as THREE.Color).set(fogC);
    (this.scene.fog as THREE.Fog).color.set(fogC);
    this.sun.color.set(ev ? '#ffb070' : '#fff4e0'); this.sun.intensity = ev ? 1.6 : 2.0;
    this.hemi.color.set(ev ? '#ffd3b0' : '#dfefff'); this.hemi.intensity = ev ? 0.7 : 0.9;
    this.skyMat.uniforms.uTop.value.set(ev ? '#6b5a9e' : '#548fd1'); this.skyMat.uniforms.uBot.value.set(ev ? '#f3b07c' : '#cfe3ee');
  }
  private skyMat!: THREE.ShaderMaterial;
  /** pass 2 runs the other way down the lake: the sun is on the other side */
  setDirection(d: 1 | -1) { this.dir = d; }

  update(focus: THREE.Vector3) {
    const span = this.segLen * this.shore.length;
    for (const g of this.shore) {
      while (g.position.x < focus.x - this.segLen * 2.5) g.position.x += span;
      while (g.position.x > focus.x + span - this.segLen * 2.5) g.position.x -= span;
    }
    this.sky.position.set(focus.x, 0, focus.z);
    this.sun.position.set(focus.x + 30 * this.dir, 60, focus.z + 40 * this.dir);
    this.sun.target.position.copy(focus);
  }
}
