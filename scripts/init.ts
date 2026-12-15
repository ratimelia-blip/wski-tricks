import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
console.log('pylon',sim.boat.pylon(),'skier',sim.skier.pos,'handle',sim.handle);
sim.step(); console.log('dist',sim.rope.distance,'stretch',sim.rope.stretch,'T',sim.rope.tension, 'h',sim.handle);
