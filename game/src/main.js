// EMBERWING — volcanic archipelago mail-and-rescue flying.
// Game orchestration: screens, sortie state, objectives (rings, cargo
// drops, fire water, storm rescue, night beacons, canyon landing),
// particles, scoring with combos, and the render pipeline that stacks
// sky, terrain, aircraft, cockpit and HUD.

import { HUD, PALETTES, clamp, rad } from './config.js';
import { makeRng } from './rng.js';
import { BEACONS, CANYON_STRIP, HOME_RUNWAY, heightAt, runwayAt, scatterBuildings, scatterTrees } from './terrain-data.js';
import { createAircraft, distanceTo, heightAboveGround, stepFlight } from './flight-model.js';
import { FREE_FLIGHT, OBJECTIVE_POINTS, SORTIES, gradeSortie, loadLogbook, recordLogbook, unlockedCount } from './missions.js';
import { InputControls } from './input-controls.js';
import { AudioSynth } from './audio-synth.js';
import { makeCamera, project } from './projection.js';
import { drawBirdFlock, drawClouds, drawHaze, drawRain, drawSeaGlitter, drawSkyAndSeaBase, makeCloudField } from './render-sky.js';
import {
  drawBeacons, drawBuildings, drawCrate, drawFire, drawRaft, drawRescueRaft,
  drawRing, drawRunways, drawTerrainMesh, drawTrees, drawVolcanoPlume,
} from './render-terrain.js';
import { drawAircraft, drawAircraftShadow, drawExhaustPuffs } from './render-plane.js';
import { drawCockpit } from './render-cockpit.js';
import { drawHud, drawMinimap, drawObjectiveCard, drawScoreCard } from './hud-panels.js';
import { drawDebrief, drawHelp, drawMissionSelect, drawPause, drawTitleScreen } from './screens.js';
import { applyShotStaging, parseShotRequest } from './shot-staging.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const game = {
  screen: 'title',            // title | missions | flight | debrief
  overlay: null,              // pause | help | null
  time: 0,
  sortie: SORTIES[0],
  sortieIndex: 0,
  plane: createAircraft(),
  view: 'chase',              // chase | cockpit
  objectiveIndex: 0,
  objectivesDone: 0,
  score: 0,
  combo: 1,
  comboUntil: 0,
  lastRingAt: -99,
  sortieTime: 0,
  message: '',
  messageColour: HUD.ink,
  messageUntil: 0,
  cratesHeld: 0,
  falling: [],                // crates and water blobs in the air
  particles: [],
  puffs: [],
  fires: [],
  rafts: [],
  trace: [],
  traceTimer: 0,
  endTimer: null,
  endReason: '',
  landedGrade: null,
  landingLine: '',
  scoreRows: { objectives: 0, combo: 0, accuracy: 0, landing: 0 },
  logbook: loadLogbook(window.localStorage),
  selected: 0,
  unlocked: 1,
  debrief: null,
  buttons: [],
  shotMode: false,
  demoAngle: 0,
  warnBeepAt: 0,
  scoopSprayAt: 0,
};
game.unlocked = unlockedCount(game.logbook);

const trees = scatterTrees();
const buildings = scatterBuildings();
const clouds = makeCloudField();
const audio = new AudioSynth();
const input = new InputControls(canvas, onKeyAction);

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function showMessage(text, colour = HUD.ink, seconds = 2.6) {
  game.message = text;
  game.messageColour = colour;
  game.messageUntil = game.time + seconds;
  announce(text);
}

/** Current objective object or null when the manifest is complete. */
function currentObjective() {
  return game.sortie.objectives[game.objectiveIndex] ?? null;
}

/** Start a sortie (or free flight when index is -1) from its spawn. */
function startSortie(index) {
  game.sortieIndex = index;
  game.sortie = index < 0 ? FREE_FLIGHT : SORTIES[index];
  game.plane = createAircraft({ ...game.sortie.spawn, fuel: game.sortie.fuel });
  game.objectiveIndex = 0;
  game.objectivesDone = 0;
  game.score = 0;
  game.combo = 1;
  game.comboUntil = 0;
  game.lastRingAt = -99;
  game.sortieTime = 0;
  game.falling = [];
  game.particles = [];
  game.puffs = [];
  game.trace = [];
  game.endTimer = null;
  game.landedGrade = null;
  game.landingLine = '';
  game.scoreRows = { objectives: 0, combo: 0, accuracy: 0, landing: 0 };
  game.view = 'chase';
  game.overlay = null;
  game.screen = 'flight';
  // World props for this sortie's objectives.
  game.fires = game.sortie.objectives
    .filter((o) => o.kind === 'fire')
    .map((o) => ({ x: o.x, z: o.z, out: false }));
  game.rafts = game.sortie.objectives
    .filter((o) => o.kind === 'drop' || o.kind === 'rescue')
    .map((o) => ({ x: o.x, z: o.z, crates: 0, kind: o.kind }));
  const dropCount = game.sortie.objectives.filter((o) => o.kind === 'drop').length;
  game.cratesHeld = dropCount ? dropCount + 2 : 0;
  const first = currentObjective();
  showMessage(
    game.sortie.id === 'free' ? 'FREE FLIGHT — W/S THROTTLE, ↑↓ STICK' : `${game.sortie.name.toUpperCase()} — ${first?.label ?? ''}`,
    HUD.warn, 3.6,
  );
  announce(`${game.sortie.name}. ${game.sortie.brief}`);
}

