import { describe, it, expect } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot, BotTrick } from '../src/dev/WakeCutBot';
import type { SkierInput } from '../src/core/types';

function wake(trick: BotTrick, opts: { toe?: boolean; kmh?: number; tweak?: (sim: Simulation, inp: SkierInput, bot: WakeCutBot) => SkierInput } = {}) {
  const sim = new Simulation({ speedKmh: opts.kmh ?? 32, ropeLength: 13, wakeScale: 1 });
  for (let i = 0; i < 240; i++) sim.step({ steer: 0, lean: 0.2, load: false });
  if (opts.toe) { sim.skier.startToeHold(); for (let i = 0; i < 240; i++) sim.step({ steer: 0, lean: 0.2, load: false }); }
  const bot = new WakeCutBot(1, 2.6, true, trick);
  for (let i = 0; i < 120 * 25; i++) { let inp = bot.input(sim); if (opts.tweak) inp = opts.tweak(sim, inp, bot); sim.step(inp); if (sim.skier.fallen && sim.skier.fallTimer > 1) break; }
  const a = sim.tricks.attempts.filter((x) => !x.quiet);
  return { sim, a, credited: a.filter((x) => x.credited).map((x) => x.code), reasons: a.flatMap((x) => x.reasons).join(' | ') };
}

describe('Stepovers (9.21e)', () => {
  const cases: [string, BotTrick, boolean?][] = [
    ['WLB', { spin: -0.36, targetDeg: 180, leg: 1 }], ['WLO', { spin: -0.72, targetDeg: 360, leg: 1 }],
    ['WL5B', { spin: -1.08, targetDeg: 540, leg: 1 }], ['WL5LB', { spin: -1.08, targetDeg: 540, leg: 2 }],
    ['TWLB', { spin: -0.36, targetDeg: 180, leg: 1 }, true], ['TWLO', { spin: -0.72, targetDeg: 360, leg: 1 }, true],
  ];
  for (const [code, trick, toe] of cases) it(`${code}${toe ? ' (toe)' : ''}`, () => expect(wake(trick, { toe }).credited).toEqual([code]));

  it('leg over the line before the turn → 0, not scored as a plain wake turn', () => {
    const r = wake({ spin: -0.72, targetDeg: 360, leg: 1 }, { tweak: (_sim, inp, bot) => (bot.phase === "cut" ? { ...inp, leg: true } : inp) });
    expect(r.credited).toEqual([]);
    expect(r.reasons).toMatch(/before the turn/);
  });

  it('free foot not back on the ski at the end → not completed', () => {
    const r = wake({ spin: -0.36, targetDeg: 180, leg: 1 }, { tweak: (_sim, inp, bot) => (bot.phase === "done" ? { ...inp, leg: true } : inp) });
    expect(r.credited).toEqual([]);
    expect(r.reasons).toMatch(/not completed|before the turn/);
  });

  it('surface stepover LB (leg lifted with the 180)', () => {
    const sim = new Simulation({ speedKmh: 29, ropeLength: 13, wakeScale: 1 });
    const ST: SkierInput = { steer: 0, lean: 0.3, load: false };
    for (let i = 0; i < 240; i++) sim.step(ST);
    let acc = 0, last = sim.skier.relYaw;
    for (let i = 0; i < 480; i++) {
      sim.step({ ...ST, rotate: 1, leg: true });
      let d = sim.skier.relYaw - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; acc += d; last = sim.skier.relYaw;
      if (acc * 57.3 > 150) break;
    }
    for (let i = 0; i < 200; i++) sim.step(ST);
    expect(sim.tricks.attempts.filter((a) => a.credited).map((a) => [a.code, a.value])).toEqual([['LB', 110]]);
  });
});

describe('Ski-line (9.21f)', () => {
  it('SLB and SLO with the ski over a taut line in the air', () => {
    expect(wake({ spin: -0.36, targetDeg: 180, skiLine: true }).credited).toEqual(['SLB']);
    expect(wake({ spin: -0.72, targetDeg: 360, skiLine: true }).credited).toEqual(['SLO']);
  });
  it('ski-line attempted too low over the water → no credit with a reason', () => {
    const r = wake({ spin: -0.36, targetDeg: 180 }, { tweak: (sim, inp, bot) => (bot.phase === 'done' && sim.skier.airborne && sim.skier.pos[1] - sim.skier.surfaceH < 0.25 ? { ...inp, skiLine: true } : inp) });
    expect(r.credited).toEqual([]);
    expect(r.reasons).toMatch(/high enough|9\.21f/);
  });
});

describe('Twisting flips (9.21g)', () => {
  const cases: [string, BotTrick, (1 | -1)?][] = [
    ['BFLB', { flip: -1, spin: -0.36, targetDeg: 360 }], ['BFLO', { flip: -1, spin: -0.72, targetDeg: 360 }],
    ['FFLB', { flip: 1, spin: -0.36, targetDeg: 360 }],
  ];
  for (const [code, trick] of cases) it(code, () => {
    const r = wake(trick);
    expect(r.credited).toEqual([code]);
    expect(r.a[0].category).toBe('flip');
  });
});
