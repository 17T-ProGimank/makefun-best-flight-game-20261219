// EMBERWING flight model: a forgiving but honest arcade simulation.
// Throttle drives thrust against drag, pitch trades speed for altitude,
// banked turns come from lift tilted sideways, and below stall speed the
// wing buffets and the nose drops whether the pilot likes it or not.
// Pure functions over a plain state object, so tools/selftest.mjs can fly
// the same model headlessly that the browser flies.

import { ENVELOPE, WORLD, clamp, wrapAngle } from './config.js';
import { heightAt, runwayAt } from './terrain-data.js';

/** A fresh aircraft state, parked or already flying. */
export function createAircraft(spawn = {}) {
  return {
    x: spawn.x ?? -900, y: spawn.y ?? 26, z: spawn.z ?? 1900,
    heading: spawn.heading ?? 0,          // radians, 0 = north
    pitch: spawn.pitch ?? 0,              // radians, + = nose up
    bank: spawn.bank ?? 0,                // radians, + = right wing down
    speed: spawn.speed ?? 0,              // m/s along the flight path
    vy: spawn.vy ?? 0,                    // vertical speed m/s
    throttle: spawn.throttle ?? 0,        // 0..1
    flaps: spawn.flaps ?? 0,              // 0 or 1
    gearDown: spawn.gearDown ?? true,
    fuel: spawn.fuel ?? ENVELOPE.fuelCapacity,
    hull: spawn.hull ?? ENVELOPE.hullMax,
    water: spawn.water ?? 0,              // fire-bucket load 0..1 (staging may pre-fill)
    onGround: spawn.onGround ?? true,
    stalled: false,
    buffet: 0,                            // 0..1 shake amount for the camera
    rpm: spawn.rpm ?? 0,                  // prop speed 0..1 for audio/render
    distanceFlown: 0,
    airTime: 0,
    touchdown: null,                      // last landing report
    crashed: false,
    splashed: false,
  };
}

/** Stall speed for the current flap setting, raised in steep banks. */
export function stallSpeedFor(plane) {
  const base = plane.flaps ? ENVELOPE.flapStallSpeed : ENVELOPE.stallSpeed;
  const loadFactor = 1 / Math.max(0.35, Math.cos(plane.bank));
  return base * Math.sqrt(loadFactor);
}

/** Lift coefficient flavour: how much wing the speed and flaps give. */
export function liftFactor(plane) {
  const stall = stallSpeedFor(plane);
  return clamp((plane.speed / stall) ** 2, 0, 1.6);
}

/**
 * Advance the aircraft one step.
 * input: { pitch: -1..1, roll: -1..1, throttleDelta, rudder: -1..1 }
 * env:   { windX, windZ, gust } — metres per second of moving air.
 * Returns an events object the game layer turns into sound and score.
 */
