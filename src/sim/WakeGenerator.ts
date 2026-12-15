import { WAKE } from '../config';

/**
 * Parametric boat wake, stationary in the boat frame (the boat runs straight at constant speed,
 * so the wake is consistent and repeatable — Rule 9.02 straight path).
 * World frame: +x = boat travel, +z = right of travel, +y = up.
 * The SAME formula is emitted as GLSL (wakeGLSL) so the rendered surface equals the physics surface.
 */
export interface WakeParams { heightScale: number; speedKmh: number }

export class WakeGenerator {
  boatX = 0;
  boatZ = 0;
  transomOffset = -3.0;
  amp = 0;
  constructor(public params: WakeParams) { this.updateAmplitude(); }

  updateAmplitude() {
    const s = Math.max(10, this.params.speedKmh);
    this.amp = WAKE.baseHeight * this.params.heightScale * Math.pow(WAKE.refSpeedKmh / s, WAKE.speedExponent);
  }

  /** Distance behind the transom (positive behind the boat). */
  distBehind(x: number) { return this.boatX + this.transomOffset - x; }

  crestHalfWidth(d: number) { return WAKE.crestStart + Math.max(0, d) * WAKE.spreadTan; }

  height(x: number, z: number): number {
    const d = this.distBehind(x);
    return wakeHeight(d, z - this.boatZ, this.amp);
  }

  /** Surface gradient (dh/dx, dh/dz) by central differences. */
  gradient(x: number, z: number): [number, number] {
    const e = 0.02;
    return [
      (this.height(x + e, z) - this.height(x - e, z)) / (2 * e),
      (this.height(x, z + e) - this.height(x, z - e)) / (2 * e),
    ];
  }

  /** Which side of the wake centre / crest region a lateral offset is in. */
  region(x: number, z: number): 'outside-left' | 'left-crest' | 'trough' | 'right-crest' | 'outside-right' | 'none' {
    const d = this.distBehind(x);
    if (d <= 0 || d > WAKE.maxDist) return 'none';
    const zc = this.crestHalfWidth(d);
    const zz = z - this.boatZ;
    const sig = WAKE.sigma0 + d * WAKE.sigmaGrow;
    if (zz < -zc - sig) return 'outside-left';
    if (zz < -zc + sig) return 'left-crest';
    if (zz <= zc - sig) return 'trough';
    if (zz <= zc + sig) return 'right-crest';
    return 'outside-right';
  }
}

export function wakeHeight(d: number, z: number, amp: number): number {
  if (d <= 0 || d > WAKE.maxDist) return 0;
  const rise = smoothstep(0, WAKE.riseDist, d);
  const decay = Math.pow(WAKE.refDist / (d + WAKE.refDist * 0.25), WAKE.decayExp);
  const fade = 1 - smoothstep(WAKE.maxDist * 0.7, WAKE.maxDist, d);
  const A = amp * rise * decay * fade;
  const zc = WAKE.crestStart + d * WAKE.spreadTan;
  const sig = WAKE.sigma0 + d * WAKE.sigmaGrow;
  const az = Math.abs(z);
  const crest = Math.exp(-((az - zc) * (az - zc)) / (sig * sig));
  const trough = Math.exp(-(z * z) / (zc * zc * 0.5));
  return A * (crest - WAKE.troughDepth * trough);
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** GLSL twin of wakeHeight(). Keep in sync — tests/wake.test.ts checks constants are injected. */
export const wakeGLSL = `
float wakeHeight(float d, float z, float amp){
  if (d <= 0.0 || d > ${f(WAKE.maxDist)}) return 0.0;
  float rise = smoothstep(0.0, ${f(WAKE.riseDist)}, d);
  float decay = pow(${f(WAKE.refDist)} / (d + ${f(WAKE.refDist * 0.25)}), ${f(WAKE.decayExp)});
  float fade = 1.0 - smoothstep(${f(WAKE.maxDist * 0.7)}, ${f(WAKE.maxDist)}, d);
  float A = amp * rise * decay * fade;
  float zc = ${f(WAKE.crestStart)} + d * ${f(WAKE.spreadTan)};
  float sig = ${f(WAKE.sigma0)} + d * ${f(WAKE.sigmaGrow)};
  float az = abs(z);
  float crest = exp(-((az - zc) * (az - zc)) / (sig * sig));
  float trough = exp(-(z * z) / (zc * zc * 0.5));
  return A * (crest - ${f(WAKE.troughDepth)} * trough);
}`;
function f(n: number) { const s = String(n); return s.includes('.') || s.includes('e') ? s : s + '.0'; }
