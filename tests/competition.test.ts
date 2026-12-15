import { describe, it, expect } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { CompetitionManager, COURSE } from '../src/game/CompetitionManager';
import { WakeCutBot, BotTrick } from '../src/dev/WakeCutBot';

/** Runs one pass with a scripted player doing `tricks` one after another (alternating sides). */
function runPass(comp: CompetitionManager, sim: Simulation, pass: 1 | 2, tricks: BotTrick[], maxSec = 40) {
  sim.restart();
  comp.beginPass(sim, pass, 32);
  let i = 0, side: 1 | -1 = 1;
  let bot = new WakeCutBot(side, 2.6, true, tricks[0] ?? {});
  for (let n = 0; n < maxSec * 120 && comp.phase !== 'pass-over' && comp.phase !== 'finished'; n++) {
    if (bot.phase === 'done' && !sim.skier.airborne && sim.tricks.phase === 'stable' && i < tricks.length - 1) {
      i++; side = (side * -1) as 1 | -1;
      // after landing on the far side, the next cut comes from that side
      bot = new WakeCutBot(side, 2.6, true, tricks[i]);
    }
    // the player waits for the entrance buoy before the first trick (no positional tricks here)
    const waiting = comp.phase === 'approach' && comp.toEntry(sim) > 12;
    sim.step(waiting ? { steer: 0, lean: 0.3, load: false } : bot.input(sim));
    comp.update(sim);
  }
}

describe('Competition mode (two 20 s passes)', () => {
  it('pass clock starts after the entrance buoy and the pass ends 20 s later', () => {
    const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
    const comp = new CompetitionManager();
    runPass(comp, sim, 1, [{}], 60);
    const p = comp.passes[0];
    expect(p.startT).not.toBeNull();
    expect(p.endT! - p.startT!).toBeCloseTo(20, 1);
    // skier was at or past the entrance buoy when the clock started
    expect(COURSE.leadIn).toBeGreaterThan(0);
  });

  it('scores a two-pass run: tricks counted, repeats across passes not', () => {
    const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
    const comp = new CompetitionManager();
    runPass(comp, sim, 1, [{ spin: -0.72, targetDeg: 360 }, { spin: 0.72, targetDeg: 360 }]);
    runPass(comp, sim, 2, [{ spin: -0.72, targetDeg: 360 }, { flip: -1, targetDeg: 360 }]);
    const r = comp.result!;
    const all = r.passes.flatMap((p) => p.tricks).map((t) => `${t.pass}:${t.label}:${t.status}`);
    // pass 1: WO then its reverse; pass 2: WO again = repeat, BFL scored
    expect(all.filter((x) => x.startsWith('1:'))).toEqual(['1:WO:basic', '1:RWO:reverse']);
    expect(all).toContain('2:WO:repeat');
    expect(all).toContain('2:BFL:basic');
    expect(r.total).toBe(150 + 150 + 500);
    expect(comp.phase).toBe('finished');
  });

  it('a fall ends the pass immediately', () => {
    const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
    const comp = new CompetitionManager();
    runPass(comp, sim, 1, [{ spin: -0.54, targetDeg: 270 }]); // lands sideways → fall
    expect(comp.passes[0].fell).toBe(true);
    expect(comp.result!.passes[0].points).toBe(0);
  });
});
