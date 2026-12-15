import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: Number(process.argv[2]??32), ropeLength: 13, wakeScale: 1 });
for(let i=0;i<120*3;i++)sim.step();
for(let i=0;i<120*1.6;i++)sim.step({steer:1,lean:0.5,load:false});
for(let i=0;i<120*0.8;i++)sim.step({steer:0,lean:0.4,load:false});
let maxAir=0, maxH=0;
for(let i=0;i<120*3;i++){const t=sim.telemetry();const hw=t.wakeHalfWidth;
 const load = !t.airborne && t.lateral > hw-0.1 && t.lateral < hw+2.2;
 sim.step({steer:-1,lean:0.7,load});
 const s=sim.skier; maxH=Math.max(maxH,t.height); if(t.airborne) maxAir=Math.max(maxAir,s.airTime);
 if(i%10==0)console.log(t.t.toFixed(2),'lat',t.lateral.toFixed(2),'vz',t.lateralVel.toFixed(2),'vy',t.vy.toFixed(2),'h',t.height.toFixed(2),'roll',t.rollDeg.toFixed(0),'eq',t.rollEqDeg.toFixed(0),'pitch',t.pitchDeg.toFixed(0),'peq',t.pitchEqDeg.toFixed(0),'T',t.tensionBW.toFixed(2),'cr',t.crouch.toFixed(2),t.airborne?'AIR':'',t.wakeRegion,t.fallReason);}
console.log('maxAir',maxAir.toFixed(2),'maxH',maxH.toFixed(2), sim.skier.events.join(','));
