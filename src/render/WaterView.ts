import * as THREE from 'three';
import { wakeGLSL } from '../sim/WakeGenerator';
import type { WakeGenerator } from '../sim/WakeGenerator';

/**
 * Water surface: a grid that follows the camera, displaced in the vertex shader by the SAME wake
 * function the physics uses (wakeGLSL), so what you see is what the ski rides on.
 * Small ripples are normal-map only (no displacement) so they never disagree with physics.
 */
export class WaterView {
  mesh: THREE.Mesh;
  far: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
  private step: number;

  constructor(scene: THREE.Scene, segX: number, segZ: number, sizeX = 140, sizeZ = 90) {
    const geo = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    this.step = sizeX / segX;
    this.uniforms = {
      uTime: { value: 0 },
      uBoatX: { value: 0 }, uBoatZ: { value: 0 }, uTransom: { value: -3 }, uAmp: { value: 0.3 },
      uSunDir: { value: new THREE.Vector3(0.35, 0.8, 0.45).normalize() },
      uDeep: { value: new THREE.Color('#0b3a4a') },
      uShallow: { value: new THREE.Color('#1f6f7a') },
      uSky: { value: new THREE.Color('#bcd9ea') },
      uFogColor: { value: new THREE.Color('#cfe3ee') },
      uFogNear: { value: 60 }, uFogFar: { value: 260 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        uniform float uBoatX, uBoatZ, uTransom, uAmp;
        varying vec3 vWorld; varying vec3 vNormalW; varying float vWake; varying float vD; varying float vZ;
        ${wakeGLSL}
        float H(vec2 p){ return wakeHeight(uBoatX + uTransom - p.x, p.y - uBoatZ, uAmp); }
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          float h = H(w.xz);
          float e = 0.15;
          float hx = H(w.xz + vec2(e,0.0)) - H(w.xz - vec2(e,0.0));
          float hz = H(w.xz + vec2(0.0,e)) - H(w.xz - vec2(0.0,e));
          vNormalW = normalize(vec3(-hx/(2.0*e), 1.0, -hz/(2.0*e)));
          w.y += h; vWorld = w.xyz; vWake = h / max(uAmp, 0.01);
          vD = uBoatX + uTransom - w.x; vZ = w.z - uBoatZ;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform float uTime, uFogNear, uFogFar;
        uniform vec3 uSunDir, uDeep, uShallow, uSky, uFogColor;
        varying vec3 vWorld; varying vec3 vNormalW; varying float vWake; varying float vD; varying float vZ;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
        vec2 ripple(vec2 p){
          float t = uTime;
          float a = noise(p*0.9 + vec2(t*0.35, t*0.2)) - noise(p*0.9 + vec2(-t*0.25, t*0.3)+7.0);
          float b = noise(p*2.7 + vec2(t*0.6, -t*0.4)) - noise(p*2.7 + vec2(t*0.2, t*0.5)+3.0);
          return vec2(a*0.05 + b*0.025, (noise(p*1.3+vec2(t*0.3,0.0))-0.5)*0.06);
        }
        void main(){
          vec3 n = normalize(vNormalW + vec3(ripple(vWorld.xz).x, 0.0, ripple(vWorld.xz).y));
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0) * 0.9 + 0.06;
          vec3 base = mix(uDeep, uShallow, 0.35 + 0.25 * clamp(vWake, -1.0, 1.0));
          vec3 col = mix(base, uSky, fres);
          vec3 Hh = normalize(uSunDir + V);
          col += vec3(1.0, 0.95, 0.85) * pow(max(dot(n, Hh), 0.0), 220.0) * 2.2;
          // foam: prop wash along the centre close behind the boat, and on breaking crests
          float wash = (1.0 - smoothstep(0.0, 0.9 + vD*0.025, abs(vZ))) * (1.0 - smoothstep(2.0, 26.0, vD)) * step(0.0, vD);
          float crest = smoothstep(0.75, 1.0, vWake) * (1.0 - smoothstep(10.0, 60.0, vD));
          float fn = noise(vWorld.xz * 3.0 + vec2(uTime * 2.0, 0.0));
          float foam = clamp(wash * (0.25 + 0.5*fn) * (0.6 + 0.4*sin(vD*1.7 + fn*4.0)) + crest * fn * 0.6, 0.0, 1.0);
          col = mix(col, vec3(0.93, 0.97, 1.0), foam * 0.85);
          float fogF = smoothstep(uFogNear, uFogFar, length(cameraPosition - vWorld));
          gl_FragColor = vec4(mix(col, uFogColor, fogF), 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    // flat far water to the horizon (same colours, no wake)
    const farGeo = new THREE.PlaneGeometry(1200, 1200, 1, 1); farGeo.rotateX(-Math.PI / 2);
    this.far = new THREE.Mesh(farGeo, new THREE.MeshBasicMaterial({ color: '#2b6576', fog: true }));
    this.far.position.y = -0.06;
    scene.add(this.far);
  }

  setLake(l: 'day' | 'evening') {
    const ev = l === 'evening';
    this.uniforms.uDeep.value.set(ev ? '#2a2f4a' : '#0b3a4a'); this.uniforms.uShallow.value.set(ev ? '#6b5470' : '#1f6f7a');
    this.uniforms.uSky.value.set(ev ? '#f0b88c' : '#bcd9ea'); this.uniforms.uFogColor.value.set(ev ? '#e8b48a' : '#cfe3ee');
    (this.far.material as THREE.MeshBasicMaterial).color.set(ev ? '#5a4a62' : '#2b6576');
  }

  update(t: number, wake: Pick<WakeGenerator, 'boatX' | 'boatZ' | 'transomOffset' | 'amp'>, centerX: number, centerZ: number) {
    this.uniforms.uTime.value = t;
    this.uniforms.uBoatX.value = wake.boatX;
    this.uniforms.uBoatZ.value = wake.boatZ;
    this.uniforms.uTransom.value = wake.transomOffset;
    this.uniforms.uAmp.value = wake.amp;
    const s = this.step;
    this.mesh.position.set(Math.round(centerX / s) * s, 0, Math.round(centerZ / s) * s);
    this.far.position.x = centerX; this.far.position.z = centerZ;
  }
}
