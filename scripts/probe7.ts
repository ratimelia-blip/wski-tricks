import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot } from '../src/dev/WakeCutBot';
const pop = process.argv[2]==='1';
const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
const bot = new WakeCutBot(1,2.6,pop);
for(let i=0;i<120*14;i++){ const inp=bot.input(sim); sim.step(inp); const t=sim.telemetry(); if(bot.phase!=='settle' && t.lateral>-3.5 && t.lateral<4.5 && i%3==0) console.log(t.t.toFixed(3),'lat',t.lateral.toFixed(2),'vz',t.lateralVel.toFixed(2),'vy',t.vy.toFixed(2),'h',t.height.toFixed(2),'surf',sim.skier.surfaceH.toFixed(2),'g',sim.skier.gEff.toFixed(1),'cr',t.crouch.toFixed(2),inp.load?'L':'',t.airborne?'AIR':'',sim.skier.events.slice(-1)[0]); if(bot.phase==='done'&&!t.airborne&&t.lateral<-3)break;}
