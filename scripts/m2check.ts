import { Simulation } from '../src/sim/Simulation';
const STILL={steer:0,lean:0.3,load:false,rotate:0};
const mk=()=>{const sim=new Simulation({speedKmh:29,ropeLength:13,wakeScale:1}); for(let i=0;i<240;i++)sim.step(STILL); return sim;};
const run=(sim:any,sec:number,inp:any)=>{for(let i=0;i<sec*120;i++)sim.step(inp)};
const rot=(sim:any,dir:number,deg:number,extra:any={})=>{let acc=0,last=sim.skier.relYaw;for(let i=0;i<480;i++){sim.step({...STILL,rotate:dir,...extra});let d=sim.skier.relYaw-last;if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;acc+=d;last=sim.skier.relYaw;if(Math.abs(acc)*57.3>=deg||sim.skier.fallen)break;}};
let sim=mk(); run(sim,0.8,{...STILL,steer:1}); rot(sim,-1,170,{steer:1}); run(sim,1.5,STILL); console.log('edge test:',sim.skier.fallReason, sim.tricks.scoringLog);
sim=mk(); rot(sim,1,270); run(sim,0.4,STILL); rot(sim,-1,80); run(sim,1.5,STILL); console.log('270 test:',sim.tricks.scoringLog, sim.skier.fallReason);
sim=mk(); rot(sim,1,500); run(sim,1.5,STILL); rot(sim,-1,500); run(sim,1.5,STILL); rot(sim,1,680); run(sim,1.5,STILL); console.log('540/720:',sim.tricks.scoringLog);
// rotating without steering but at max tension? speed test
for (const k of [22,34]) { sim=new Simulation({speedKmh:k,ropeLength:13,wakeScale:1}); run(sim,2,STILL); rot(sim,1,150); run(sim,1.5,STILL); rot(sim,1,150); run(sim,1.5,STILL); console.log(k, sim.tricks.scoringLog, sim.skier.fallReason); }
