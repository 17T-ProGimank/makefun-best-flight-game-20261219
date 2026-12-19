// The Emberwing archipelago: 18 islands, one volcano, 3 airfields,
// 1 carrier deck, 72 rings on 6 routes, villages, lighthouses, clouds, birds.
// Everything is derived from the seed, so a given ?seed= always builds
// the same world for the player, the screenshots and the self-test.
import { mulberry32, clamp } from './random.js';
import { WORLD } from './config.js';

const ISLAND_NAMES = [
  'Emberfall', 'Aurora Cay', 'Lantern Rock', 'Vespa', 'Cindermere', 'Gullspire',
  'Tidepost', 'Moth Island', 'Sable Shoal', 'Kite Harbour', 'Ashenwick', 'Pale Reef',
  'Stormledger', 'Nightmarket', 'Brinewatch', 'Ferro', 'Moonquay', 'Lastlight',
];

export function buildWorld(seed = 7) {
  const rng = mulberry32(seed * 2654435761 >>> 0);
  const islands = [];
  // Volcano island first: the landmark every route bends around.
  islands.push({
    id: 0, name: 'Mount Emberfall', x: 900, z: 2600, r: 1500, h: 780,
    volcano: true, village: 26, lighthouse: false, hue: 18, seed: rng(),
  });
  let guard = 0;
  while (islands.length < WORLD.islands && guard++ < 4000) {
    const ang = rng() * Math.PI * 2;
    const rad = 1400 + rng() * 6200;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    const r = 420 + rng() * 780;
    if (islands.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + r + 500)) continue;
    islands.push({
      id: islands.length, name: ISLAND_NAMES[islands.length % ISLAND_NAMES.length],
      x, z, r, h: 90 + rng() * 340, volcano: false,
      village: 8 + Math.floor(rng() * 30), lighthouse: rng() < 0.45,
      hue: 150 + rng() * 90, seed: rng(),
    });
  }
  // Deterministic village light positions per island (unit disc coords).
  for (const isl of islands) {
    const vr = mulberry32((seed * 97 + isl.id * 131) >>> 0);
    isl.lights = Array.from({ length: isl.village }, () => {
      const a = vr() * Math.PI * 2, d = Math.sqrt(vr()) * 0.62;
      return { dx: Math.cos(a) * d, dz: Math.sin(a) * d, warm: vr() };
    });
    isl.trees = Array.from({ length: 26 }, () => {
      const a = vr() * Math.PI * 2, d = 0.25 + Math.sqrt(vr()) * 0.65;
      return { dx: Math.cos(a) * d, dz: Math.sin(a) * d, s: 0.6 + vr() * 0.9 };
    });
  }
  const flat = islands.filter((i) => !i.volcano).sort((a, b) => b.r - a.r);
  const airfields = flat.slice(0, WORLD.airfields).map((isl, i) => ({
    id: i, island: isl.id, name: `${isl.name} Field`,
    x: isl.x, z: isl.z, y: isl.h * 0.32, heading: (i * 1.13 + 0.4) % Math.PI,
    length: 640, width: 64,
  }));
  const carrier = {
    name: 'CSV Aurora', x: -2600, z: -3400, y: 26, heading: 0.65,
    length: 340, width: 62,
  };
  // 6 ring routes x 12 rings = 72. Routes arc between islands at varied
  // altitude so slaloms read as ribbons across the dusk sky.
  const rings = [];
  for (let route = 0; route < 6; route++) {
    const rr = mulberry32((seed * 31 + route * 977) >>> 0);
    const a0 = route * (Math.PI * 2 / 6) + rr() * 0.5;
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const ang = a0 + t * 1.55;
      const rad = 1500 + Math.sin(t * Math.PI) * 2600 + rr() * 300;
      rings.push({
        id: route * 12 + i, route, index: i,
        x: Math.cos(ang) * rad, z: Math.sin(ang) * rad,
        y: 260 + Math.sin(t * Math.PI * 2 + route) * 150 + rr() * 60,
        r: 46, heading: ang + Math.PI / 2,
      });
    }
  }
  const clouds = Array.from({ length: 90 }, () => ({
    x: (rng() - 0.5) * 17000, z: (rng() - 0.5) * 17000,
    y: 520 + rng() * 700, s: 180 + rng() * 420, puff: 3 + Math.floor(rng() * 4),
    seed: rng(),
  }));
  const birds = Array.from({ length: 5 }, (_, i) => ({
    cx: (rng() - 0.5) * 6000, cz: (rng() - 0.5) * 6000,
    y: 300 + rng() * 260, r: 240 + rng() * 320, speed: 0.05 + rng() * 0.05,
    phase: rng() * 6.28, count: 7 + i,
  }));
  const stars = Array.from({ length: 260 }, () => ({
    az: rng() * Math.PI * 2, el: 0.08 + rng() * 1.25, s: 0.6 + rng() * 1.8, tw: rng() * 6.28,
  }));
  return { seed, islands, airfields, carrier, rings, clouds, birds, stars };
}

// Terrain height at a point (sea = 0). Smooth cone per island, crater dip
// on the volcano. Used for collision, landing checks and drop scoring.
export function terrainHeight(world, x, z) {
  let h = 0;
  for (const isl of world.islands) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d > isl.r) continue;
    const t = 1 - d / isl.r;
    let ih = isl.h * Math.pow(t, isl.volcano ? 1.25 : 1.6);
    if (isl.volcano && d < isl.r * 0.16) ih -= isl.h * 0.22 * (1 - d / (isl.r * 0.16));
    if (ih > h) h = ih;
  }
  return h;
}

export function nearestIsland(world, x, z) {
  let best = null, bd = Infinity;
  for (const isl of world.islands) {
    const d = Math.hypot(x - isl.x, z - isl.z) - isl.r;
    if (d < bd) { bd = d; best = isl; }
  }
  return { island: best, shoreDist: bd };
}

// Is (x,z) on a runway / the carrier deck? Returns surface or null.
export function landingSurface(world, x, z) {
  const strips = [...world.airfields, world.carrier];
  for (const s of strips) {
    const dx = x - s.x, dz = z - s.z;
    const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
    const along = dx * fx + dz * fz;
    const across = dx * fz - dz * fx;
    if (Math.abs(along) <= s.length / 2 && Math.abs(across) <= s.width / 2) {
      return { ...s, along, across, isCarrier: s === world.carrier };
    }
  }
  return null;
}

export const clampAlt = (y) => clamp(y, 0, 2400);