export function stepFlight(plane, input, dt, env = { windX: 0, windZ: 0, gust: 0 }) {
  const events = { stalled: false, overspeed: false, groundStrike: 0, landed: null, fuelEmpty: false };
  if (plane.crashed || plane.splashed) return events;
  dt = clamp(dt, 0, 0.05);

  // --- Controls -----------------------------------------------------------
  plane.throttle = clamp(plane.throttle + (input.throttleDelta ?? 0) * dt, 0, 1);
  if (plane.fuel <= 0) { plane.throttle = 0; events.fuelEmpty = true; }
  const targetBank = clamp((input.roll ?? 0), -1, 1) * ENVELOPE.maxBank;
  const bankRate = plane.onGround ? 0.6 : 2.4;
  plane.bank += clamp(targetBank - plane.bank, -bankRate * dt, bankRate * dt);
  if (plane.onGround) plane.bank = clamp(plane.bank, -0.12, 0.12);
  const pitchAuthority = plane.onGround ? 0.35 : clamp(plane.speed / 30, 0.25, 1);
  plane.pitch = clamp(
    plane.pitch + (input.pitch ?? 0) * 0.85 * pitchAuthority * dt
      - plane.pitch * 0.12 * dt,                       // gentle stability
    -ENVELOPE.maxPitch, ENVELOPE.maxPitch,
  );

  // --- Thrust, drag, gravity along the flight path ------------------------
  const thrust = plane.throttle * 15.5;
  const flapDrag = plane.flaps ? 0.0016 : 0;
  const gearDrag = plane.gearDown ? 0.0007 : 0;
  const drag = (0.0021 + flapDrag + gearDrag) * plane.speed * plane.speed
    + Math.abs(plane.bank) * plane.speed * 0.012;      // induced drag in turns
  const gravityAlongPath = -WORLD.gravity * Math.sin(plane.pitch) * (plane.onGround ? 0 : 1);
  plane.speed = clamp(plane.speed + (thrust - drag + gravityAlongPath) * dt, 0, 130);
  if (plane.onGround && plane.throttle < 0.05) {
    plane.speed = Math.max(0, plane.speed - 6 * dt);   // brakes / rolling drag
  }

  // --- Stall: buffet, nose drop, sink --------------------------------------
  const stall = stallSpeedFor(plane);
  plane.stalled = !plane.onGround && plane.speed < stall;
  events.stalled = plane.stalled;
  plane.buffet = plane.stalled
    ? clamp(1 - plane.speed / stall, 0, 1)
    : clamp((plane.speed - ENVELOPE.maxSpeed) / 30, 0, 0.7);
  events.overspeed = plane.speed > ENVELOPE.maxSpeed;
  if (plane.stalled) {
    plane.pitch = clamp(plane.pitch - 0.55 * dt, -ENVELOPE.maxPitch, ENVELOPE.maxPitch);
    if (events.overspeed) plane.hull = Math.max(0, plane.hull - 1.2 * dt);
  }
  if (events.overspeed) plane.hull = Math.max(0, plane.hull - 1.6 * dt);

  // --- Turn: banked lift curves the flight path ----------------------------
  if (!plane.onGround && plane.speed > 4) {
    const turnRate = WORLD.gravity * Math.tan(clamp(plane.bank, -1.2, 1.2))
      / Math.max(18, plane.speed);
    plane.heading = wrapAngle(plane.heading + turnRate * dt);
    // Rudder gives a little flat yaw for lining up drops and landings.
    plane.heading = wrapAngle(plane.heading + (input.rudder ?? 0) * 0.16 * dt);
  } else if (plane.onGround && plane.speed > 2) {
    // Nose-wheel steering while rolling.
    plane.heading = wrapAngle(plane.heading + (input.roll ?? 0) * 0.35 * dt
      * clamp(plane.speed / 20, 0, 1));
  }

  // --- Vertical motion ------------------------------------------------------
  const lift = liftFactor(plane);
  const climbFromPitch = plane.speed * Math.sin(plane.pitch);
  const sinkWhenSlow = plane.stalled ? -(stall - plane.speed) * 0.55 - 2.5 : 0;
  const flapLift = plane.flaps ? 1.6 : 0;
  if (plane.onGround) {
    plane.vy = 0;
    // Rotate: enough speed and a pull lifts the wheels off.
    if (plane.speed > stall * 1.08 && plane.pitch > 0.05) {
      plane.onGround = false;
      plane.vy = 2.2;
      events.liftedOff = true;
    }
  } else {
    const targetVy = climbFromPitch * clamp(lift, 0, 1) + sinkWhenSlow + flapLift * clamp(lift, 0, 1)
      + (env.gust ?? 0);
    plane.vy += (targetVy - plane.vy) * clamp(2.6 * dt, 0, 1);
  }
  if (plane.y > WORLD.ceiling) plane.vy -= (plane.y - WORLD.ceiling) * 0.02;

  // --- Integrate position, wind included ------------------------------------
  const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
  const horizontal = plane.speed * Math.cos(plane.pitch);
  plane.x += (fx * horizontal + (env.windX ?? 0)) * dt;
  plane.z += (fz * horizontal + (env.windZ ?? 0)) * dt;
  plane.y += plane.vy * dt;
  plane.distanceFlown += plane.speed * dt;
  if (!plane.onGround) plane.airTime += dt;

  // --- Fuel and engine -------------------------------------------------------
  plane.fuel = clamp(plane.fuel - (0.012 + plane.throttle * plane.throttle * 0.11) * dt * 2.4, 0, 100);
  plane.rpm += ((plane.fuel > 0 ? 0.25 + plane.throttle * 0.75 : 0) - plane.rpm) * clamp(3 * dt, 0, 1);

  // --- Ground contact ---------------------------------------------------------
  const ground = heightAt(plane.x, plane.z);
  const floorY = Math.max(ground, 0) + 2.2;             // gear height
  if (plane.y <= floorY) {
    const overWater = ground < 0.5;
    if (!plane.onGround) {
      const report = gradeTouchdown(plane, ground);
      events.landed = report;
      plane.touchdown = report;
      if (overWater && plane.speed > 16) {
        // Fast water arrival is a splash, slow with pontoons is a landing.
        if (plane.vy < -4.5 || Math.abs(plane.bank) > 0.4) {
          plane.splashed = true;
          plane.hull = Math.max(0, plane.hull - 55);
        }
      }
      if (report.damage > 0) plane.hull = Math.max(0, plane.hull - report.damage);
      if (report.crash) plane.crashed = true;
      events.groundStrike = report.damage;
    }
    plane.y = floorY;
    if (plane.vy < 0) plane.vy = 0;
    plane.onGround = true;
    if (plane.speed < stall) plane.pitch = clamp(plane.pitch, -0.02, 0.06);
  } else if (plane.y > floorY + 1.2 && plane.onGround && plane.speed > stall) {
    plane.onGround = false;
  }

  if (plane.hull <= 0 && !plane.onGround) plane.crashed = true;
  return events;
}

