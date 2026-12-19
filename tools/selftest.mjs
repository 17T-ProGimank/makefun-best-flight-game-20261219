// EMBERWING headless self-test: flies the same flight model the browser
// flies, checks stall, fuel burn, ring scoring maths, landing grades,
// terrain sanity and determinism. Run: node tools/selftest.mjs

import { createAircraft, gradeTouchdown, stallSpeedFor, stepFlight } from '../game/src/flight-model.js';
import { HOME_RUNWAY, heightAt, runwayAt } from '../game/src/terrain-data.js';
import { OBJECTIVE_POINTS, SORTIES, gradeSortie } from '../game/src/missions.js';

let passed = 0;
let failed = 0;
const results = [];

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    results.push(`PASS ${name} — ${detail}`);
  } else {
    failed += 1;
    results.push(`FAIL ${name} — ${detail}`);
  }
}

const DT = 1 / 60;
const calm = { windX: 0, windZ: 0, gust: 0 };

function fly(plane, input, seconds, env = calm) {
  let events = {};
  for (let t = 0; t < seconds; t += DT) events = stepFlight(plane, input, DT, env);
  return events;
}

// 1. Takeoff: full throttle from the home strip lifts off.
{
  const plane = createAircraft({ x: -900, y: 28.2, z: 1850, heading: 0, onGround: true, gearDown: true });
  plane.throttle = 1;
  fly(plane, { pitch: 0.55, roll: 0 }, 22);
  check('takeoff', !plane.onGround && plane.y > 60 && plane.speed > 30,
    `airborne at ${plane.y.toFixed(0)} m, ${plane.speed.toFixed(1)} m/s after 22 s`);
}

// 2. Stall: throttle idle and hold the nose up; wing stalls and nose drops.
{
  const plane = createAircraft({ x: 0, y: 800, z: 0, heading: 0, speed: 46, throttle: 0, onGround: false, gearDown: false });
  let sawStall = false;
  let minSpeed = 99;
  for (let t = 0; t < 16; t += DT) {
    const events = stepFlight(plane, { pitch: 1, roll: 0 }, DT, calm);
    if (events.stalled) sawStall = true;
    minSpeed = Math.min(minSpeed, plane.speed);
  }
  check('stall', sawStall && minSpeed < stallSpeedFor(plane),
    `stalled with min speed ${minSpeed.toFixed(1)} m/s vs stall ${stallSpeedFor(plane).toFixed(1)} m/s`);
}

// 3. Stall recovery: nose down + throttle regains flying speed.
{
  const plane = createAircraft({ x: 0, y: 900, z: 0, heading: 0, speed: 19, pitch: 0.2, throttle: 0, onGround: false, gearDown: false });
  plane.throttle = 1;
  fly(plane, { pitch: -0.7, roll: 0 }, 7);
  check('stall recovery', !plane.stalled && plane.speed > 34,
    `recovered to ${plane.speed.toFixed(1)} m/s, stalled=${plane.stalled}`);
}

// 4. Flaps lower the stall speed.
{
  const clean = createAircraft({ flaps: 0 });
  const flapped = createAircraft({ flaps: 1 });
  check('flap stall speed', stallSpeedFor(flapped) < stallSpeedFor(clean),
    `clean ${stallSpeedFor(clean).toFixed(1)} m/s, flaps ${stallSpeedFor(flapped).toFixed(1)} m/s`);
}

// 5. Banked turn: holding right bank turns the heading east of north.
{
  const plane = createAircraft({ x: 0, y: 600, z: 0, heading: 0, speed: 54, throttle: 0.7, onGround: false, gearDown: false });
  fly(plane, { pitch: 0.32, roll: 0.75 }, 9);
  check('banked turn', plane.heading > 0.7 && plane.heading < 2.4,
    `heading after 9 s banked turn: ${(plane.heading * 57.3).toFixed(0)} degrees`);
}

// 6. Fuel burn: full throttle burns measurably faster than cruise.
{
  const fast = createAircraft({ x: 0, y: 700, z: 0, speed: 60, throttle: 1, onGround: false, gearDown: false });
  const cruise = createAircraft({ x: 0, y: 700, z: 0, speed: 52, throttle: 0.55, onGround: false, gearDown: false });
  fly(fast, { pitch: 0.05, roll: 0 }, 60);
  fly(cruise, { pitch: 0.05, roll: 0 }, 60);
  const fastBurn = 100 - fast.fuel;
  const cruiseBurn = 100 - cruise.fuel;
  check('fuel burn', fastBurn > cruiseBurn * 1.8,
    `60 s burn: full throttle ${fastBurn.toFixed(2)}%, cruise ${cruiseBurn.toFixed(2)}%`);
}

// 7. Ring scoring maths: combo multiplies ring points.
{
  const comboScore = [1, 2, 3].reduce((sum, combo) => sum + OBJECTIVE_POINTS.ring * combo, 0);
  check('ring combo scoring', comboScore === 6000,
    `three chained rings at combo x1/x2/x3 score ${comboScore}`);
}