/** Wind vector for the sortie, with time-varying gusts. */
function currentWind() {
  const base = game.sortie.wind;
  const gustWave = Math.sin(game.time * 0.7) + Math.sin(game.time * 1.9 + 2) * 0.6;
  return {
    windX: base.x + gustWave * base.gust * 0.8,
    windZ: base.z + Math.cos(game.time * 0.53) * base.gust * 0.6,
    gust: Math.sin(game.time * 2.3) * base.gust * 0.55,
  };
}

function windLabel() {
  const wind = currentWind();
  const speed = Math.round(Math.hypot(wind.windX, wind.windZ) * 1.94384);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const from = dirs[Math.round(((Math.atan2(-wind.windX, wind.windZ) * 180 / Math.PI) + 360) / 45) % 8];
  return `${from} ${speed} kt`;
}

/** Complete the active objective, award points, advance the manifest. */
function completeObjective(objective, accuracyBonus = 0) {
  const base = OBJECTIVE_POINTS[objective.kind] ?? 500;
  let points = base;
  if (objective.kind === 'ring') {
    if (game.time - game.lastRingAt <= 14 && game.objectivesDone > 0) {
      game.combo = Math.min(5, game.combo + 1);
    } else {
      game.combo = 1;
    }
    game.lastRingAt = game.time;
    game.comboUntil = game.time + 14;
    points = base * game.combo;
    game.scoreRows.combo += points - base;
    audio.ringChime(game.combo);
    burstParticles(objective.x, objective.y, objective.z, '#ffd23f', 42, 26);
    showMessage(game.combo > 1 ? `RING! COMBO ×${game.combo}  +${points.toLocaleString('en-US')}` : `RING!  +${points.toLocaleString('en-US')}`, HUD.warn);
  } else {
    const labels = {
      drop: 'CRATE DELIVERED', fire: 'FIRE OUT', rescue: 'SURVIVOR ABOARD',
      beacon: 'BEACON LOGGED', land: 'DOWN AND SAFE',
    };
    showMessage(`${labels[objective.kind] ?? 'OBJECTIVE'}  +${(points + accuracyBonus).toLocaleString('en-US')}`, HUD.good);
    if (objective.kind === 'rescue') audio.successSting();
    else audio.ringChime(1);
    if (objective.x !== undefined) {
      burstParticles(objective.x, (objective.y ?? 30), objective.z, '#5fe08a', 34, 22);
    }
  }
  game.scoreRows.objectives += base;
  game.scoreRows.accuracy += accuracyBonus;
  game.score += points + accuracyBonus;
  game.objectivesDone += 1;
  game.objectiveIndex += 1;
  const next = currentObjective();
  if (next) {
    setTimeout(() => {
      if (game.screen === 'flight' && !game.shotMode) showMessage(next.label.toUpperCase(), HUD.cyan, 2.4);
    }, 1500);
  }
}

/** Spawn a burst of world-space particles. */
function burstParticles(x, y, z, colour, count, speed) {
  const rng = makeRng(Math.floor(game.time * 1000) + count);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const el = (rng() - 0.5) * 1.6;
    game.particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(el) * speed * (0.4 + rng()),
      vy: Math.sin(el) * speed,
      vz: Math.sin(a) * Math.cos(el) * speed * (0.4 + rng()),
      life: 0.9 + rng() * 0.8, maxLife: 1.7,
      colour, size: 1.6 + rng() * 2.4, gravity: -6,
    });
  }
}

