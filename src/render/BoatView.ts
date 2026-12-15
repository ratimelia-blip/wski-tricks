import * as THREE from 'three';
import { BOAT } from '../config';

/** Procedural tournament inboard (direct-drive, centre pylon, low wraparound windshield). */
export class BoatView {
  group = new THREE.Group();
  constructor(scene: THREE.Scene) {
    const L = BOAT.length, B = BOAT.beam;
    // hull: loft between gunwale outline (y=0.75) and chine/keel outline (y=-0.3)
    const outline = (w: number, n = 24) => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n; // 0 = stern, 1 = bow
        const x = -L / 2 + t * L;
        const bowT = Math.max(0, (t - 0.55) / 0.45);
        const half = (w / 2) * Math.sqrt(Math.max(0, 1 - bowT * bowT)) * (t < 0.04 ? 0.96 : 1);
        pts.push([x, half]);
      }
      return pts;
    };
    const top = outline(B), bot = outline(B * 0.55);
    const pos: number[] = []; const idx: number[] = [];
    const ring = (o: [number, number][], y: number, bowLift: number) => {
      const r: number[] = [];
      for (const [x, h] of o) { const lift = Math.max(0, (x - L * 0.15) / (L * 0.35)) * bowLift; r.push(pos.length / 3); pos.push(x, y + lift, h); }
      for (let i = o.length - 1; i >= 0; i--) { const [x, h] = o[i]; const lift = Math.max(0, (x - L * 0.15) / (L * 0.35)) * bowLift; r.push(pos.length / 3); pos.push(x, y + lift, -h); }
      return r;
    };
    const rt = ring(top, 0.75, 0.12), rb = ring(bot, -0.32, 0.45);
    for (let i = 0; i < rt.length; i++) {
      const j = (i + 1) % rt.length;
      idx.push(rt[i], rb[i], rt[j], rt[j], rb[i], rb[j]);
    }
    const hullGeo = new THREE.BufferGeometry();
    hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hullGeo.setIndex(idx); hullGeo.computeVertexNormals();
    const hull = new THREE.Mesh(hullGeo, new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }));
    this.group.add(hull);
    // stripe
    const stripeGeo = hullGeo.clone();
    const stripe = new THREE.Mesh(stripeGeo, new THREE.MeshStandardMaterial({ color: '#c8202f', roughness: 0.4, side: THREE.DoubleSide }));
    stripe.scale.set(1.002, 0.18, 1.01); stripe.position.y = 0.42;
    this.group.add(stripe);
    // deck
    const deckShape = new THREE.Shape();
    top.forEach(([x, h], i) => (i === 0 ? deckShape.moveTo(x, h) : deckShape.lineTo(x, h)));
    for (let i = top.length - 1; i >= 0; i--) deckShape.lineTo(top[i][0], -top[i][1]);
    const deck = new THREE.Mesh(new THREE.ShapeGeometry(deckShape), new THREE.MeshStandardMaterial({ color: '#e9ecef', roughness: 0.6, side: THREE.DoubleSide }));
    deck.rotation.x = Math.PI / 2; deck.position.y = 0.76;
    this.group.add(deck);
    // cockpit well
    const well = new THREE.Mesh(new THREE.BoxGeometry(L * 0.55, 0.05, B * 0.78), new THREE.MeshStandardMaterial({ color: '#3a4652', roughness: 0.9 }));
    well.position.set(-0.15, 0.78, 0); this.group.add(well);
    // seats + engine box (centre, direct drive)
    const seatMat = new THREE.MeshStandardMaterial({ color: '#20262c', roughness: 0.7 });
    const engine = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.38, 0.62), seatMat); engine.position.set(-0.4, 0.98, 0); this.group.add(engine);
    for (const z of [-0.65, 0.65]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.55), seatMat); s.position.set(0.6, 0.95, z); this.group.add(s); }
    const rear = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, B * 0.78), seatMat); rear.position.set(-2.05, 0.95, 0); this.group.add(rear);
    // windshield
    const ws = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.38, 24, 1, true, -Math.PI * 0.5, Math.PI), new THREE.MeshStandardMaterial({ color: '#9fc7dd', transparent: true, opacity: 0.45, roughness: 0.05, side: THREE.DoubleSide }));
    ws.position.set(1.2, 1.0, 0); ws.scale.set(0.7, 1, 1.05); this.group.add(ws);
    // pylon (tow point)
    const chrome = new THREE.MeshStandardMaterial({ color: '#d7dde2', metalness: 0.9, roughness: 0.2 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, BOAT.pylonHeight - 0.75, 12), chrome);
    pole.position.set(BOAT.pylonForward, 0.75 + (BOAT.pylonHeight - 0.75) / 2, 0); this.group.add(pole);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), chrome); ball.position.set(BOAT.pylonForward, BOAT.pylonHeight, 0); this.group.add(ball);
    // swim platform
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, B * 0.8), new THREE.MeshStandardMaterial({ color: '#6b4d32', roughness: 0.8 }));
    plat.position.set(-L / 2 - 0.2, 0.15, 0); this.group.add(plat);
    // driver
    const skin = new THREE.MeshStandardMaterial({ color: '#c99a76' });
    const driver = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.4, 4, 8), new THREE.MeshStandardMaterial({ color: '#2a6fb0' }));
    driver.position.set(0.6, 1.3, -0.65); this.group.add(driver);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), skin); head.position.set(0.6, 1.68, -0.65); this.group.add(head);
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    scene.add(this.group);
  }

  update(x: number, z: number, pitch: number, t: number) {
    this.group.position.set(x, 0.02 + Math.sin(t * 3.1) * 0.012, z);
    this.group.rotation.z = pitch + Math.sin(t * 2.3) * 0.004;
    this.group.rotation.x = Math.sin(t * 1.7) * 0.006;
  }
}
