import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot } from '../src/dev/WakeCutBot';
for (const kmh of [22,26,29,32,34]) for (const side of [1,-1] as const) for (const pop of [true,false]) {
 const sim = new Simulation({ speedKmh: kmh, ropeLength: 13, wakeScale: 1 });
 const bot = new WakeCutBot(side,2.6,pop); let maxAir=0,maxH=0,vzT=0,landed=false;
 for(let i=0;i<120*14;i++){ sim.step(bot.input(sim)); const s=sim.skier; if(s.airborne){maxAir=Math.max(maxAir,s.airTime);maxH=Math.max(maxH,s.pos[1]-s.surfaceH); vzT=Math.max(vzT,Math.abs(s.vel[2]));} if(bot.phase==='done'&&!s.airborne&&!s.fallen) landed=true; if(s.fallen)break;}
 console.log(kmh,side,pop?'pop':'nopop','phase',bot.phase,'air',maxAir.toFixed(2),'h',maxH.toFixed(2),'vz',vzT.toFixed(1),'landed',landed,'fall',sim.skier.fallReason,'t',sim.time.toFixed(1));
}