/** Release a crate (B) or the water bucket, depending on the sortie. */
function releasePayload() {
  const plane = game.plane;
  const objective = currentObjective();
  if (objective?.kind === 'fire' || plane.water > 0.25) {
    if (plane.water <= 0.05) {
      showMessage('BUCKET EMPTY — SKIM THE SEA TO SCOOP', HUD.warn, 2.2);
      return;
    }
    game.falling.push({
      kind: 'water', x: plane.x, y: plane.y - 3, z: plane.z,
      vx: Math.sin(plane.heading) * plane.speed, vy: plane.vy - 2,
      vz: -Math.cos(plane.heading) * plane.speed, amount: plane.water, spin: 0,
    });
    plane.water = 0;
    audio.dropWhistle();
    showMessage('WATER AWAY!', HUD.cyan, 1.6);
    return;
  }
  if (game.cratesHeld <= 0) {
    showMessage('NO CRATES ABOARD', HUD.warn, 2);
    return;
  }
  game.cratesHeld -= 1;
  game.falling.push({
    kind: 'crate', x: plane.x, y: plane.y - 3, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed, vy: plane.vy - 1,
    vz: -Math.cos(plane.heading) * plane.speed, spin: 0,
  });
  audio.dropWhistle();
  showMessage(`CRATE AWAY — ${game.cratesHeld} LEFT`, HUD.cyan, 1.8);
}

/** Physics for falling crates and water, and their objective checks. */
function stepFalling(dt) {
  const objective = currentObjective();
  game.falling = game.falling.filter((item) => {
    item.vy -= 9.81 * dt * (item.kind === 'crate' ? 0.82 : 1);   // crate parachute drag
    if (item.kind === 'crate') {
      item.vx *= (1 - 0.35 * dt);
      item.vz *= (1 - 0.35 * dt);
      item.spin += dt * 0.7;
    }
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.z += item.vz * dt;
    const ground = Math.max(heightAt(item.x, item.z), 0);
    if (item.y > ground + 1) return true;
    // It landed.
    if (item.kind === 'crate') {
      audio.splash();
      burstParticles(item.x, ground + 2, item.z, '#cfe9f2', 26, 15);
      if (objective?.kind === 'drop') {
        const dist = Math.hypot(item.x - objective.x, item.z - objective.z);
        if (dist <= objective.r) {
          const raft = game.rafts.find((r) => r.x === objective.x && r.z === objective.z);
          if (raft) raft.crates += 1;
          const accuracy = Math.round((1 - dist / objective.r) * 600);
          completeObjective(objective, accuracy);
        } else {
          showMessage(`CRATE MISSED BY ${Math.round(dist)} m — LEAD THE RAFT`, HUD.bad, 2.6);
          if (game.cratesHeld <= 0) scheduleEnd('Out of crates with deliveries still owing.');
        }
      }
    } else {
      burstParticles(item.x, ground + 3, item.z, '#9fd4e8', 70, 20);
      audio.splash();
      if (objective?.kind === 'fire') {
        const dist = Math.hypot(item.x - objective.x, item.z - objective.z);
        if (dist <= objective.r && item.amount > 0.3) {
          const fire = game.fires.find((f) => f.x === objective.x && f.z === objective.z);
          if (fire) fire.out = true;
          completeObjective(objective, Math.round(item.amount * 400));
        } else {
          showMessage(dist <= objective.r ? 'NOT ENOUGH WATER — SCOOP A FULL BUCKET' : `WATER MISSED THE FIRE BY ${Math.round(dist)} m`, HUD.warn, 2.6);
        }
      }
    }
    return false;
  });
}

/** Per-frame objective proximity checks (rings, beacons, rescue, landing). */
function checkObjectives(events) {
  const plane = game.plane;
  const objective = currentObjective();
  if (!objective) return;
  if (objective.kind === 'ring') {
    const dist3d = Math.hypot(plane.x - objective.x, plane.y - objective.y, plane.z - objective.z);
    if (dist3d <= objective.r) completeObjective(objective);
  } else if (objective.kind === 'beacon') {
    if (distanceTo(plane, objective.x, objective.z) <= objective.r && plane.y < 900) {
      completeObjective(objective);
    }
  } else if (objective.kind === 'rescue') {
    const dist = distanceTo(plane, objective.x, objective.z);
    if (dist <= objective.r && plane.y < 58 && plane.speed < 44 && !plane.onGround) {
      completeObjective(objective);
      showMessage('WINCHED ABOARD — CLIMB AWAY, THEN COME BACK LOW', HUD.good, 3);
    } else if (dist <= objective.r && plane.y >= 58) {
      showMessage('TOO HIGH FOR THE WINCH — GET BELOW 190 ft', HUD.warn, 1.6);
    }
  } else if (objective.kind === 'land') {
    const wanted = objective.canyon ? CANYON_STRIP : HOME_RUNWAY;
    if (plane.onGround && plane.speed < 4) {
      const runway = runwayAt(plane.x, plane.z);
      if (runway === wanted) {
        completeObjective(objective);
        scheduleEnd('', 1.2);
      } else if (game.sortieTime > 20) {
        showMessage(`THAT IS NOT ${wanted.name.toUpperCase()} — TAKE OFF AND TRY AGAIN`, HUD.warn, 2.4);
      }
    }
  }
  void events;
}

