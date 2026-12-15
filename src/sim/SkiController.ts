import { SKI } from '../config';
import { clamp } from '../core/vec';

/**
 * Trick-ski hydrodynamics (no fin, rounded both ends).
 * Forces are computed in the ski frame: f = along the ski (tip direction), s = to the ski's right.
 * Edge angle comes from the skier's actual body lean (you edge a ski by leaning), so grip,
 * carving and side-slip all follow from the balance state rather than from a button.
 */
export interface SkiForces { ff: number; fs: number; edge: number; slipAngle: number; spray: number }

export function skiHydro(uf: number, us: number, edgeRad: number, speed: number, normal: number): SkiForces {
  const edge = clamp(Math.abs(edgeRad) / SKI.maxEdgeRad, 0, 1);
  const cs = SKI.slipQuadFlat + SKI.slipQuadEdge * edge;
  const ff = -SKI.dragAlong * uf * Math.abs(uf);
  // planing speed factor: lateral grip needs forward speed to build hydrodynamic pressure
  const planing = clamp(speed / 6, 0.2, 1.0);
  // Edged planing ski: the water's reaction is (roughly) normal to the tilted ski base, so its
  // horizontal part is N·tan(edge). Below planing speed the ski cannot generate that reaction,
  // so a deep lean is unsupported and the skier topples inward — as in reality.
  const plane = carveFactor(uf, us);
  const carve = normal * Math.tan(clamp(edgeRad, -1.2, 1.2)) * plane;
  const fs = carve - (cs * us * Math.abs(us) + SKI.slipLinear * us) * planing;
  const slipAngle = Math.atan2(us, Math.abs(uf) + 1e-6);
  const spray = clamp((speed / 10) * (0.4 + Math.abs(us) / 3 + edge * 0.6), 0, 2);
  return { ff, fs, edge, slipAngle, spray };
}

/** How much the edged base acts as a carving surface: needs forward speed along the ski AND the ski
 * running roughly along its travel (cos⁴ of the slip angle) — a ski sliding sideways does not carve. */
export function carveFactor(uf: number, us: number) {
  const v = Math.hypot(uf, us) || 1e-6;
  const align = (uf / v) ** 4;
  return clamp((Math.abs(uf) / SKI.planingSpeed) ** 2, 0, 1) * align;
}
