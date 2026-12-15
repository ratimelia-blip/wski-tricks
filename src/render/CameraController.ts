import * as THREE from 'three';
import { CAMERA } from '../config';

export type CameraMode = 'skier' | 'boat' | 'side' | 'wide' | 'close';
export const CAMERA_MODES: CameraMode[] = ['skier', 'boat', 'side', 'wide', 'close'];
export const CAMERA_LABEL: Record<CameraMode, string> = { skier: 'Skier', boat: 'Boat (judges)', side: 'Side', wide: 'Wide', close: 'Close' };

/**
 * Cameras are framed in the TRAVEL frame (boat direction), never the skier's yaw, so they never spin
 * during rotations. Every mode keeps skier, rope and wake in view. Smoothing is frame-rate independent.
 */
export class CameraController {
  cam: THREE.PerspectiveCamera;
  mode: CameraMode = 'skier';
  distanceScale = 1;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private init = false;

  constructor(aspect: number) {
    this.cam = new THREE.PerspectiveCamera(CAMERA.fov, aspect, 0.1, 1500);
  }

  update(dt: number, skier: THREE.Vector3, boat: THREE.Vector3, airborne: boolean) {
    const ds = this.distanceScale;
    let p: THREE.Vector3, l: THREE.Vector3;
    switch (this.mode) {
      case 'boat': // like the judges' boat video: from the pylon area looking back
        p = new THREE.Vector3(boat.x + 0.4, 2.35, boat.z + 0.6);
        l = new THREE.Vector3(skier.x, skier.y + 0.6, skier.z * 0.85);
        break;
      case 'side':
        p = new THREE.Vector3(skier.x + 2, 2.2, boat.z - 14 * ds);
        l = new THREE.Vector3(skier.x + 3, 0.8, skier.z * 0.5);
        break;
      case 'wide':
        p = new THREE.Vector3(skier.x - 14 * ds, 9 * ds, skier.z * 0.4);
        l = new THREE.Vector3((skier.x + boat.x) / 2, 0, skier.z * 0.5);
        break;
      case 'close':
        p = new THREE.Vector3(skier.x - 3.2 * ds, 1.6, skier.z * 0.85 + 1.2);
        l = new THREE.Vector3(skier.x + 1.5, skier.y + 0.8, skier.z);
        break;
      default: { // behind and above the skier, looking toward the boat so wake + rope stay in frame
        p = new THREE.Vector3(skier.x - CAMERA.distance * ds, CAMERA.height * ds + (airborne ? 0.3 : 0), skier.z * 0.7 + 1.1); // slight offset so the rope is never hidden behind the skier
        l = new THREE.Vector3(skier.x + 7, 0.6, skier.z * 0.55);
      }
    }
    if (!this.init) { this.pos.copy(p); this.look.copy(l); this.init = true; }
    const k = 1 - Math.exp(-CAMERA.followLerp * dt);
    // x follows tightly (constant forward speed), lateral and height are smoothed
    this.pos.x = p.x; this.look.x = l.x;
    this.pos.y += (p.y - this.pos.y) * k; this.pos.z += (p.z - this.pos.z) * k;
    this.look.y += (l.y - this.look.y) * k; this.look.z += (l.z - this.look.z) * k;
    this.cam.position.copy(this.pos);
    this.cam.lookAt(this.look);
  }

  snap() { this.init = false; }
}
