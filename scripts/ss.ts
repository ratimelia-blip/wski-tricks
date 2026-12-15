import { Simulation } from '../src/sim/Simulation';
const STILL={steer:0,lean:0,load:false,rotate:0};
const sim=new Simulation({speedKmh:29,ropeLength:13,wakeScale:1}); for(let i=0;i<240;i++)sim.step(STILL);
const s:any=sim.skier; let acc=0,last=s.relYaw;
const lat=Number(process.argv[2]??6); let rel=false, k=0;
for(let i=0;i<240;i++){ const r=!rel?0.5:0; sim.step({...STILL,rotate:r}); let d=s.relYaw-last; if(d>Math.PI)d-=2*Math.PI; if(d<-Math.PI)d+=2*Math.PI; acc+=d; last=s.relYaw; if(acc*57.3>=75 && !rel){ k++; if(k>=lat) rel=true;} if(i%6==0) console.log(i,'rel',(s.relYaw*57.3).toFixed(0),'w',(s.yawRate*57.3).toFixed(0),'roll',(s.roll*57.3).toFixed(0),'eq',(s.rollEq*57.3).toFixed(0),'pitch',(s.pitch*57.3).toFixed(0),'peq',(s.pitchEq*57.3).toFixed(0),'T',sim.rope.tension.toFixed(0),s.fallReason); if(s.fallen)break;}
