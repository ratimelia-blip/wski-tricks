import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot } from '../src/dev/WakeCutBot';
const kind = process.argv[2] ?? 'spin'; const amt = Number(process.argv[3] ?? 1); const kmh = Number(process.argv[4] ?? 32); const side = Number(process.argv[5] ?? 1) as 1|-1;
const sim = new Simulation({ speedKmh: kmh, ropeLength: 13, wakeScale: 1 });
const trick = kind==='spin' ? { spin: amt*side*-1, targetDeg: Math.round(amt/0.36)*180 } : { flip: amt as 1|-1, targetDeg: 360 };
const bot = new WakeCutBot(side, 2.6, true, trick);
for (let i=0;i<120*25;i++){ sim.step(bot.input(sim)); if (sim.skier.fallen && sim.skier.fallTimer>1) break; }
console.log(kind, amt, kmh, side, 'fall', sim.skier.fallReason, sim.tricks.scoringLog.join(' ; '));
