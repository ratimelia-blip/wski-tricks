import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot } from '../src/dev/WakeCutBot';
const sim = new Simulation({ speedKmh: 24, ropeLength: 13, wakeScale: 1 });
const bot = new WakeCutBot(1,2.6,true);
for(let i=0;i<120*25 && !sim.skier.fallen;i++){ sim.step(bot.input(sim)); }
console.log(sim.skier.fallReason, sim.skier.events.slice(-6), (sim.skier.yaw*57.3).toFixed(0), sim.skier.lastLandingImpact.toFixed(2));
