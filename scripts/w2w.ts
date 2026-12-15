import { Simulation } from '../src/sim/Simulation';
// human-like: swing out wide, then hold the stick hard into the cut the whole way across (even in the air)
const res: Record<string, number> = {};
for (const k of [26, 29, 32, 34]) for (const pop of [false, true]) for (const lean of [0, 0.3, 1]) for (const hold of [true, false]) {
  const sim = new Simulation({ speedKmh: k, ropeLength: 13, wakeScale: 1 });
  const ST = { steer: 0, lean: 0.3, load: false };
  for (let i = 0; i < 240; i++) sim.step(ST);
  for (let i = 0; i < 180; i++) sim.step({ ...ST, steer: 1 });
  for (let i = 0; i < 90; i++) sim.step(ST);
  let landed = 0, info = '';
  for (let i = 0; i < 120 * 6 && !sim.skier.fallen; i++) {
    const t = sim.telemetry();
    const load = pop && !t.airborne && t.lateral > t.wakeHalfWidth && t.lateral < t.wakeHalfWidth + 1.5;
    const steer = !hold && (t.airborne || landed) ? 0 : -1;
    sim.step({ steer, lean, load });
    const nl = sim.skier.events.filter((e) => e === 'land').length;
    if (nl > landed) { landed = nl; info += `land#${nl} imp ${sim.skier.lastLandingImpact.toFixed(1)} vz ${sim.skier.vel[2].toFixed(1)} air ${sim.skier.lastAirTime.toFixed(2)}; `; }
  }
  const key = `${k} pop=${pop} lean=${lean} holdStick=${hold}`;
  console.log(key.padEnd(40), sim.skier.fallReason.padEnd(24), info);
}