/** End the sortie after a short beat (crash, splash, completion...). */
function scheduleEnd(reason, delay = 1.8) {
  if (game.endTimer !== null) return;
  game.endTimer = delay;
  game.endReason = reason;
}

/** Build the debrief, record the logbook, switch screens. */
function finishSortie() {
  const plane = game.plane;
  const total = game.sortie.objectives.length;
  const graded = gradeSortie({
    objectivesDone: game.objectivesDone,
    objectivesTotal: total,
    hull: plane.hull, fuel: plane.fuel,
    seconds: game.sortieTime, parTime: game.sortie.parTime,
    landedGrade: game.landedGrade,
  });
  // Bonuses folded into the score at the end.
  const hullBonus = Math.round(plane.hull * 8);
  const fuelBonus = Math.round(plane.fuel * 4);
  const timeBonus = game.sortie.parTime && game.sortieTime <= game.sortie.parTime
    ? Math.round((game.sortie.parTime - game.sortieTime) * 6) : 0;
  const landingBonus = game.landedGrade === 'S' ? 900 : game.landedGrade === 'A' ? 550
    : game.landedGrade === 'B' ? 300 : game.landedGrade === 'C' ? 120 : 0;
  game.scoreRows.landing = landingBonus;
  game.score += hullBonus + fuelBonus + timeBonus + landingBonus;

  const minutes = Math.floor(game.sortieTime / 60);
  const seconds = Math.floor(game.sortieTime % 60);
  const headline = game.endReason
    || (game.objectivesDone >= total && total > 0
      ? 'Manifest complete. The archipelago sends its thanks.'
      : game.sortie.id === 'free' ? 'A fine wander over the Cinder Archipelago.'
        : 'Back on the ground with the manifest unfinished.');
  game.debrief = {
    sortieName: game.sortie.name,
    headline,
    grade: plane.crashed || plane.splashed ? 'X' : graded.grade,
    gradeTitle: plane.crashed ? 'The Sea Keeps the Receipt' : graded.title,
    score: game.score,
    hasNext: game.sortieIndex >= 0 && game.sortieIndex < SORTIES.length - 1,
    landingLine: game.landingLine || 'No landing recorded.',
    trace: game.trace,
    rows: [
      [`Objectives ${game.objectivesDone}/${total || '—'}`, game.scoreRows.objectives.toLocaleString('en-US')],
      ['Combo bonus', game.scoreRows.combo.toLocaleString('en-US'), HUD.warn],
      ['Accuracy bonus', game.scoreRows.accuracy.toLocaleString('en-US')],
      [`Landing ${game.landedGrade ?? '—'}`, landingBonus.toLocaleString('en-US')],
      [`Hull ${Math.round(plane.hull)}% bonus`, hullBonus.toLocaleString('en-US')],
      [`Fuel ${Math.round(plane.fuel)}% bonus`, fuelBonus.toLocaleString('en-US')],
      [`Time ${minutes}:${String(seconds).padStart(2, '0')}${game.sortie.parTime ? ` (par ${Math.floor(game.sortie.parTime / 60)}:${String(game.sortie.parTime % 60).padStart(2, '0')})` : ''}`, timeBonus.toLocaleString('en-US')],
    ],
  };
  if (game.sortieIndex >= 0 && game.objectivesDone > 0) {
    game.logbook = recordLogbook(window.localStorage, game.sortie.id, {
      score: game.score, grade: game.debrief.grade, date: new Date().toISOString().slice(0, 10),
    });
    game.unlocked = unlockedCount(game.logbook);
  }
  if (game.debrief.grade === 'S' || game.debrief.grade === 'A') audio.successSting();
  else if (game.debrief.grade === 'X' || game.debrief.grade === 'D') audio.failSting();
  game.screen = 'debrief';
  announce(`Debrief: grade ${game.debrief.grade}, score ${game.score}.`);
}

