import { Simulation } from '../src/sim/Simulation';
import { WakeCutBot, BotTrick } from '../src/dev/WakeCutBot';
const cases: [string, BotTrick, number, boolean][] = [
 ['WLB',{spin:-0.36,targetDeg:180,leg:1},32,false],['WLO',{spin:-0.72,targetDeg:360,leg:1},32,false],['WL5B',{spin:-1.08,targetDeg:540,leg:1},32,false],['WL5LB',{spin:-1.08,targetDeg:540,leg:2},32,false],
 ['SLB',{spin:-0.36,targetDeg:180,skiLine:true},32,false],['SLO',{spin:-0.72,targetDeg:360,skiLine:true},32,false],
 ['BFLB',{flip:-1,spin:-0.36,targetDeg:360},32,false],['BFLO',{flip:-1,spin:-0.72,targetDeg:360},32,false],['FFLB',{flip:1,spin:-0.36,targetDeg:360},32,false],
 ['TWLB',{spin:-0.36,targetDeg:180,leg:1},32,true],['TWLO',{spin:-0.72,targetDeg:360,leg:1},32,true],
];
for (const [name,trick,kmh,toe] of cases){
  const sim=new Simulation({speedKmh:kmh,ropeLength:13,wakeScale:1});
  for(let i=0;i<240;i++) sim.step({steer:0,lean:0.2,load:false}); if(toe){sim.skier.startToeHold(); for(let i=0;i<240;i++) sim.step({steer:0,lean:0.2,load:false});}
  const bot=new WakeCutBot(1,2.6,true,trick);
  for(let i=0;i<120*25;i++){ sim.step(bot.input(sim)); if(sim.skier.fallen&&sim.skier.fallTimer>1)break; }
  const a=sim.tricks.attempts.filter(x=>!x.quiet);
  console.log(name.padEnd(6), sim.skier.fallReason, a.map(x=>`${x.code}:${x.credited}:${x.reasons.join('|')}`).join(' ; '));
}
