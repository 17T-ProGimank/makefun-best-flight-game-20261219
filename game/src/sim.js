// Flight model + sortie state machine. Pure logic, no DOM: the browser
// loop and tools/selftest.mjs drive the exact same step() function.
import { clamp, wrapAngle, mulberry32 } from './random.js';
import { PLANE, WORLD } from './config.js';
import { terrainHeight, landingSurface } from './world.js';
import { buildObjectives, medalFor } from './missions.js';

export function createSim(world, sortie, seed = 7) {
  const rng = mulberry32((seed * 7919 + sortie.id * 104729) >>> 0);
  const s = sortie.start;
  return {
    world, sortie, rng, time: 0, state: 'briefing', // briefing|flying|paused|done|crashed
    plane: {
      x: s.x, z: s.z, y: s.y, heading: s.heading, pitch: 0, roll: 0,
      speed: PLANE.cruise, throttle: 0.62, vy: 0, fuel: PLANE.fuelMax,
      damage: 0, stalled: false, grounded: false,
    },
    objectives: buildObjectives(sortie, world),
    objIndex: 0, score: 0, combo: 0, bestCombo: 0, ringsHit: 0, ringsMissed: 0,
    drops: [], splash: null, rescueProgress: 0, water: sortie.kind === 'fire' ? 1 : 0,
    wind: { base: sortie.wind, gust: 0, dir: rng() * Math.PI * 2 },
    events: [], trail: [], log: [], landingGrade: null, message: '', messageT: 0,
    history: [], // {t, alt, speed} for the debrief recorder graph
  };
}

export function currentObjective(sim) {
  return sim.objectives[sim.objIndex] || null;
}

export function objectivePoint(obj) {
  if (!obj) return null;
  if (obj.type === 'ring') return { x: obj.ring.x, y: obj.ring.y, z: obj.ring.z, r: obj.ring.r };
  return { x: obj.x, y: obj.y, z: obj.z, r: obj.r };
}

function say(sim, text) { sim.message = text; sim.messageT = 3.2; }
function event(sim, kind, data = {}) { sim.events.push({ kind, ...data }); }

export function gradeLanding(sinkRate, speed, centreOffset) {
  const sink = Math.abs(sinkRate);
  if (sink < 1.6 && speed < 52 && centreOffset < 14) return 'S';
  if (sink < 2.8 && speed < 62 && centreOffset < 24) return 'A';
  if (sink < 4.5 && speed < 78) return 'B';
  return 'C';
}

// Predicted splash point if cargo is dropped right now (ballistic, with wind).
export function predictDrop(sim) {
  const p = sim.plane;
  const vx = Math.sin(p.heading) * p.speed + Math.sin(sim.wind.dir) * (sim.wind.base + sim.wind.gust) * 0.6;
  const vz = Math.cos(p.heading) * p.speed + Math.cos(sim.wind.dir) * (sim.wind.base + sim.wind.gust) * 0.6;
  // Two-pass: fall time depends on terrain height where it will land,
  // which depends on fall time. Converges well enough for an aiming marker.
  let t = Math.sqrt((2 * Math.max(0, p.y - terrainHeight(sim.world, p.x, p.z))) / 9.81);
  for (let i = 0; i < 2; i++) {
    const gx = p.x + vx * t, gz = p.z + vz * t;
    t = Math.sqrt((2 * Math.max(0, p.y - terrainHeight(sim.world, gx, gz))) / 9.81);
  }
  return { x: p.x + vx * t, z: p.z + vz * t, t };
}

export function dropCargo(sim) {
  const obj = currentObjective(sim);
  if (!obj || obj.type !== 'drop' || sim.state !== 'flying') return false;
  if (sim.sortie.kind === 'fire' && sim.water < 1) { say(sim, 'TANK EMPTY — scoop low over the sea'); return false; }
  const p = sim.plane;
  sim.drops.push({
    x: p.x, y: p.y - 4, z: p.z,
    vx: Math.sin(p.heading) * p.speed + Math.sin(sim.wind.dir) * (sim.wind.base + sim.wind.gust) * 0.6,
    vz: Math.cos(p.heading) * p.speed + Math.cos(sim.wind.dir) * (sim.wind.base + sim.wind.gust) * 0.6, vy: 0,
    fire: !!obj.fire,
  });
  if (sim.sortie.kind === 'fire') sim.water = 0;
  event(sim, 'drop');
  return true;
}

function advance(sim, points, label) {
  sim.score += points;
  sim.log.push({ t: sim.time, label, points });
  sim.objIndex++;
  if (sim.objIndex >= sim.objectives.length && sim.sortie.kind !== 'free') {
    sim.state = 'done';
    event(sim, 'complete');
  }
}

