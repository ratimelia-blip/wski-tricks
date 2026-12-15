import * as THREE from 'three';
import { COURSE } from '../game/CompetitionManager';

/** Trick course buoys (9.02/9.23 text): red entrance timing buoy, green buoy 50 m before it. */
export class CourseView {
  group = new THREE.Group();
  constructor(scene: THREE.Scene) {
    const mk = (color: string) => {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
      ball.position.y = 0.12; g.add(ball);
      return g;
    };
    const red = mk('#e0262a'); red.name = 'red';
    const green = mk('#1f9a4a'); green.name = 'green';
    red.position.set(0, 0, COURSE.buoyLateral);
    green.position.set(-COURSE.greenBefore, 0, COURSE.buoyLateral);
    this.group.add(red, green);
    this.group.visible = false;
    scene.add(this.group);
  }
  show(entryX: number, side: 1 | -1) {
    this.group.visible = true;
    this.group.position.set(entryX, 0, 0);
    this.group.scale.z = side; // boat may pass either side of the entry buoy (9.02)
  }
  hide() { this.group.visible = false; }
  bob(t: number) { for (const c of this.group.children) c.position.y = Math.sin(t * 2 + c.position.x) * 0.03; }
}
