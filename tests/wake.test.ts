import { describe, it, expect } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot, BotTrick } from '../src/dev/WakeCutBot';
import type { SkierInput } from '../src/core/types';

function runBot(kmh: number, side: 1 | -1, trick: BotTrick, tweak?: (sim: Simulation, inp: SkierInput, bot: WakeCutBot) => SkierInput) {
  const sim = new Simulation({ speedKmh: kmh, ropeLength: 13, wakeScale: 1 });
  const bot = new WakeCutBot(side, 2.6, true, trick);
  for (let i = 0; i < 120 * 25; i++) {
    let inp = bot.input(sim);
    if (tweak) inp = tweak(sim, inp, bot);
    sim.step(inp);
    if (sim.skier.fallen && sim.skier.fallTimer > 1) break;
  }
  const shown = sim.tricks.attempts.filter((a) => !a.quiet);
  return { sim, shown, credited: shown.filter((a) => a.credited).map((a) => a.code) };
}

describe('Gate 3 — wake tricks (airborne, across the crest, rotation with the pop)', () => {
  const spins: [number, string, number][] = [[0.36, 'WB', 180], [0.72, 'WO', 360], [1.08, 'W5B', 540], [1.44, 'W7F', 720]];
  for (const kmh of [26, 32]) for (const [w, code, deg] of spins) for (const side of [1, -1] as const) {
    it(`${code} at ${kmh} km/h cutting from the ${side > 0 ? 'right' : 'left'}`, () => {
      const r = runBot(kmh, side, { spin: -side * w, targetDeg: deg });
      expect(r.credited).toEqual([code]);
      expect(r.sim.skier.fallen).toBe(false);
    });
  }

  it('values come from the chart (1 ski): WB 80, WO 150, W5B 310, W7F 800', () => {
    const v = spins.map(([w, , deg]) => runBot(32, 1, { spin: -w, targetDeg: deg }).shown[0].value);
    expect(v).toEqual([80, 150, 310, 800]);
  });

  it('PRE-TURN: rotating on the water before the pop scores 0 (9.21b)', () => {
    const r = runBot(32, 1, {}, (sim, inp, bot) => {
      const t = sim.telemetry();
      // turn-only drag (no load) while still on the wake face
      if (bot.phase === 'cut' && !t.airborne && t.lateral < t.wakeHalfWidth + 0.8) return { ...inp, load: false, rotate: -1 };
      return inp;
    });
    expect(r.credited).toEqual([]);
    const reasons = r.shown.flatMap((a) => a.reasons).join(' ');
    expect(reasons).toMatch(/pre-turn|fall/);
  });

  it('a 270° wake spin is not credited as a 360 (lands sideways → fall)', () => {
    const r = runBot(32, 1, { spin: -0.54, targetDeg: 270 });
    expect(r.credited).toEqual([]);
    expect(r.sim.skier.fallen).toBe(true);
  });

  it('a spin popped on flat water (not across a crest) scores 0 and is not a surface turn (9.21d)', () => {
    const sim = new Simulation({ speedKmh: 32, ropeLength: 0 + 13, wakeScale: 0 });
    for (let i = 0; i < 240; i++) sim.step({ steer: 0, lean: 0.3, load: false });
    for (let i = 0; i < 48; i++) sim.step({ steer: 0, lean: 0.3, load: true, rotate: 0.36 });
    for (let i = 0; i < 360; i++) sim.step({ steer: 0, lean: 0.3, load: sim.skier.airborne });
    const shown = sim.tricks.attempts.filter((a) => !a.quiet);
    expect(shown.filter((a) => a.credited)).toEqual([]);
  });

  it('plain wake jumps (no rotation) produce no trick result', () => {
    const r = runBot(32, 1, {});
    expect(r.shown.length).toBe(0);
  });
});

describe('Flips (9.21g)', () => {
  for (const kmh of [26, 29, 32, 34]) {
    it(`back flip BFL at ${kmh} km/h`, () => {
      const r = runBot(kmh, 1, { flip: -1, targetDeg: 360 });
      expect(r.credited).toEqual(['BFL']);
      expect(r.shown[0].feetAboveHead).toBe(true);
      expect(r.shown[0].value).toBe(500);
    });
    it(`front flip FFL at ${kmh} km/h`, () => {
      const r = runBot(kmh, -1, { flip: 1, targetDeg: 360 });
      expect(r.credited).toEqual(['FFL']);
      expect(r.shown[0].value).toBe(800);
    });
  }

  it('an incomplete flip lands on the back/head → fall, no credit', () => {
    const r = runBot(32, 1, { flip: -1, targetDeg: 200 });
    expect(r.credited).toEqual([]);
    expect(r.sim.skier.fallReason).toBe('landed-mid-flip');
  });

  it('releasing a moment after the wake lifts the ski (late pop) still starts the flip', () => {
    let released = false, loading = false;
    const r = runBot(32, 1, { flip: -1, targetDeg: 360 }, (sim, inp, bot) => {
      // keep holding through the crest and let go only after the ski is airborne
      if (bot.phase === 'cut' && inp.load) loading = true;
      if (bot.phase === 'cut' && loading) return { ...inp, load: true, flip: -1 };
      if (bot.phase === 'done' && !released) {
        if (sim.skier.airborne && sim.skier.airTime > 0.04) { released = true; return { ...inp, load: false, flip: 0 }; }
        return { ...inp, load: true, flip: -1 };
      }
      return inp;
    });
    expect(r.sim.skier.events).toContain('pop-late');
    expect(r.sim.skier.events).toContain('flip-back');
  });

  it('a press that starts in the air never pops', () => {
    const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
    const bot = new WakeCutBot(1, 2.6, false, {});
    let pressed = 0;
    for (let i = 0; i < 120 * 25; i++) {
      const inp = bot.input(sim);
      if (sim.skier.airborne) { pressed++; sim.step({ ...inp, load: pressed < 20, flip: -1 }); } else sim.step({ ...inp, load: false });
    }
    expect(sim.skier.events).not.toContain('flip-back');
  });

  it('a weak set (little crouch) cannot start a flip', () => {
    const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
    for (let i = 0; i < 240; i++) sim.step({ steer: 0, lean: 0.3, load: false });
    for (let i = 0; i < 8; i++) sim.step({ steer: 0, lean: 0.3, load: true, flip: -1 }); // ~0.07 s of load
    sim.step({ steer: 0, lean: 0.3, load: false });
    expect(sim.skier.events).not.toContain('flip-back');
  });
});