// input: {pitch:-1..1 (up+), roll:-1..1, throttle:-1..1, action:bool}
export function step(sim, input, dt) {
  if (sim.state !== 'flying') return sim;
  dt = clamp(dt, 0, 0.05);
  sim.time += dt;
  const p = sim.plane;
  const prev = { x: p.x, y: p.y, z: p.z };

  // Wind gusts: slow sine + seeded jitter, shown on the HUD.
  sim.wind.gust = Math.max(0, Math.sin(sim.time * 0.37) * sim.wind.base * 0.8
    + Math.sin(sim.time * 1.7) * sim.wind.base * 0.35);
  const windNow = sim.wind.base + sim.wind.gust;

  // Controls -> attitude.
  p.roll += ((input.roll || 0) * PLANE.maxRoll - p.roll) * Math.min(1, dt * 3.2);
  const pitchTarget = (input.pitch || 0) * PLANE.maxPitch;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.4);
  p.throttle = clamp(p.throttle + (input.throttle || 0) * dt * 0.55, 0, 1);

  // Speed: thrust vs drag vs gravity along the flight path.
  const thrust = p.throttle * 26;
  const drag = 0.0038 * p.speed * p.speed + Math.abs(p.roll) * 3.2;
  p.speed = clamp(p.speed + (thrust - drag - Math.sin(p.pitch) * 22) * dt, 12, PLANE.maxSpeed + 22);
  p.stalled = p.speed < PLANE.stallSpeed && !p.grounded;
  if (p.stalled) { p.pitch -= dt * 0.55; event(sim, 'stall'); }

  p.heading = wrapAngle(p.heading + Math.sin(p.roll) * PLANE.turnRate * dt
    * clamp(p.speed / PLANE.cruise, 0.4, 1.25));
  const liftSink = p.stalled ? -9 : 0;
  p.vy = Math.sin(p.pitch) * p.speed + liftSink;
  const horiz = Math.cos(p.pitch) * p.speed;
  p.x += (Math.sin(p.heading) * horiz + Math.sin(sim.wind.dir) * windNow * 0.35) * dt;
  p.z += (Math.cos(p.heading) * horiz + Math.cos(sim.wind.dir) * windNow * 0.35) * dt;
  p.y += p.vy * dt;

  // Soft world boundary: gentle turn-home pressure, never a wall.
  const dc = Math.hypot(p.x, p.z);
  if (dc > WORLD.radius) {
    const home = Math.atan2(-p.x, -p.z);
    p.heading = wrapAngle(p.heading + wrapAngle(home - p.heading) * dt * 0.5);
    say(sim, 'EDGE OF THE CHART — turning home');
  }
  p.y = clamp(p.y, 0, PLANE.ceiling);
  p.fuel = Math.max(0, p.fuel - PLANE.fuelBurn * p.throttle * dt);
  if (p.fuel <= 0) { p.throttle = 0; say(sim, 'FUEL EMPTY — glide her in'); }

  // Ember/contrail trail points for the renderer.
  sim.trail.push({ x: p.x, y: p.y, z: p.z, t: sim.time });
  if (sim.trail.length > 90) sim.trail.shift();
  if (sim.history.length === 0 || sim.time - sim.history[sim.history.length - 1].t > 0.5) {
    sim.history.push({ t: sim.time, alt: p.y, speed: p.speed });
  }
  if (sim.messageT > 0) sim.messageT -= dt;

  // Fire sortie: refill by skimming the sea.
  if (sim.sortie.kind === 'fire' && sim.water < 1 && p.y < 26 && terrainHeight(sim.world, p.x, p.z) < 2) {
    sim.water = 1; say(sim, 'TANK FULL — back to the fireline'); event(sim, 'scoop');
  }

  updateDrops(sim, dt);
  checkObjective(sim, prev, input, dt);
  checkGround(sim);
  return sim;
}

function updateDrops(sim, dt) {
  for (const d of sim.drops) {
    d.vy -= 9.81 * dt;
    d.x += d.vx * dt; d.z += d.vz * dt; d.y += d.vy * dt;
    const ground = terrainHeight(sim.world, d.x, d.z);
    if (d.y <= ground + 1 && !d.landed) {
      d.landed = true; d.y = ground + 1;
      sim.splash = { x: d.x, y: ground + 2, z: d.z, t: sim.time, fire: d.fire };
      event(sim, 'splash', { fire: d.fire });
      const obj = currentObjective(sim);
      if (obj && obj.type === 'drop') {
        const miss = Math.hypot(d.x - obj.x, d.z - obj.z);
        if (miss <= obj.r) {
          const pts = Math.round(300 + 500 * (1 - miss / obj.r));
          say(sim, miss < 40 ? `BULLSEYE DROP +${pts}` : `DROP ON TARGET +${pts}`);
          advance(sim, pts, obj.label);
        } else {
          say(sim, `MISSED BY ${Math.round(miss)} m — line up the splash marker`);
          sim.score = Math.max(0, sim.score - 40);
        }
      }
    }
  }
  sim.drops = sim.drops.filter((d) => !d.landed || sim.time - (d.landedAt || sim.time) < 4);
}

