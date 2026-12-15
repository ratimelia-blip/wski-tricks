import { describe, it, expect } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import type { SkierInput } from '../src/core/types';
import type { TrickAttempt } from '../src/tricks/TrickRecognitionEngine';

const STILL: SkierInput = { steer: 0, lean: 0.3, load: false, rotate: 0 };
function setup(kmh = 29) {
  const sim = new Simulation({ speedKmh: kmh, ropeLength: 13, wakeScale: 1 });
  const results: TrickAttempt[] = [];
  sim.tricks.onResult = (a) => results.push(a);
  run(sim, 2, STILL);
  return { sim, results };
}
function run(sim: Simulation, sec: number, inp: SkierInput) { for (let i = 0; i < Math.round(sec * 120); i++) sim.step(inp); }
/** Player drags the rotation control until the measured rotation reaches `deg`, then lets go. */
function rotate(sim: Simulation, dir: 1 | -1, deg: number, extra: Partial<SkierInput> = {}) {
  let acc = 0, last = sim.skier.relYaw;
  for (let i = 0; i < 4 * 120; i++) {
    sim.step({ ...STILL, rotate: dir, ...extra });
    let d = sim.skier.relYaw - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    acc += d; last = sim.skier.relYaw;
    if (Math.abs(acc) * 180 / Math.PI >= deg || sim.skier.fallen) break;
  }
}
const credited = (r: TrickAttempt[]) => r.filter((a) => a.credited).map((a) => (a.reverse ? 'R' : '') + a.code);

describe('Gate 2 — surface tricks (recognised from measured motion)', () => {
  it('180 F-B then B-F are recognised, credited and valued from the chart (1 ski)', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 150); run(sim, 1.5, STILL);
    rotate(sim, -1, 150); run(sim, 1.5, STILL);
    expect(credited(results)).toEqual(['B', 'F']);
    expect(results.map((r) => r.value)).toEqual([60, 60]);
    expect(results[0].direction).toBe('right');
    expect(results[1].direction).toBe('left');
  });

  it('360 and its reverse (opposite direction, immediately after) → O, RO', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 320); run(sim, 1.5, STILL);
    rotate(sim, -1, 320); run(sim, 1.5, STILL);
    expect(credited(results)).toEqual(['O', 'RO']);
  });

  it('540 F-B and 720 are recognised', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 500); run(sim, 1.5, STILL);
    expect(credited(results)).toEqual(['5B']);
    rotate(sim, -1, 500); run(sim, 1.5, STILL);
    rotate(sim, 1, 680); run(sim, 1.5, STILL);
    expect(credited(results)).toEqual(['5B', '5F', '7F']);
  });

  it('a 270° rotation is NOT credited as a 360 (stopped and turned back to 180 → only B)', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 270); run(sim, 0.4, STILL); // stop sideways-backward
    rotate(sim, -1, 80); run(sim, 1.5, STILL);
    expect(credited(results)).not.toContain('O');
    expect(results.length).toBeGreaterThan(0);
  });

  it('side slide: turn 90°, stop, return, hesitate → S credited', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 80); run(sim, 0.35, STILL);
    rotate(sim, -1, 50); run(sim, 1.5, STILL);
    expect(credited(results)).toEqual(['S']);
    expect(results[0].value).toBe(40);
  });

  it('side slide without a stop at 90° is rejected with a reason', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 85); rotate(sim, -1, 60); run(sim, 1.5, STILL);
    expect(credited(results)).toEqual([]);
    expect(results[0].reasons.join()).toMatch(/stop/);
  });

  it('a small wiggle (< 70°) is not a side slide', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 45); run(sim, 0.3, STILL); rotate(sim, -1, 25); run(sim, 1.5, STILL);
    expect(credited(results)).toEqual([]);
    expect(results[0]?.reasons.join() ?? '').toMatch(/insufficient/);
  });

  it('rotating while hard on edge catches an edge → fall, no credit', () => {
    const { sim, results } = setup();
    run(sim, 0.8, { ...STILL, steer: 1 });
    rotate(sim, -1, 170, { steer: 1 });
    run(sim, 1.5, STILL);
    expect(sim.skier.fallen).toBe(true);
    expect(credited(results)).toEqual([]);
  });

  it('a trick followed by a fall inside the recovery window is not credited (9.17b)', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 150);
    // complete the turn, then fall immediately (forced) before 0.8 s have passed
    for (let i = 0; i < 120 && results.length === 0 && !sim.tricks.pending.length; i++) sim.step(STILL);
    sim.skier.fall('fell-forward');
    run(sim, 1.5, STILL);
    expect(credited(results)).toEqual([]);
    expect(results[0].reasons.join()).toMatch(/fell/);
  });

  it('no trick is credited just from holding the rotate control with no rotation happening (fallen)', () => {
    const { sim, results } = setup();
    sim.skier.fall('fell-forward');
    run(sim, 2, { ...STILL, rotate: 1 });
    expect(results.length).toBe(0);
  });

  it('every credited trick is recorded once', () => {
    const { sim, results } = setup();
    rotate(sim, 1, 150); run(sim, 3, STILL);
    expect(results.filter((r) => r.credited).length).toBe(1);
    expect(sim.tricks.scoringLog.length).toBe(1);
  });
});