/**
 * Grade a touchdown from sink rate, bank, speed and surface.
 * Returns { grade, label, damage, crash, sinkRate, onRunway }.
 */
export function gradeTouchdown(plane, groundHeight) {
  const runway = runwayAt(plane.x, plane.z);
  const overWater = groundHeight < 0.5;
  const sink = -plane.vy;
  const bankDeg = Math.abs(plane.bank) * 57.3;
  let damage = 0;
  if (sink > 3.2) damage += (sink - 3.2) * 7;
  if (bankDeg > 14) damage += (bankDeg - 14) * 1.1;
  if (!runway && !overWater && plane.speed > 34) damage += (plane.speed - 34) * 0.8;
  if (!plane.gearDown && !overWater) damage += 22;      // belly landing
  const crash = sink > 8.5 || bankDeg > 42 || damage > 70;
  let grade, label;
  if (crash) { grade = 'X'; label = 'Wrecked on arrival'; }
  else if (sink <= 1.1 && bankDeg <= 6 && runway) { grade = 'S'; label = 'Silk landing — the mail never rattled'; }
  else if (sink <= 2.0 && bankDeg <= 10) { grade = 'A'; label = 'Firm and tidy touchdown'; }
  else if (sink <= 3.2) { grade = 'B'; label = 'A thump, but she is down'; }
  else { grade = 'C'; label = 'Heavy arrival — check the gear legs'; }
  if (overWater && !crash) label = 'Pontoons kiss the lagoon';
  return {
    grade, label, crash,
    damage: Math.round(damage),
    sinkRate: Math.round(sink * 10) / 10,
    bankDeg: Math.round(bankDeg),
    speedKnots: Math.round(plane.speed * 1.94384),
    onRunway: Boolean(runway),
    runwayName: runway ? runway.name : (overWater ? 'Open water' : 'Rough ground'),
  };
}

/** Altitude above the ground directly below, for the radar altimeter. */
export function heightAboveGround(plane) {
  return plane.y - Math.max(heightAt(plane.x, plane.z), 0);
}

/** Bearing from the plane to a world point, radians relative to nose. */
export function relativeBearing(plane, tx, tz) {
  const world = Math.atan2(tx - plane.x, -(tz - plane.z));
  return wrapAngle(world - plane.heading);
}

/** Horizontal distance from the plane to a world point, metres. */
export function distanceTo(plane, tx, tz) {
  return Math.hypot(tx - plane.x, tz - plane.z);
}
