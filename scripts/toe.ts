import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: Number(process.argv[2]??29), ropeLength: 13, wakeScale: 1 });
const ST={steer:0,lean:0.2,load:false,rotate:0};
for(let i=0;i<240;i++) sim.step(ST);
console.log('toe on', sim.skier.startToeHold());
for(let i=0;i<360;i++){ sim.step(ST); if(i%60==0){const t=sim.telemetry(); console.log(t.t.toFixed(1),'pitch',t.pitchDeg.toFixed(0),'eq',t.pitchEqDeg.toFixed(0),'roll',t.rollDeg.toFixed(0),'T',t.tensionBW.toFixed(2),t.fallReason);} }
const rot=(dir:number,deg:number)=>{let acc=0,last=sim.skier.relYaw;for(let i=0;i<480;i++){sim.step({...ST,rotate:dir});let d=sim.skier.relYaw-last;if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;acc+=d;last=sim.skier.relYaw;if(Math.abs(acc)*57.3>=deg||sim.skier.fallen)break;}};
rot(1,150); for(let i=0;i<180;i++) sim.step(ST); rot(-1,150); for(let i=0;i<180;i++) sim.step(ST);
rot(1,320); for(let i=0;i<180;i++) sim.step(ST);
console.log(sim.skier.fallReason, sim.tricks.attempts.map(a=>a.code+':'+a.credited+':'+a.reasons.join(',')));
