import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
const log = (lbl:string)=>{const t=sim.telemetry();console.log(lbl, t.t.toFixed(2),'lat',t.lateral.toFixed(2),'vz',t.lateralVel.toFixed(2),'T',t.tensionBW.toFixed(2),'roll',t.rollDeg.toFixed(1),'eq',t.rollEqDeg.toFixed(1),'pitch',t.pitchDeg.toFixed(1),'peq',t.pitchEqDeg.toFixed(1),'yaw',t.yawDeg.toFixed(1),'h',t.height.toFixed(2),'air',t.airborne,t.wakeRegion,'fall',t.fallReason)};
for(let i=0;i<120*4;i++){sim.step();if(i%60==0)log('neutral');}
// swing out right
for(let i=0;i<120*2.0;i++){sim.step({steer:1,lean:0.6,load:false});if(i%24==0)log('out');}
for(let i=0;i<120*0.6;i++){sim.step({steer:0,lean:0.3,load:false});if(i%24==0)log('hold');}
// cut in toward left with load then pop
for(let i=0;i<120*3;i++){const t=sim.telemetry();const load = !t.airborne && t.lateral<1.6+2 && t.lateral>0.2 ; sim.step({steer:-1,lean:0.8,load: sim.telemetry().lateral> sim.telemetry().wakeHalfWidth}); if(i%12==0)log('cut');}
console.log(sim.skier.events.slice(-12));
