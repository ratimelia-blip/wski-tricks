import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: Number(process.argv[2]??1) });
for(let i=0;i<120*3;i++)sim.step();
for(let i=0;i<120*2.5;i++){sim.step({steer:1,lean:0.5,load:false});const s=sim.skier;if(i%12==0){const sp=Math.hypot(s.vel[0],s.vel[2]);console.log((sim.time).toFixed(2),'sp',sp.toFixed(2),'vx',s.vel[0].toFixed(2),'vz',s.vel[2].toFixed(2),'yaw',(s.yaw*57.3).toFixed(0),'roll',(s.roll*57.3).toFixed(0),'eq',(s.rollEq*57.3).toFixed(0),'g',s.gEff.toFixed(1),'T',sim.rope.tension.toFixed(0),'air',s.airborne,'lat',s.pos[2].toFixed(2),s.fallReason)}}
