import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot } from '../src/dev/WakeCutBot';
const sim = new Simulation({ speedKmh: 34, ropeLength: 13, wakeScale: 1 });
const bot = new WakeCutBot(1,2.6,true);
for(let i=0;i<120*14;i++){ sim.step(bot.input(sim)); const t=sim.telemetry(); if(i%60==0) console.log(t.t.toFixed(2),bot.phase,'lat',t.lateral.toFixed(2),'vz',t.lateralVel.toFixed(2),'vy',t.vy.toFixed(2),'h',t.height.toFixed(2),t.airborne?'AIR':'','T',t.tensionBW.toFixed(2),'hw',t.wakeHalfWidth.toFixed(2));}
