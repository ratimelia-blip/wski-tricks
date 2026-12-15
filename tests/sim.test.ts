import { describe, it, expect } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { SkierInput } from '../src/core/types';
import { wakeGLSL, wakeHeight } from '../src/sim/WakeGenerator';
import { WAKE, BALANCE } from '../src/config';
import { WakeCutBot } from '../src/dev/WakeCutBot';

const mk = (kmh = 32, wake = 1) => new Simulation({ speedKmh: kmh, ropeLength: 13, wakeScale: wake });
const run = (sim: Simulation, sec: number, input: SkierInput | ((s: Simulation) => SkierInput) = { steer: 0, lean: 0, load: false }) => {
  for (let i = 0; i < Math.round(sec * 120); i++) sim.step(typeof input === 'function' ? input(sim) : input);
};

describe('Gate 1 — core simulation', () => {
  it('boat travels straight at the selected constant speed', () => {
    const sim = mk(30);
    run(sim, 10);
    expect(sim.boat.speedKmh).toBeCloseTo(30, 3);
    expect(sim.boat.z).toBe(0);
    expect(sim.boat.x).toBeCloseTo((30 / 3.6) * 10, 1);
  });

  it('skier is towed: stays behind the boat at rope length, upright, with steady tension', () => {
    const sim = mk(32);
    run(sim, 10);
    const t = sim.telemetry();
    expect(t.fallen).toBe(false);
    expect(Math.abs(t.lateral)).toBeLessThan(0.3);
    expect(sim.rope.distance).toBeGreaterThan(12.9);
    expect(sim.rope.distance).toBeLessThan(13.2);
    expect(t.tensionBW).toBeGreaterThan(0.25); // steady towing load
    expect(t.tensionBW).toBeLessThan(0.55);
    expect(t.pitchDeg).toBeGreaterThan(10); // leaning back against the rope
    expect(t.skierSpeed).toBeCloseTo(sim.boat.speed, 1);
  });

  it('rope tension responds to skier movement (cutting out loads the line)', () => {
    const sim = mk(32, 0); // flat water isolates the rope response
    run(sim, 3);
    const base = sim.rope.tension;
    let peak = 0;
    run(sim, 2.0, (s) => { peak = Math.max(peak, s.rope.tension); return { steer: 1, lean: 0.5, load: false }; });
    expect(peak).toBeGreaterThan(base * 1.8);
    expect(sim.telemetry().lateral).toBeGreaterThan(2);
  });

  it('touch input moves the skier both ways and the skier can swing back across the centre', () => {
    const sim = mk(32, 0);
    run(sim, 2);
    run(sim, 1.0, { steer: 1, lean: 0.4, load: false });
    let maxR = -1e9, minL = 1e9;
    run(sim, 1.0, (s) => { maxR = Math.max(maxR, s.telemetry().lateral); return { steer: 1, lean: 0.4, load: false }; });
    run(sim, 5, (s) => { minL = Math.min(minL, s.telemetry().lateral); return { steer: -1, lean: 0.4, load: false }; });
    expect(maxR).toBeGreaterThan(2);
    expect(minL).toBeLessThan(-1);
    expect(sim.skier.fallen).toBe(false);
  });

  it('ski is edged by body lean and side force follows the edge', () => {
    const sim = mk(32, 0);
    run(sim, 2);
    run(sim, 0.6, { steer: 1, lean: 0.3, load: false });
    expect(sim.skier.roll).toBeGreaterThan(0.25);
    expect(sim.skier.rollEq).toBeGreaterThan(0.15); // water reaction supports the lean
  });

  it('wake is generated behind the boat: two crests, a trough, nothing ahead of the transom', () => {
    const sim = mk(32);
    run(sim, 1);
    const w = sim.wake;
    const x = sim.skier.pos[0];
    const hw = w.crestHalfWidth(w.distBehind(x));
    expect(w.height(x, hw)).toBeGreaterThan(0.15);
    expect(w.height(x, -hw)).toBeCloseTo(w.height(x, hw), 6); // symmetric
    expect(w.height(x, 0)).toBeLessThan(0.02);
    expect(w.height(sim.boat.x + 5, hw)).toBe(0);
    // faster boat → smaller wake (planing)
    const slow = mk(24); const fast = mk(34);
    expect(slow.wake.amp).toBeGreaterThan(fast.wake.amp);
  });

  const botRun = (kmh: number, side: 1 | -1, pop: boolean) => {
    const sim = mk(kmh);
    const bot = new WakeCutBot(side, 2.6, pop);
    let maxAir = 0, landed = false;
    for (let i = 0; i < 120 * 25 && !landed && !sim.skier.fallen; i++) {
      sim.step(bot.input(sim));
      if (sim.skier.airborne) maxAir = Math.max(maxAir, sim.skier.airTime);
      if (bot.phase === 'done' && !sim.skier.airborne) landed = true;
    }
    return { sim, maxAir, landed };
  };

  for (const kmh of [24, 26, 29, 32, 34]) for (const side of [1, -1] as const) {
    it(`wake cut + pop at ${kmh} km/h from the ${side > 0 ? 'right' : 'left'}: real takeoff, flight, landing`, () => {
      const r = botRun(kmh, side, true);
      expect(r.sim.skier.events).toContain('pop');
      expect(r.maxAir).toBeGreaterThan(0.3);
      expect(r.landed).toBe(true);
      expect(r.sim.skier.fallen).toBe(false);
    });
  }

  it('a crouch held through the landing absorbs it and does not fire a second pop on release', () => {
    const sim = mk(29);
    const bot = new WakeCutBot(1, 2.6, true);
    for (let i = 0; i < 120 * 25 && !(bot.phase === 'done' && !sim.skier.airborne); i++) sim.step(bot.input(sim));
    const pops = sim.skier.events.filter((e) => e === 'pop').length;
    for (let i = 0; i < 120; i++) sim.step(bot.input(sim)); // releases the absorb crouch after 0.3 s
    expect(sim.skier.events.filter((e) => e === 'pop').length).toBe(pops);
  });

  it('the pop adds height over an un-popped crossing', () => {
    const h = (pop: boolean) => {
      const sim = mk(30); const bot = new WakeCutBot(1, 2.6, pop); let m = 0;
      for (let i = 0; i < 120 * 25 && bot.phase !== 'done'; i++) sim.step(bot.input(sim));
      for (let i = 0; i < 120 && sim.skier.airborne; i++) { sim.step(bot.input(sim)); m = Math.max(m, sim.skier.pos[1] - sim.skier.surfaceH); }
      return m;
    };
    expect(h(true)).toBeGreaterThan(h(false));
  });

  it('player can fall: leaning forward hard against the rope pulls the skier over the front', () => {
    const sim = mk(32);
    run(sim, 2);
    run(sim, 3, { steer: 0, lean: -1, load: false });
    // forward lean alone is within range at steady load; a sudden extra load must topple it
    run(sim, 2, { steer: 1, lean: -1, load: false });
    expect(sim.skier.fallen).toBe(true);
  });

  it('player can fall sideways: full lean at very low speed cannot be supported by the ski', () => {
    const sim = mk(13, 0);
    sim.skier.balanceMargin = BALANCE.proMargin;
    run(sim, 2);
    run(sim, 3, { steer: 1, lean: 0, load: false });
    expect(sim.skier.fallen).toBe(true);
    expect(sim.skier.fallReason).toBe('lost-balance-sideways');
  });

  it('Normal difficulty protects against over-leaning at low speed (no fall from stick alone)', () => {
    const sim = mk(13, 0);
    run(sim, 2); run(sim, 3, { steer: 1, lean: 0, load: false });
    expect(sim.skier.fallen).toBe(false);
  });

  it('after a fall the handle is released and restart restores a skiing state', () => {
    const sim = mk(13, 0);
    sim.skier.balanceMargin = BALANCE.proMargin;
    run(sim, 2); run(sim, 3, { steer: 1, lean: 0, load: false });
    expect(sim.skier.fallen).toBe(true);
    run(sim, 1);
    expect(sim.rope.tension).toBe(0);
    sim.restart();
    run(sim, 3);
    expect(sim.skier.fallen).toBe(false);
    expect(sim.rope.tension).toBeGreaterThan(0);
  });

  it('is deterministic for identical inputs', () => {
    const a = mk(); const b = mk();
    const inp = (s: Simulation): SkierInput => ({ steer: Math.sin(s.time * 1.3), lean: 0.3, load: s.time % 2 < 0.4 });
    run(a, 6, inp); run(b, 6, inp);
    expect(a.skier.pos).toEqual(b.skier.pos);
    expect(a.rope.tension).toBe(b.rope.tension);
  });

  it('no NaN under random input for 60 s', () => {
    const sim = mk();
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 120 * 60; i++) {
      sim.step({ steer: rnd(), lean: rnd(), load: rnd() > 0.5 });
      if (sim.skier.fallen && sim.skier.fallTimer > 1) sim.restart();
      expect(Number.isFinite(sim.skier.pos[0] + sim.skier.pos[1] + sim.skier.pos[2] + sim.rope.tension)).toBe(true);
    }
  });

  it('GLSL wake uses the same constants as the physics wake', () => {
    expect(wakeGLSL).toContain(String(WAKE.spreadTan));
    expect(wakeGLSL).toContain(String(WAKE.sigmaGrow));
    expect(wakeHeight(10, 0, 0.3)).toBeLessThan(0);
  });
});
