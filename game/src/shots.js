// Deterministic screenshot staging (?shot=flight|cockpit|missions|debrief).
// Each scene places the aircraft / screen state directly and advances the
// sim by fixed steps, so captures are rich, legible and reproducible.
import { step } from './sim.js';

export function stageShot(app, shot) {
  const { sim } = app;
  if (shot === 'missions') {
    app.screen = 'title';
    app.selected = 1;
    // Park the camera plane on the aurora road for a gorgeous backdrop.
    place(sim, -1050, 430, 1150, 0.72, 0.10);
    sim.time = 42;
    return;
  }
  if (shot === 'debrief') {
    app.startSortie(1, true);
    const s = app.sim;
    s.state = 'flying';
    place(s, -700, 380, 1750, 0.78, 0.06);
    // Fly a scripted minute so the recorder graph + log look real.
    for (let i = 0; i < 60 * 46; i++) {
      step(s, { pitch: Math.sin(i / 170) * 0.85, roll: Math.sin(i / 260) * 0.6, throttle: Math.sin(i / 400) * 0.7, action: false }, 1 / 60);
    }
    s.score = 4860; s.ringsHit = 11; s.ringsMissed = 1; s.bestCombo = 8;
    s.landingGrade = 'A'; s.plane.fuel = 47; s.plane.damage = 6;
    s.state = 'done';
    app.screen = 'debrief';
    return;
  }
  if (shot === 'cockpit') {
    app.startSortie(6, true);
    const s = app.sim;
    s.state = 'flying';
    app.view = 'cockpit';
    // On final to the carrier: deck + rings ahead, gauges alive.
    const c = s.world.carrier;
    place(s, c.x - Math.sin(c.heading) * 1500, 210, c.z - Math.cos(c.heading) * 1500, c.heading, -0.02);
    s.plane.speed = 64; s.plane.throttle = 0.48;
    s.objIndex = 6; s.score = 2140; s.combo = 4; s.bestCombo = 4; s.ringsHit = 6;
    s.time = 96;
    for (let i = 0; i < 50; i++) step(s, { pitch: 0.04, roll: 0.05, throttle: 0, action: false }, 1 / 60);
    app.screen = 'flying';
    return;
  }
  // Default 'flight' cover: chase view, banked, aurora + volcano + ring
  // chain ahead, big HUD, combo toast. The money shot.
  app.startSortie(5, true);
  const s = app.sim;
  s.state = 'flying';
  app.view = 'chase';
  // Night Mail ring 3's approach line points at Mount Emberfall across
  // the whole archipelago (checked against the seed-7 world): gold ring
  // ahead, volcano on the horizon, full aurora, lit islands below.
  const ring = s.world.rings.find((r) => r.route === 4 && r.index === 2);
  const back = 500;
  place(s,
    ring.x - Math.sin(ring.heading) * back,
    ring.y - 46,
    ring.z - Math.cos(ring.heading) * back,
    ring.heading, 0.05);
  s.plane.roll = 0.24;
  s.plane.speed = 84; s.plane.throttle = 0.78;
  s.objIndex = 2; s.score = 1180; s.combo = 2; s.bestCombo = 2; s.ringsHit = 2;
  s.time = 64;
  s.message = '';
  s.messageT = 0;
  // Seed the ember trail behind the aircraft.
  s.trail = [];
  for (let i = 26; i >= 0; i--) {
    s.trail.push({
      x: s.plane.x - Math.sin(s.plane.heading) * i * 13,
      y: s.plane.y - i * 0.7,
      z: s.plane.z - Math.cos(s.plane.heading) * i * 13,
      t: s.time - i * 0.16,
    });
  }
  app.screen = 'flying';
}

function place(sim, x, y, z, heading, pitch) {
  Object.assign(sim.plane, { x, y, z, heading, pitch, roll: 0, vy: 0 });
}
