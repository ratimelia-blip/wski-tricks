import { Simulation } from '../src/sim/Simulation';
const sim = new Simulation({ speedKmh: 32, ropeLength: 13, wakeScale: 1 });
const ST = { steer: 0, lean: 0, load: false };
for (let i = 0; i < 240; i++) sim.step(ST);
for (let i = 0; i < 180; i++) sim.step({ ...ST, steer: 1 });
for (let i = 0; i < 90; i++) sim.step(ST);
const rows: string[] = [];
for (let i = 0; i < 120 * 6 && !sim.skier.fallen; i++) {
  sim.step({ steer: -1, lean: 0, load: false });
  const s = sim.skier, t = sim.telemetry();
  rows.push(`${t.t.toFixed(2)} lat ${t.lateral.toFixed(1)} vz ${t.lateralVel.toFixed(1)} sp ${t.skierSpeed.toFixed(1)} T ${t.tensionBW.toFixed(2)} pitch ${t.pitchDeg.toFixed(0)} eq ${t.pitchEqDeg.toFixed(0)} roll ${t.rollDeg.toFixed(0)} req ${t.rollEqDeg.toFixed(0)} yaw ${t.yawDeg.toFixed(0)} ${t.airborne ? 'AIR' : ''} ${s.fallReason}`);
}
console.log(rows.filter((_, i) => i % 6 === 0).slice(-30).join('\n'));