/** One simulation step while flying. */
function stepFlightGame(dt) {
  const plane = game.plane;
  game.sortieTime += dt;
  const wind = currentWind();
  const events = stepFlight(plane, input.flightInput(), dt, wind);

  if (events.liftedOff) showMessage('AIRBORNE — GEAR UP WITH G WHEN READY', HUD.cyan, 2.2);
  if (events.landed && plane.speed > 6) {
    const report = events.landed;
    game.landedGrade = report.grade;
    game.landingLine = `${report.label} · sink ${report.sinkRate} m/s · ${report.speedKnots} kt · ${report.runwayName}`;
    showMessage(`TOUCHDOWN ${report.grade} — ${report.label.toUpperCase()}`, report.crash ? HUD.bad : HUD.good, 3.2);
    audio.thump(report.damage > 12);
    if (report.crash) {
      burstParticles(plane.x, plane.y + 3, plane.z, '#ff8a3c', 60, 24);
      scheduleEnd('Wrecked on arrival. The harbour crew will fish her out.');
    }
  }
  if (plane.splashed) scheduleEnd('She went in fast and the sea took her. Pontoons forgive slow, not steep.');
  if (plane.crashed && !events.landed) scheduleEnd('The hull gave out. Ember will fly again after the rebuild.');
  if (events.fuelEmpty && plane.onGround && plane.speed < 3) {
    scheduleEnd('Out of fuel on the ground. The mail truck sends its regards.');
  }

  // Water scoop: low and slow over the sea fills the bucket.
  const overSea = heightAt(plane.x, plane.z) < 0.5;
  if (overSea && plane.y < 16 && plane.speed > 17 && plane.speed < 40 && !plane.onGround) {
    const before = plane.water;
    plane.water = clamp(plane.water + dt * 0.55, 0, 1);
    if (before < 1 && plane.water >= 1) {
      showMessage('BUCKET FULL — CLIMB TO THE FIRE, B TO DROP', HUD.cyan, 2.6);
      audio.scoop();
    }
    if (game.time - game.scoopSprayAt > 0.05) {
      game.scoopSprayAt = game.time;
      burstParticles(plane.x, 2, plane.z, '#cfe9f2', 6, 12);
    }
  }

  stepFalling(dt);
  checkObjectives(events);

  // Exhaust puffs from the cowling.
  if (plane.rpm > 0.3 && Math.random() < dt * 22) {
    const back = 6;
    game.puffs.push({
      x: plane.x - Math.sin(plane.heading) * back + (Math.random() - 0.5) * 3,
      y: plane.y - 1, z: plane.z + Math.cos(plane.heading) * back,
      size: 1.6, alpha: 0.34, life: 1.1,
    });
  }
  game.puffs = game.puffs.filter((puff) => {
    puff.life -= dt;
    puff.size += dt * 5;
    puff.alpha = Math.max(0, puff.life * 0.3);
    puff.y += dt * 2.2;
    return puff.life > 0;
  });

  // Particles.
  game.particles = game.particles.filter((p) => {
    p.life -= dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    return p.life > 0;
  });

  // Flight recorder trace.
  game.traceTimer += dt;
  if (game.traceTimer > 0.5) {
    game.traceTimer = 0;
    game.trace.push({ alt: Math.max(0, plane.y), spd: plane.speed });
    if (game.trace.length > 900) game.trace.shift();
  }

  // Warning beeper for stall / terrain.
  const terrainWarning = computeTerrainWarning();
  if ((plane.stalled || terrainWarning) && game.time - game.warnBeepAt > 0.55) {
    game.warnBeepAt = game.time;
    audio.warningBeep();
  }
  game.terrainWarning = terrainWarning;

  audio.update(plane.rpm, plane.speed, true);

  if (game.endTimer !== null) {
    game.endTimer -= dt;
    if (game.endTimer <= 0) {
      game.endTimer = null;
      finishSortie();
    }
  }
}

/** Ground-proximity warning: low, sinking, or terrain rising ahead. */
function computeTerrainWarning() {
  const plane = game.plane;
  if (plane.onGround) return false;
  const agl = heightAboveGround(plane);
  if (agl < 85 && plane.vy < -2.5) return true;
  const aheadX = plane.x + Math.sin(plane.heading) * 520;
  const aheadZ = plane.z - Math.cos(plane.heading) * 520;
  return heightAt(aheadX, aheadZ) > plane.y - 35 && plane.speed > 25;
}

// ---- Rendering -------------------------------------------------------------

function paletteForScreen() {
  if (game.screen === 'flight' || game.screen === 'debrief') {
    return { palette: PALETTES[game.sortie.palette], name: game.sortie.palette };
  }
  return { palette: PALETTES.dusk, name: 'dusk' };
}

/** Demo aircraft for the title: circling toward the volcano at dusk. */
function demoPlane() {
  const a = game.time * 0.045 + 2.4;
  const radius = 2500;
  const x = 1500 + Math.sin(a) * radius;
  const z = -1500 + Math.cos(a) * radius;
  // Heading mostly tangent, biased inward so the volcano stays in frame.
  const tangent = Math.atan2(Math.cos(a), Math.sin(a));
  return createAircraft({
    x, y: 620 + Math.sin(game.time * 0.3) * 40, z,
    heading: tangent + 0.42, pitch: 0.03, bank: 0.34,
    speed: 54, throttle: 0.66, rpm: 0.78, gearDown: false, onGround: false,
  });
}

