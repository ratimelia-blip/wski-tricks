import { skiHydro } from '../src/sim/SkiController';
for (const rel of [0,20,40,60,90]) { const v=8.1, r=rel/57.3; const uf=v*Math.cos(r), us=-v*Math.sin(r);
 for (const edge of [0, 0.1, 0.3]) { const h=skiHydro(uf,us,edge,v,736); console.log(rel, edge, 'ff',h.ff.toFixed(0),'fs',h.fs.toFixed(0)); } }
