// Logic tests for EMBERWING: Aurora Mail. Run: node tools/selftest.mjs
// Drives the same pure modules the browser uses (world/missions/sim).
import { buildWorld, terrainHeight, landingSurface } from '../game/src/world.js';
import { SORTIES, FREE_FLIGHT, buildObjectives, medalFor } from '../game/src/missions.js';
import { createSim, step, dropCargo, predictDrop, gradeLanding, currentObjective, finalReport } from '../game/src/sim.js';
import { mulberry32, wrapAngle, compass, fmtTime } from '../game/src/random.js';

let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`ok   ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
}
const world = buildWorld(7);

// World shape: the quantified counts the title screen promises.
check('18 islands', world.islands.length === 18, `got ${world.islands.length}`);
check('72 rings', world.rings.length === 72);
check('6 ring routes x 12', [0, 1, 2, 3, 4, 5].every((r) => world.rings.filter((x) => x.route === r).length === 12));
check('3 airfields + 1 carrier', world.airfields.length === 3 && !!world.carrier);
check('one volcano', world.islands.filter((i) => i.volcano).length === 1);
check('6 sorties + free flight', SORTIES.length === 6 && FREE_FLIGHT.kind === 'free');

// Determinism: same seed, same world; different seed, different world.
const again = buildWorld(7);
check('seed determinism', JSON.stringify(again.islands.map((i) => [i.x, i.z])) ===
  JSON.stringify(world.islands.map((i) => [i.x, i.z])));
check('seed changes world', buildWorld(8).islands[3].x !== world.islands[3].x);
const rngA = mulberry32(42), rngB = mulberry32(42);
check('rng determinism', rngA() === rngB() && rngA() === rngB());

// Terrain + surfaces.
const v = world.islands[0];
check('volcano terrain high', terrainHeight(world, v.x + v.r * 0.4, v.z) > 200);
check('open sea terrain zero', terrainHeight(world, 8500, 8500) === 0);
const f = world.airfields[0];
check('runway surface found', landingSurface(world, f.x, f.z)?.name === f.name);
check('carrier surface found', landingSurface(world, world.carrier.x, world.carrier.z)?.isCarrier === true);
check('sea is not a runway', landingSurface(world, 8000, -8000) === null);

// Objectives per sortie kind.
for (const s of SORTIES) {
  const objs = buildObjectives(s, world);
  check(`sortie ${s.id} ${s.name} has objectives ending in land/rescue`, objs.length >= 4,
    `got ${objs.length}`);
}
check('ring sortie has 12 rings + landing',
  buildObjectives(SORTIES[0], world).filter((o) => o.type === 'ring').length === 12);
check('cargo sortie has 4 drops', buildObjectives(SORTIES[1], world).filter((o) => o.type === 'drop').length === 4);
check('carrier sortie ends on carrier',
  buildObjectives(SORTIES[5], world).at(-1).carrier === true);

// Flight model basics.
const sim = createSim(world, SORTIES[0], 7);
sim.state = 'flying';
const x0 = sim.plane.x, z0 = sim.plane.z;
for (let i = 0; i < 120; i++) step(sim, { pitch: 0, roll: 0, throttle: 0, action: false }, 1 / 60);
check('plane moves forward', Math.hypot(sim.plane.x - x0, sim.plane.z - z0) > 80);
check('fuel burns', sim.plane.fuel < 100);
const h0 = sim.plane.heading;
for (let i = 0; i < 60; i++) step(sim, { pitch: 0, roll: 1, throttle: 0, action: false }, 1 / 60);
check('bank turns the plane', Math.abs(wrapAngle(sim.plane.heading - h0)) > 0.25);
const y0 = sim.plane.y;
for (let i = 0; i < 90; i++) step(sim, { pitch: 1, roll: 0, throttle: 1, action: false }, 1 / 60);
check('pitch up climbs', sim.plane.y > y0 + 30, `y ${y0} -> ${sim.plane.y}`);

// Stall.
const stall = createSim(world, SORTIES[0], 7);
stall.state = 'flying';
stall.plane.speed = 30; stall.plane.throttle = 0;
step(stall, { pitch: 0.4, roll: 0, throttle: -1, action: false }, 1 / 60);
check('stall flagged below stall speed', stall.plane.stalled === true);

// Ring objective: fly through the centre of ring 1.
const ringSim = createSim(world, SORTIES[0], 7);
ringSim.state = 'flying';
const ring = currentObjective(ringSim).ring;
Object.assign(ringSim.plane, {
  x: ring.x - Math.sin(ring.heading) * 90, z: ring.z - Math.cos(ring.heading) * 90,
  y: ring.y, heading: ring.heading, pitch: 0, roll: 0, speed: 80,
});
for (let i = 0; i < 180 && ringSim.objIndex === 0; i++) {
  step(ringSim, { pitch: 0, roll: 0, throttle: 0.4, action: false }, 1 / 60);
}
check('ring gate scores + combo', ringSim.ringsHit === 1 && ringSim.combo === 1 && ringSim.score > 250,
  `hit=${ringSim.ringsHit} score=${ringSim.score}`);

// Cargo drop prediction + scoring.
const cargo = createSim(world, SORTIES[1], 7);
cargo.state = 'flying';
const dropObj = currentObjective(cargo);
const pred = predictDrop(cargo);
check('drop prediction ahead of plane',
  Math.hypot(pred.x - cargo.plane.x, pred.z - cargo.plane.z) > 40 && pred.t > 0);
// Position so the predicted splash lands on the target, then drop.
cargo.plane.heading = 0; cargo.plane.speed = 70; cargo.plane.y = dropObj.y + 300;
cargo.plane.x = dropObj.x; cargo.plane.z = dropObj.z - 70 * predictDrop(cargo).t;
const pred2 = predictDrop(cargo);
cargo.plane.x += dropObj.x - pred2.x; cargo.plane.z += dropObj.z - pred2.z;
check('drop releases', dropCargo(cargo) === true && cargo.drops.length === 1);
for (let i = 0; i < 60 * 12 && cargo.objIndex === 0; i++) {
  cargo.plane.y = dropObj.y + 300; // hold altitude while the crate falls
  step(cargo, { pitch: 0, roll: 0, throttle: 0.3, action: false }, 1 / 60);
}
check('cargo drop on target advances', cargo.objIndex === 1 && cargo.score > 300,
  `obj=${cargo.objIndex} score=${cargo.score}`);

// Fire sortie water cycle.
const fire = createSim(world, SORTIES[2], 7);
fire.state = 'flying';
check('fire sortie starts with full tank', fire.water === 1);
fire.objIndex = 0;
dropCargo(fire);
check('water drop empties tank', fire.water === 0);
Object.assign(fire.plane, { x: 6000, z: -6000, y: 20, speed: 70, heading: 0 });
step(fire, { pitch: 0, roll: 0, throttle: 0.4, action: false }, 1 / 60);
check('sea scoop refills tank', fire.water === 1);

// Rescue winch hold.
const rescue = createSim(world, SORTIES[3], 7);
rescue.state = 'flying';
rescue.objIndex = rescue.objectives.findIndex((o) => o.type === 'rescue');
const rObj = currentObjective(rescue);
Object.assign(rescue.plane, { x: rObj.x, z: rObj.z, y: 110, speed: 42, heading: 0, throttle: 0.4 });
for (let i = 0; i < 60 * 6 && rescue.rescueProgress < 1; i++) {
  rescue.plane.x = rObj.x; rescue.plane.z = rObj.z; rescue.plane.y = 110; rescue.plane.speed = 42;
  step(rescue, { pitch: 0, roll: 0, throttle: 0, action: true }, 1 / 60);
}
check('rescue winch completes', rescue.rescueProgress >= 1 && rescue.score >= 900);

// Landing grade + carrier trap.
check('greased landing is S', gradeLanding(-1, 46, 6) === 'S');
check('firm landing is B/C', ['B', 'C'].includes(gradeLanding(-4.2, 72, 20)));
const trap = createSim(world, SORTIES[5], 7);
trap.state = 'flying';
trap.objIndex = trap.objectives.length - 1;
const c = world.carrier;
Object.assign(trap.plane, {
  x: c.x - Math.sin(c.heading) * 120, z: c.z - Math.cos(c.heading) * 120,
  y: c.y + 14, heading: c.heading, pitch: -0.06, roll: 0, speed: 52, throttle: 0.3,
});
for (let i = 0; i < 60 * 8 && trap.state === 'flying'; i++) {
  step(trap, { pitch: -0.12, roll: 0, throttle: -0.2, action: false }, 1 / 60);
}
check('carrier trap completes sortie', trap.state === 'done' && !!trap.landingGrade,
  `state=${trap.state} grade=${trap.landingGrade}`);

// Medals + report + helpers.
check('medal S for big fast score', medalFor(5000, 150, 120, 'S') === 'S');
check('medal C for small score', medalFor(600, 150, 300, 'C') === 'C');
check('final report shape', (() => { const r = finalReport(trap); return r.score > 0 && 'medal' in r && 'hull' in r; })());
check('compass north', compass(0).point === 'N' && compass(Math.PI / 2).point === 'E');
check('fmtTime', fmtTime(125) === '2:05' && fmtTime(0) === '0:00');
check('wrapAngle', Math.abs(wrapAngle(Math.PI * 3) + Math.PI) < 1e-9 || Math.abs(wrapAngle(Math.PI * 3) - Math.PI) < 1e-9);

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
