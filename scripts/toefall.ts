import { Simulation } from '../src/sim/Simulation';
const ST={steer:0,lean:0.2,load:false,rotate:0};
for (const toe of [false,true]) {
const sim = new Simulation({ speedKmh: 29, ropeLength: 13, wakeScale: 1 });
for(let i=0;i<240;i++) sim.step(ST); if(toe) sim.skier.startToeHold(); for(let i=0;i<240;i++) sim.step(ST);
let maxT=0; for (let i = 0; i < 6 * 120 && !sim.skier.fallen; i++) { sim.step({ ...ST, steer: 1, lean: 1 }); maxT=Math.max(maxT,sim.rope.tension);} 
for (let i = 0; i < 4 * 120 && !sim.skier.fallen; i++) { sim.step({ ...ST, steer: -1, lean: 1 }); maxT=Math.max(maxT,sim.rope.tension);} 
console.log(toe?'toe':'hand', sim.skier.fallReason, (maxT/736).toFixed(2)); }
