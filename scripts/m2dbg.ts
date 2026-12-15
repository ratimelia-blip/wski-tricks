import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: 29, ropeLength: 13, wakeScale: 1 });
for(let i=0;i<240;i++) sim.step({steer:0,lean:0,load:false});
const s:any=sim.skier;
for(let i=0;i<60;i++){ sim.step({steer:0,lean:0.3,load:false,rotate:1}); if(i%3==0) console.log(i,'rel',(s.relYaw*57.3).toFixed(0),'roll',(s.roll*57.3).toFixed(0),'eq',(s.rollEq*57.3).toFixed(0),'seen',(s.rollEqSeen*57.3).toFixed(0),'pitch',(s.pitch*57.3).toFixed(0),'peq',(s.pitchEq*57.3).toFixed(0),'T',sim.rope.tension.toFixed(0),s.fallReason); if(s.fallen)break; }