function checkObjective(sim, prev, input, dt) {
  const obj = currentObjective(sim);
  if (!obj) return;
  const p = sim.plane;
  if (obj.type === 'ring') {
    const r = obj.ring;
    // Crossed the ring plane this step? Project segment onto ring normal.
    const nx = Math.sin(r.heading), nz = Math.cos(r.heading);
    const dPrev = (prev.x - r.x) * nx + (prev.z - r.z) * nz;
    const dNow = (p.x - r.x) * nx + (p.z - r.z) * nz;
    const near = Math.hypot(p.x - r.x, p.z - r.z) < r.r * 2.6 && Math.abs(p.y - r.y) < r.r * 2.2;
    if ((dPrev <= 0 && dNow > 0) || (near && Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z) < r.r * 0.9)) {
      const off = Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z);
      if (off <= r.r) {
        sim.combo++; sim.bestCombo = Math.max(sim.bestCombo, sim.combo); sim.ringsHit++;
        const pts = 250 + sim.combo * 60 + (off < r.r * 0.35 ? 150 : 0);
        say(sim, off < r.r * 0.35 ? `CENTRE RING! COMBO ×${sim.combo} +${pts}` : `RING CLEAN · COMBO ×${sim.combo} +${pts}`);
        event(sim, 'ring', { combo: sim.combo });
        advance(sim, pts, obj.label);
      } else if (dPrev <= 0 && dNow > 0) {
        sim.combo = 0; sim.ringsMissed++;
        say(sim, 'RING MISSED — combo lost, next gate lit');
        event(sim, 'ringmiss');
        advance(sim, 0, `${obj.label} (missed)`);
      }
    }
  } else if (obj.type === 'rescue') {
    const d = Math.hypot(p.x - obj.x, p.z - obj.z);
    if (input.action && d < obj.r && p.y > 30 && p.y < 190 && p.speed < 58) {
      sim.rescueProgress = clamp(sim.rescueProgress + dt / 4, 0, 1);
      if (sim.rescueProgress >= 1) {
        say(sim, 'CREW ABOARD +900');
        event(sim, 'rescue');
        advance(sim, 900, obj.label);
      }
    } else if (input.action && d < obj.r) {
      say(sim, p.speed >= 58 ? 'TOO FAST TO WINCH — slow below 58' : 'HOLD ALTITUDE 30–190 m OVER THE FLARE');
    }
  }
}

function checkGround(sim) {
  const p = sim.plane;
  const ground = terrainHeight(sim.world, p.x, p.z);
  const surface = landingSurface(sim.world, p.x, p.z);
  const floorY = surface ? Math.max(ground, surface.y) : ground;
  if (p.y > floorY + 2) { p.grounded = false; return; }
  const obj = currentObjective(sim);
  const wantsLand = obj && obj.type === 'land';
  if (surface && p.vy > -7 && Math.abs(p.roll) < 0.45) {
    const grade = gradeLanding(p.vy, p.speed, Math.abs(surface.across));
    p.y = floorY + 2; p.grounded = true;
    p.speed = Math.max(0, p.speed - 26 * 0.016 * 8);
    if (wantsLand && (!obj.carrier || surface.isCarrier)) {
      sim.landingGrade = grade;
      const pts = { S: 1000, A: 750, B: 500, C: 300 }[grade];
      say(sim, surface.isCarrier ? `TRAPPED THE WIRE · GRADE ${grade}` : `TOUCHDOWN · GRADE ${grade}`);
      event(sim, 'land', { grade });
      advance(sim, pts, obj.label);
      if (sim.state !== 'done') sim.state = 'done';
    } else if (p.speed < 14 && sim.sortie.kind !== 'free') {
      say(sim, 'DOWN SAFE — but this is not the delivery field');
    }
  } else if (p.y <= floorY + 1) {
    if (p.vy < -7 || Math.abs(p.roll) >= 0.45 || !surface) {
      // Hard arrival: damage, and a crash if it was truly violent.
      p.damage = clamp(p.damage + Math.abs(p.vy) * 6, 0, 100);
      if (p.vy < -16 || p.damage >= 100) {
        sim.state = 'crashed'; event(sim, 'crash');
        say(sim, 'SHE\'S DOWN — press R to fly it again');
      } else {
        p.y = floorY + 3; p.vy = 0; p.speed *= 0.55;
        say(sim, `HARD KNOCK · HULL ${Math.round(100 - p.damage)}%`);
        event(sim, 'bump');
      }
    }
  }
}

export function finalReport(sim) {
  const medal = medalFor(sim.score, sim.sortie.par, sim.time, sim.landingGrade);
  return {
    score: sim.score, medal, time: sim.time, par: sim.sortie.par,
    ringsHit: sim.ringsHit, ringsMissed: sim.ringsMissed, bestCombo: sim.bestCombo,
    landingGrade: sim.landingGrade, fuelLeft: Math.round(sim.plane.fuel),
    hull: Math.round(100 - sim.plane.damage), log: sim.log,
  };
}
