import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
for(let i=0;i<120*5;i++)sim.step(); console.log('neutral events',sim.skier.events.length);
for(let i=0;i<120*1.6;i++){sim.step({steer:1,lean:0.5,load:false}); }
console.log('after out', sim.skier.events.join(','));
