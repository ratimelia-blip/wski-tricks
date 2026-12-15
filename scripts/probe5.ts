import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 0 });
const st=(lbl:string,sec:number,inp:any)=>{for(let i=0;i<sec*120;i++){sim.step(inp); if(i%24==0){const t=sim.telemetry();console.log(lbl,t.t.toFixed(2),'lat',t.lateral.toFixed(2),'vz',t.lateralVel.toFixed(2),'roll',t.rollDeg.toFixed(0),'eq',t.rollEqDeg.toFixed(0),'yaw',t.yawDeg.toFixed(0),'T',t.tensionBW.toFixed(2),t.fallReason)}}};
st('n',2,{steer:0,lean:0,load:false});st('R',1,{steer:1,lean:0.4,load:false});st('L',2.4,{steer:-1,lean:0.4,load:false});
