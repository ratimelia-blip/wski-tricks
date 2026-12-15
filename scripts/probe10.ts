import { Simulation } from '../src/sim/Simulation';
import { BALANCE } from '../src/config';
const sim = new Simulation({ speedKmh: 13, ropeLength: 13, wakeScale: 0 });
sim.skier.balanceMargin = BALANCE.proMargin;
for(let i=0;i<120*5;i++){ sim.step(i<240?{steer:0,lean:0,load:false}:{steer:1,lean:0,load:false}); if(i%30==0){const t=sim.telemetry();console.log(t.t.toFixed(2),'roll',t.rollDeg.toFixed(0),'eq',t.rollEqDeg.toFixed(0),'sp',t.skierSpeed.toFixed(1),'lat',t.lateral.toFixed(1),'T',t.tensionBW.toFixed(2),t.fallReason)}}