// 8. Landing grades: silk vs heavy vs crash.
{
  const silk = createAircraft({ x: HOME_RUNWAY.cx, y: 28, z: HOME_RUNWAY.cz, speed: 27, vy: -0.8, bank: 0.03, gearDown: true });
  const heavy = createAircraft({ x: HOME_RUNWAY.cx, y: 28, z: HOME_RUNWAY.cz, speed: 34, vy: -3.8, bank: 0.18, gearDown: true });
  const crash = createAircraft({ x: HOME_RUNWAY.cx, y: 28, z: HOME_RUNWAY.cz, speed: 44, vy: -9.5, bank: 0.5, gearDown: true });
  const silkGrade = gradeTouchdown(silk, HOME_RUNWAY.elevation);
  const heavyGrade = gradeTouchdown(heavy, HOME_RUNWAY.elevation);
  const crashGrade = gradeTouchdown(crash, HOME_RUNWAY.elevation);
  check('landing grades',
    silkGrade.grade === 'S' && heavyGrade.grade === 'C' && crashGrade.crash,
    `silk=${silkGrade.grade} heavy=${heavyGrade.grade} (damage ${heavyGrade.damage}) crash=${crashGrade.grade}`);
}

// 9. Terrain: volcano is high, sea is low, runway is flat at its elevation.
{
  const summit = heightAt(1500, -1500);
  const sea = heightAt(0, 0);
  const strip = heightAt(HOME_RUNWAY.cx, HOME_RUNWAY.cz);
  check('terrain heights', summit > 650 && sea < 0 && Math.abs(strip - HOME_RUNWAY.elevation) < 2,
    `volcano summit ${summit.toFixed(0)} m, open sea ${sea.toFixed(0)} m, strip ${strip.toFixed(1)} m`);
  check('runway detection', runwayAt(HOME_RUNWAY.cx, HOME_RUNWAY.cz) === HOME_RUNWAY,
    'home strip centre reports Emberholm Strip 36');
}

// 10. Sortie table: six sorties, every one ends with a landing objective.
{
  const ok = SORTIES.length === 6
    && SORTIES.every((s) => s.objectives[s.objectives.length - 1].kind === 'land');
  check('sortie table', ok, `${SORTIES.length} sorties, all ending in a landing`);
}

// 11. Grade bands: a clean full sortie grades S/A, a wreck grades low.
{
  const clean = gradeSortie({ objectivesDone: 9, objectivesTotal: 9, hull: 97, fuel: 61, seconds: 214, parTime: 240, landedGrade: 'S' });
  const wreck = gradeSortie({ objectivesDone: 3, objectivesTotal: 9, hull: 20, fuel: 10, seconds: 500, parTime: 240, landedGrade: 'X' });
  check('sortie grading', (clean.grade === 'S' || clean.grade === 'A') && wreck.points <= 30,
    `clean=${clean.grade} (${clean.points} pts), wreck=${wreck.grade} (${wreck.points} pts)`);
}

// 12. Determinism: identical inputs produce identical state, bit for bit.
{
  const run = () => {
    const plane = createAircraft({ x: -900, y: 400, z: 2000, heading: 0.3, speed: 52, throttle: 0.65, onGround: false, gearDown: false });
    for (let t = 0; t < 30; t += DT) {
      stepFlight(plane, { pitch: Math.sin(t * 0.7) * 0.5, roll: Math.cos(t * 0.5) * 0.6 }, DT,
        { windX: 2, windZ: -1, gust: Math.sin(t * 2.3) * 0.4 });
    }
    return [plane.x, plane.y, plane.z, plane.speed, plane.fuel].map((v) => v.toFixed(9)).join(',');
  };
  const a = run();
  const b = run();
  check('determinism', a === b, `two 30 s flights end identical: ${a === b}`);
}

// 13. Overspeed hurts the hull.
{
  const plane = createAircraft({ x: 0, y: 1200, z: 0, heading: 0, speed: 118, pitch: -0.4, throttle: 1, onGround: false, gearDown: false });
  fly(plane, { pitch: -0.5, roll: 0 }, 6);
  check('overspeed damage', plane.hull < 100,
    `hull ${plane.hull.toFixed(1)}% after 6 s beyond the red line`);
}

// 14. Water arrival: slow on pontoons floats, fast and steep splashes.
{
  const gentle = createAircraft({ x: 0, y: 3, z: 0, heading: 0, speed: 21, vy: -0.9, bank: 0.02, throttle: 0.2, onGround: false, gearDown: false });
  fly(gentle, { pitch: 0.1, roll: 0 }, 2);
  const steep = createAircraft({ x: 0, y: 40, z: 0, heading: 0, speed: 52, vy: -11, bank: 0.5, throttle: 0.4, onGround: false, gearDown: false });
  fly(steep, { pitch: -0.2, roll: 0 }, 4);
  check('water arrival', !gentle.splashed && gentle.onGround && (steep.splashed || steep.crashed),
    `gentle floats=${gentle.onGround && !gentle.splashed}, steep splashed=${steep.splashed} crashed=${steep.crashed}`);
}

console.log(results.join('\n'));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