function drawWorld(w, h, camera, palette, paletteName, plane, opts = {}) {
  drawSkyAndSeaBase(ctx, w, h, camera, palette, paletteName);
  drawClouds(ctx, w, h, camera, palette, clouds, game.time);
  drawSeaGlitter(ctx, w, h, camera, palette, paletteName, game.time);
  drawTerrainMesh(ctx, w, h, camera, palette);
  drawRunways(ctx, w, h, camera, palette, game.time);
  drawBuildings(ctx, w, h, camera, buildings, palette, game.time);
  drawTrees(ctx, w, h, camera, trees, palette);
  drawVolcanoPlume(ctx, w, h, camera, palette, game.time);
  const objective = game.screen === 'flight' ? currentObjective() : null;
  const activeBeacon = objective?.kind === 'beacon'
    ? BEACONS.findIndex((b) => b.x === objective.x && b.z === objective.z) : -1;
  drawBeacons(ctx, w, h, camera, palette, game.time, activeBeacon);
  if (opts.props !== false) drawObjectiveProps(w, h, camera, palette);
  drawBirdFlock(ctx, w, h, camera, { x: -2100, y: 300, z: -500 }, game.time, palette);
  drawBirdFlock(ctx, w, h, camera, { x: 600, y: 380, z: 1200 }, game.time + 7, palette);
  drawExhaustPuffs(ctx, w, h, camera, game.puffs);
  drawParticles(w, h, camera);
  if (plane) drawAircraftShadow(ctx, w, h, camera, plane);
  drawHaze(ctx, w, h, camera, palette);
  if (paletteName === 'storm') drawRain(ctx, w, h, game.time, game.sortie.wind.x);
}

