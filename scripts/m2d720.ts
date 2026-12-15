import { Simulation } from '../src/sim/Simulation';
const STILL={steer:0,lean:0.3,load:false,rotate:0};
const sim=new Simulation({speedKmh:29,ropeLength:13,wakeScale:1}); for(let i=0;i<240;i++)sim.step(STILL);
const s:any=sim.skier;
for(let i=0;i<300;i++){ sim.step({...STILL,rotate:1}); if(i%10==0) console.log(i,'rel',(s.relYaw*57.3).toFixed(0),'w',(s.yawRate*57.3).toFixed(0),'roll',(s.roll*57.3).toFixed(0),'eq',(s.rollEq*57.3).toFixed(0),'pitch',(s.pitch*57.3).toFixed(0),'peq',(s.pitchEq*57.3).toFixed(0),'T',sim.rope.tension.toFixed(0),'sp',Math.hypot(s.vel[0],s.vel[2]).toFixed(1),s.fallReason); if(s.fallen)break;}
