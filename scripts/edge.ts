import { Simulation } from '../src/sim/Simulation';
const STILL={steer:0,lean:0.3,load:false,rotate:0};
const sim=new Simulation({speedKmh:29,ropeLength:13,wakeScale:1}); for(let i=0;i<240;i++)sim.step(STILL);
for(let i=0;i<96;i++) sim.step({...STILL,steer:1});
const s:any=sim.skier;
for(let i=0;i<80;i++){ sim.step({...STILL,steer:1,rotate:-1}); const fx=Math.cos(s.yaw),fz=Math.sin(s.yaw),sx=-fz,sz=fx; const uf=s.vel[0]*fx+s.vel[2]*fz, us=s.vel[0]*sx+s.vel[2]*sz; if(i%4==0) console.log(i,'rel',(s.relYaw*57.3).toFixed(0),'roll',(s.roll*57.3).toFixed(0),'us',us.toFixed(2),'edge',(s.edge).toFixed(2),s.fallReason); if(s.fallen)break;}
