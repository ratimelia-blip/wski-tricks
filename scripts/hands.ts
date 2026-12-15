import { Simulation } from '../src/sim/Simulation';
const ST={steer:0,lean:0.2,load:false,rotate:0};
for (const k of [22,26,29,32,34]) for (const back of [false,true]) {
  const sim=new Simulation({speedKmh:k,ropeLength:13,wakeScale:1}); for(let i=0;i<240;i++)sim.step(ST);
  sim.skier.startToeHold(); for(let i=0;i<300;i++)sim.step(ST);
  if(back){ for(let i=0;i<120 && Math.abs(sim.skier.relYaw)<2.7;i++) sim.step({...ST,rotate:1}); for(let i=0;i<200;i++)sim.step(ST); }
  const ok=sim.skier.endToeHold(); let maxT=0; for(let i=0;i<480;i++){sim.step(ST); maxT=Math.max(maxT,sim.rope.tension);}
  console.log(k, back?'B':'F', ok, sim.skier.hold, sim.skier.fallReason, (maxT/736).toFixed(2));
}
