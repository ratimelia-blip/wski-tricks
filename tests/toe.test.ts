import { describe, it, expect } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot, BotTrick } from '../src/dev/WakeCutBot';
import type { SkierInput } from '../src/core/types';
import { TOE } from '../src/config';

const ST: SkierInput = { steer: 0, lean: 0.2, load: false, rotate: 0 };
function toeSim(kmh = 29) {
  const sim = new Simulation({ speedKmh: kmh, ropeLength: 13, wakeScale: 1 });
  for (let i = 0; i < 240; i++) sim.step(ST);
  expect(sim.skier.startToeHold()).toBe(true);
  for (let i = 0; i < 240; i++) sim.step(ST);
  return sim;
}
const rot = (sim: Simulation, dir: number, deg: number) => {
  let acc = 0, last = sim.skier.relYaw;
  for (let i = 0; i < 480; i++) { sim.step({ ...ST, rotate: dir }); let d = sim.skier.relYaw - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; acc += d; last = sim.skier.relYaw; if (Math.abs(acc) * 57.3 >= deg || sim.skier.fallen) break; }
};
const wait = (sim: Simulation, s = 1.5) => { for (let i = 0; i < s * 120; i++) sim.step(ST); };
const credited = (sim: Simulation) => sim.tricks.attempts.filter((a) => a.credited && !a.quiet).map((a) => a.code);

describe('Gate 5 — toe-hold (dedicated physics, not a re-labelled hand trick)', () => {
  it('the rope pulls at the strap foot, low and in front of the skier', () => {
    const sim = toeSim();
    expect(sim.skier.hold).toBe('toe');
    expect(sim.handle[1] - sim.skier.pos[1]).toBeCloseTo(TOE.strapHeight, 1);
    expect(sim.rope.tension).toBeGreaterThan(0);
  });

  it('on the strap the skier stands more upright than on the handle (rope applied low)', () => {
    const hand = new Simulation({ speedKmh: 29, ropeLength: 13, wakeScale: 1 });
    wait(hand, 4);
    const toe = toeSim();
    wait(toe, 2);
    expect(toe.skier.pitchEq).toBeLessThan(hand.skier.pitchEq * 0.7);
  });

  it('toe surface turns: TB, TF, TO with chart values 100/100/200', () => {
    const sim = toeSim();
    rot(sim, 1, 150); wait(sim); rot(sim, -1, 150); wait(sim); rot(sim, 1, 320); wait(sim);
    expect(credited(sim)).toEqual(['TB', 'TF', 'TO']);
    expect(sim.tricks.attempts.filter((a) => a.credited).map((a) => a.value)).toEqual([100, 100, 200]);
  });

  it('toe side slide TS (130)', () => {
    const sim = toeSim();
    rot(sim, 1, 80); wait(sim, 0.35); rot(sim, -1, 50); wait(sim);
    expect(credited(sim)).toEqual(['TS']);
  });

  it('toe wake turns: TWB and TWO', () => {
    for (const [trick, code] of [[{ spin: -0.36, targetDeg: 180 }, 'TWB'], [{ spin: -0.72, targetDeg: 360 }, 'TWO']] as [BotTrick, string][]) {
      const sim = toeSim(32);
      const bot = new WakeCutBot(1, 2.6, true, trick);
      for (let i = 0; i < 120 * 25; i++) { sim.step(bot.input(sim)); if (sim.skier.fallen && sim.skier.fallTimer > 1) break; }
      expect(credited(sim)).toEqual([code]);
    }
  });

  it('no flips on the toe-hold', () => {
    const sim = toeSim(32);
    const bot = new WakeCutBot(1, 2.6, true, { flip: -1, targetDeg: 360 });
    for (let i = 0; i < 120 * 25; i++) { sim.step(bot.input(sim)); if (sim.skier.fallen) break; }
    expect(sim.skier.events).toContain('flip-toe-impossible');
    expect(credited(sim)).toEqual([]);
  });

  it('hard cutting that a hand-held skier survives throws the one-legged toe skier', () => {
    const run = (toe: boolean) => {
      const sim = new Simulation({ speedKmh: 29, ropeLength: 13, wakeScale: 1 });
      wait(sim, 2); if (toe) sim.skier.startToeHold(); wait(sim, 2);
      for (let i = 0; i < 6 * 120 && !sim.skier.fallen; i++) sim.step({ ...ST, steer: 1, lean: 1 });
      for (let i = 0; i < 4 * 120 && !sim.skier.fallen; i++) sim.step({ ...ST, steer: -1, lean: 1 });
      return sim.skier.fallen;
    };
    expect(run(false)).toBe(false);
    expect(run(true)).toBe(true);
  });

  it('Hands: back from the strap to the handle without falling', () => {
    const sim = toeSim();
    expect(sim.skier.endToeHold()).toBe(true);
    wait(sim, 4);
    expect(sim.skier.hold).toBe('hand');
    expect(sim.skier.fallen).toBe(false);
    expect(sim.handle[1] - sim.skier.pos[1]).toBeGreaterThan(0.6); // handle back at hip height
  });

  it('cannot go into the strap mid-rotation or in the air', () => {
    const sim = new Simulation({ speedKmh: 29, ropeLength: 13, wakeScale: 1 });
    wait(sim, 2);
    rot(sim, 1, 60);
    expect(sim.skier.startToeHold()).toBe(false);
  });
});
