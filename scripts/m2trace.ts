import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: 29, ropeLength: 13, wakeScale: 1 });
for(let i=0;i<240;i++) sim.step({steer:0,lean:0,load:false});
for(let i=0;i<90;i++){ sim.step({steer:0,lean:0.3,load:false,rotate:1}); const s=sim.skier; if(i%4==0) console.log(sim.time.toFixed(3),'rel',(s.relYaw*57.3).toFixed(0),'w',(s.yawRate*57.3).toFixed(0),'roll',(s.roll*57.3).toFixed(0),'eq',(s.rollEq*57.3).toFixed(0),'pitch',(s.pitch*57.3).toFixed(0),'peq',(s.pitchEq*57.3).toFixed(0),'T',sim.rope.tension.toFixed(0),'sp',Math.hypot(s.vel[0],s.vel[2]).toFixed(1),s.fallReason); if(s.fallen)break;}