/** Rings, rafts, fires and falling payload for the active sortie. */
function drawObjectiveProps(w, h, camera, palette) {
  const objective = currentObjective();
  game.sortie.objectives.forEach((obj, i) => {
    if (obj.kind === 'ring' && i >= game.objectiveIndex) {
      const state = i === game.objectiveIndex ? 'active' : 'next';
      drawRing(ctx, w, h, camera, obj, state, game.time);
    }
  });
  for (const raft of game.rafts) {
    if (raft.kind === 'rescue') drawRescueRaft(ctx, w, h, camera, raft, game.time);
    else drawRaft(ctx, w, h, camera, raft, game.time,
      objective?.kind === 'drop' && objective.x === raft.x && objective.z === raft.z);
  }
  for (const fire of game.fires) drawFire(ctx, w, h, camera, fire, game.time);
  for (const item of game.falling) {
    if (item.kind === 'crate') {
      drawCrate(ctx, w, h, camera, item.x, item.y, item.z, item.spin);
      // Parachute canopy above the crate.
      const p = project(camera, w, h, item.x, item.y + 9, item.z);
      if (p) {
        const r = clamp(p.scale * 7, 3, 60);
        ctx.fillStyle = '#e2483d';
        ctx.beginPath(); ctx.ellipse(p.sx, p.sy, r, r * 0.42, 0, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f4f7fa';
        ctx.beginPath(); ctx.ellipse(p.sx, p.sy, r * 0.45, r * 0.42, 0, Math.PI, Math.PI * 2); ctx.fill();
      }
    } else {
      const p = project(camera, w, h, item.x, item.y, item.z);
      if (p) {
        const r = clamp(p.scale * 11, 4, 90);
        ctx.fillStyle = 'rgba(140,205,240,0.75)';
        ctx.beginPath(); ctx.ellipse(p.sx, p.sy, r, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(220,245,255,0.8)';
        ctx.beginPath(); ctx.ellipse(p.sx - r * 0.3, p.sy - r * 0.25, r * 0.4, r * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  void palette;
}

function drawParticles(w, h, camera) {
  for (const p of game.particles) {
    const proj = project(camera, w, h, p.x, p.y, p.z);
    if (!proj) continue;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.colour;
    const r = clamp(proj.scale * p.size, 1, 22);
    ctx.beginPath(); ctx.arc(proj.sx, proj.sy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** HUD state bundle the panels consume. */
function hudState() {
  const objective = currentObjective();
  const minutes = Math.floor(game.sortieTime / 60);
  const seconds = Math.floor(game.sortieTime % 60);
  const cargo = game.sortie.objectives.some((o) => o.kind === 'fire')
    ? `BUCKET ${Math.round(game.plane.water * 100)}%`
    : game.cratesHeld > 0 || game.sortie.objectives.some((o) => o.kind === 'drop')
      ? `CRATES ×${game.cratesHeld}` : 'MAIL ABOARD';
  return {
    sortieName: game.sortie.id === 'free' ? 'Free Flight' : `Sortie ${game.sortie.number} · ${game.sortie.name}`,
    clockLabel: `${minutes}:${String(seconds).padStart(2, '0')}`,
    objective: objective ? { ...objective, hint: objectiveHint(objective) } : null,
    objectivesDone: game.objectivesDone,
    objectivesTotal: game.sortie.objectives.length,
    score: game.score,
    combo: game.combo,
    comboUntil: game.comboUntil,
    message: game.message,
    messageColour: game.messageColour,
    messageUntil: game.messageUntil,
    windLabel: windLabel(),
    cargoLabel: cargo,
    cargoColour: cargo.startsWith('BUCKET') && game.plane.water > 0.9 ? HUD.cyan : HUD.ink,
    viewLabel: game.view === 'cockpit' ? 'COCKPIT · C' : 'CHASE · C',
    hintLabel: objective?.kind === 'drop' ? 'B drops the crate'
      : objective?.kind === 'fire' ? 'Skim sea to scoop · B drops'
        : 'H help · P pause',
    freeFlight: game.sortie.id === 'free',
    terrainWarning: game.terrainWarning,
  };
}

function objectiveHint(objective) {
  if (objective.kind === 'land') {
    return objective.canyon ? 'Short shelf strip · crosswind · flaps + gear' : 'Gear ▼ · flaps · gentle sink rate';
  }
  return '';
}

function render(w, h) {
  const { palette, name } = paletteForScreen();
  game.buttons = [];
  if (game.screen === 'title') {
    const plane = demoPlane();
    const camera = makeCamera(plane, 'chase', game.time);
    drawWorld(w, h, camera, palette, name, plane, { props: false });
    drawAircraft(ctx, w * 0.66, h * 0.52, Math.min(w, h) * 0.52, {
      bank: plane.bank, pitch: plane.pitch, rpm: plane.rpm,
      gearDown: false, flaps: 0, time: game.time, vapour: 0.12,
    });
    game.buttons = drawTitleScreen(ctx, w, h, game, input.mouse);
  } else if (game.screen === 'missions') {
    const camera = makeCamera(game.plane, 'orbit', game.time, { x: 0, y: 1500, z: 0, distance: 5200, phase: 0.6 });
    drawWorld(w, h, camera, PALETTES.day, 'day', null, { props: false });
    game.buttons = drawMissionSelect(ctx, w, h, { ...game, time: game.time }, input.mouse);
  } else if (game.screen === 'flight' || game.screen === 'debrief') {
    const plane = game.plane;
    // Camera shake from buffet.
    const shake = plane.buffet * 7;
    const shakeX = shake ? Math.sin(game.time * 47) * shake : 0;
    const shakeY = shake ? Math.cos(game.time * 39) * shake : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    const camera = makeCamera(plane, game.view, game.time);
    drawWorld(w, h, camera, palette, name, plane);
    if (game.view === 'chase') {
      const span = Math.min(w, h) * 0.46;
      const vapour = clamp((Math.abs(plane.bank) - 0.45) * 1.4, 0, 0.9)
        + (plane.stalled ? 0.3 : 0);
      drawAircraft(ctx, w / 2, h * 0.56, span, {
        bank: plane.bank, pitch: plane.pitch, rpm: plane.rpm,
        gearDown: plane.gearDown, flaps: plane.flaps, time: game.time,
        vapour, damage: 1 - plane.hull / 100,
      });
    }
    ctx.restore();
    if (game.screen === 'flight') {
      if (game.view === 'cockpit') {
        drawCockpit(ctx, w, h, plane, {
          stall: plane.stalled,
          gear: plane.gearDown,
          fuel: plane.fuel < 18,
          terrain: game.terrainWarning,
          flaps: plane.flaps > 0,
          water: plane.water > 0.05,
        }, game.time);
        const state = hudState();
        drawObjectiveCard(ctx, w, plane, state, game.time);
        drawScoreCard(ctx, w, state, game.time);
        drawMinimap(ctx, w - 176, 122, 158, plane, state, game.time);
        if (game.message && game.time < game.messageUntil) {
          ctx.font = '800 34px system-ui, sans-serif';
          const textW = ctx.measureText(game.message).width;
          ctx.fillStyle = 'rgba(8,20,32,0.82)';
          ctx.beginPath(); ctx.roundRect(w / 2 - textW / 2 - 26, h * 0.2 - 30, textW + 52, 60, 10); ctx.fill();
          ctx.fillStyle = game.messageColour;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(game.message, w / 2, h * 0.2 + 2);
        }
      } else {
        drawHud(ctx, w, h, plane, hudState(), game.time);
      }
    } else {
      game.buttons = drawDebrief(ctx, w, h, game, input.mouse);
    }
  }
  if (game.overlay === 'pause') game.buttons = drawPause(ctx, w, h, input.mouse);
  if (game.overlay === 'help') game.buttons = drawHelp(ctx, w, h, input.mouse);
}

// ---- Input actions -----------------------------------------------------------

function onKeyAction(key) {
  audio.unlock();
  if (game.shotMode) return;
  if (game.overlay === 'help') {
    if (['h', 'escape', 'enter'].includes(key)) game.overlay = null;
    return;
  }
  if (game.overlay === 'pause') {
    if (key === 'p' || key === 'escape') game.overlay = null;
    return;
  }
  if (key === 'm') {
    showMessage(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', HUD.cyan, 1.4);
    return;
  }
  if (game.screen === 'title') {
    if (key === 'enter') { game.screen = 'missions'; audio.click(); }
    else if (key === 'f') startSortie(-1);
    else if (key === 'h') game.overlay = 'help';
  } else if (game.screen === 'missions') {
    if (key === 'escape') game.screen = 'title';
    else if (key === 'arrowdown') game.selected = Math.min(SORTIES.length - 1, game.selected + 1);
    else if (key === 'arrowup') game.selected = Math.max(0, game.selected - 1);
    else if (key === 'enter') {
      if (SORTIES[game.selected].number <= game.unlocked) startSortie(game.selected);
      else showMessage('LOCKED — FINISH THE PREVIOUS SORTIE', HUD.warn, 2);
    }
  } else if (game.screen === 'flight') {
    const plane = game.plane;
    if (key === 'c') {
      game.view = game.view === 'chase' ? 'cockpit' : 'chase';
      showMessage(game.view === 'cockpit' ? 'COCKPIT VIEW' : 'CHASE VIEW', HUD.cyan, 1.4);
    } else if (key === 'f') {
      plane.flaps = plane.flaps ? 0 : 1;
      showMessage(plane.flaps ? 'FLAPS DOWN' : 'FLAPS UP', HUD.cyan, 1.4);
    } else if (key === 'g') {
      plane.gearDown = !plane.gearDown;
      showMessage(plane.gearDown ? 'GEAR DOWN ▼' : 'GEAR UP', plane.gearDown ? HUD.good : HUD.warn, 1.4);
    } else if (key === 'b' || key === ' ') {
      releasePayload();
    } else if (key === 'p' || key === 'escape') {
      game.overlay = 'pause';
    } else if (key === 'h') {
      game.overlay = 'help';
    } else if (key === 'r') {
      startSortie(game.sortieIndex);
    } else if (key === 'enter' && (!currentObjective() || game.sortie.id === 'free')) {
      finishSortie();
    }
  } else if (game.screen === 'debrief') {
    if (key === 'enter' || key === 'r') startSortie(game.sortieIndex);
    else if (key === 'escape') game.screen = 'missions';
  }
}

function handleClick(click, w, h) {
  audio.unlock();
  const px = click.x * w, py = click.y * h;
  for (const button of game.buttons) {
    const r = button.rect;
    if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) continue;
    audio.click();
    const id = button.id;
    if (id === 'sorties') game.screen = 'missions';
    else if (id === 'free') startSortie(-1);
    else if (id === 'help') game.overlay = 'help';
    else if (id === 'close-help') game.overlay = null;
    else if (id === 'launch') {
      if (SORTIES[game.selected].number <= game.unlocked) startSortie(game.selected);
    } else if (id.startsWith('sortie-')) {
      const index = Number(id.slice(7));
      if (SORTIES[index].number <= game.unlocked) {
        if (game.selected === index) startSortie(index);
        else game.selected = index;
      }
    } else if (id === 'again') startSortie(game.sortieIndex);
    else if (id === 'next') {
      game.selected = Math.min(SORTIES.length - 1, game.sortieIndex + 1);
      startSortie(game.selected);
    } else if (id === 'chart') game.screen = 'missions';
    else if (id === 'resume') game.overlay = null;
    else if (id === 'restart') startSortie(game.sortieIndex);
    else if (id === 'title') { game.overlay = null; game.screen = 'title'; }
    return;
  }
}

// ---- Main loop ---------------------------------------------------------------

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = clamp((timestamp - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = timestamp;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const click = input.takeClick();
  if (click && !game.shotMode) handleClick(click, w, h);

  if (!game.shotMode) {
    game.time += dt;
    if (game.screen === 'flight' && !game.overlay) {
      // Sub-step for stable ground contact at low frame rates.
      const steps = dt > 0.02 ? 2 : 1;
      for (let i = 0; i < steps; i++) stepFlightGame(dt / steps);
    } else {
      audio.update(0, 0, false);
    }
  }
  render(w, h);
  requestAnimationFrame(frame);
}

// Screenshot staging (?shot=flight|cockpit|missions|debrief&seed=1) freezes
// a richly staged deterministic frame for the dossier screenshots.
const shot = parseShotRequest(window.location.search);
if (shot) {
  game.shotMode = true;
  applyShotStaging(game, shot, { startSortie, createAircraft, burstParticles });
}
announce('EMBERWING title screen. Press Enter for sorties, F for free flight, H for help.');
requestAnimationFrame(frame);

export { game, startSortie, rad };
