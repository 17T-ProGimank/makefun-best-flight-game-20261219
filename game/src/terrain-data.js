// The Cinder Archipelago: island shapes, the home runway, the canyon strip,
// and the heightfield every other system samples. Heights are analytic —
// a sum of island cones with fractal detail — so physics, rendering, the
// minimap and the self-test all agree on where the ground is.

import { clamp, lerp } from './config.js';
import { fractalNoise, hash2, makeRng, range } from './rng.js';

// x east, z south on the chart (north is -z). peak = summit height in metres.
export const ISLANDS = [
  { name: 'Emberholm', x: -900, z: 1400, radius: 1500, peak: 210, kind: 'home' },
  { name: 'Mount Cindervale', x: 1500, z: -1500, radius: 1750, peak: 880, kind: 'volcano' },
  { name: 'Gullrock', x: -2600, z: -900, radius: 950, peak: 260, kind: 'green' },
  { name: 'Palmshade', x: 300, z: -2900, radius: 1100, peak: 190, kind: 'green' },
  { name: 'Tern Atoll', x: 2900, z: 700, radius: 900, peak: 90, kind: 'atoll' },
  { name: 'Slatefang', x: -1900, z: 3000, radius: 1050, peak: 430, kind: 'rocky' },
  { name: 'Brine Cay', x: 1800, z: 3000, radius: 800, peak: 120, kind: 'green' },
  { name: 'Widow Peak', x: -3600, z: 600, radius: 700, peak: 520, kind: 'rocky' },
];

// Home runway on Emberholm: a north-south strip on the flattened shelf.
export const HOME_RUNWAY = {
  name: 'Emberholm Strip 36',
  cx: -900, cz: 1500, heading: 0, length: 720, width: 46, elevation: 26,
};

// The short canyon strip on Slatefang, used by the last sortie.
export const CANYON_STRIP = {
  name: 'Slatefang Canyon Strip',
  cx: -1900, cz: 2950, heading: 0.5, length: 380, width: 34, elevation: 150,
};

export const RUNWAYS = [HOME_RUNWAY, CANYON_STRIP];

/** Distance from a point to a runway centreline segment, and along-track t. */
export function runwayDistance(runway, x, z) {
  const fx = Math.sin(runway.heading), fz = -Math.cos(runway.heading);
  const dx = x - runway.cx, dz = z - runway.cz;
  const along = dx * fx + dz * fz;
  const across = dx * -fz + dz * fx;
  const clampedAlong = clamp(along, -runway.length / 2, runway.length / 2);
  const nearestX = runway.cx + fx * clampedAlong;
  const nearestZ = runway.cz + fz * clampedAlong;
  return {
    along, across,
    dist: Math.hypot(x - nearestX, z - nearestZ),
    onStrip: Math.abs(along) <= runway.length / 2 && Math.abs(across) <= runway.width / 2,
  };
}

/** Raw island height before runway flattening. */
function islandHeight(island, x, z) {
  const dx = x - island.x, dz = z - island.z;
  const d = Math.hypot(dx, dz) / island.radius;
  if (d >= 1.25) return -30;
  // Coastline wobble so islands are not perfect circles.
  const angle = Math.atan2(dz, dx);
  const wobble = 1 + 0.16 * Math.sin(angle * 3 + island.x * 0.001)
    + 0.1 * Math.sin(angle * 5 - island.z * 0.001);
  const t = clamp(1 - d / wobble, 0, 1);
  let h;
  if (island.kind === 'volcano') {
    // Steep cone with a crater dip at the very top.
    h = island.peak * Math.pow(t, 1.35);
    const crater = clamp(1 - d / 0.09, 0, 1);
    h -= crater * crater * 95;
  } else if (island.kind === 'atoll') {
    // A ring of sand around a shallow lagoon.
    const ring = Math.exp(-Math.pow((d - 0.72) / 0.2, 2));
    h = island.peak * ring * 0.55 + 6 * t;
  } else {
    h = island.peak * Math.pow(t, 1.7);
  }
  // Fractal detail, fading at the shoreline so beaches stay smooth.
  const detail = (fractalNoise(x / 420, z / 420, 11) - 0.5) * 2;
  h += detail * 46 * clamp(t * 2.2, 0, 1) * clamp(h / 120, 0.15, 1);
  // Shelf below the waterline so the coast shelves into the sea.
  if (h < 4) h = lerp(-26, h, clamp((h + 26) / 30, 0, 1));
  return h;
}

/** Terrain height in metres at a world point (negative = under the sea). */
export function heightAt(x, z) {
  let h = -30;
  for (const island of ISLANDS) {
    const ih = islandHeight(island, x, z);
    if (ih > h) h = ih;
  }
  // Flatten shelves for both strips, blending out over a grass apron.
  for (const runway of RUNWAYS) {
    const { dist } = runwayDistance(runway, x, z);
    const blend = clamp(1 - (dist - runway.width) / 260, 0, 1);
    if (blend > 0) h = lerp(h, runway.elevation, blend * blend * (3 - 2 * blend));
  }
  return h;
}

/** True when the point is over dry land. */
export function isLand(x, z) {
  return heightAt(x, z) > 1.5;
}

/** Which runway (if any) the point is standing on, for landing grading. */
export function runwayAt(x, z) {
  for (const runway of RUNWAYS) {
    if (runwayDistance(runway, x, z).onStrip) return runway;
  }
  return null;
}

/**
 * Surface colour for a terrain quad, by height and slope. Returns a palette
 * key so the renderer can stay palette-driven for day/dusk/storm/night.
 */
export function surfaceKind(height, slope, x, z) {
  if (height < 0.9) return 'sand';            // narrow beach at the waterline
  if (height > 560) return 'volcano';          // ash cone near the summit
  if (slope > 0.85) return 'rock';
  if (height > 300) return hash2(Math.round(x / 90), Math.round(z / 90)) > 0.5 ? 'rock' : 'grassDark';
  // Mostly one green, with occasional darker pasture patches.
  return hash2(Math.round(x / 140), Math.round(z / 140)) > 0.8 ? 'grassDark' : 'grass';
}

// ---- Fixed scenery, generated once from a seed ----------------------------

/** Palm and pine trees scattered on the green slopes. */
export function scatterTrees(seed = 41) {
  const rng = makeRng(seed);
  const trees = [];
  for (let i = 0; i < 900 && trees.length < 340; i++) {
    const island = ISLANDS[Math.floor(rng() * ISLANDS.length)];
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * island.radius * 0.92;
    const x = island.x + Math.cos(a) * r;
    const z = island.z + Math.sin(a) * r;
    const h = heightAt(x, z);
    if (h < 6 || h > 330) continue;
    if (RUNWAYS.some((rw) => runwayDistance(rw, x, z).dist < 90)) continue;
    trees.push({ x, z, h, size: range(rng, 9, 17), palm: h < 60 && rng() > 0.35, lean: range(rng, -0.14, 0.14) });
  }
  return trees;
}

/** The little harbour town beside the home strip, plus outpost huts. */
export function scatterBuildings() {
  const rng = makeRng(97);
  const buildings = [];
  const clusters = [
    { x: -700, z: 1750, n: 26, spread: 230 },   // Emberholm town
    { x: -1150, z: 1180, n: 8, spread: 130 },   // strip hangars
    { x: 420, z: -2750, n: 10, spread: 170 },   // Palmshade village
    { x: 2850, z: 780, n: 7, spread: 140 },     // Tern Atoll camp
    { x: 1750, z: 2880, n: 9, spread: 150 },    // Brine Cay
  ];
  for (const cluster of clusters) {
    for (let i = 0; i < cluster.n; i++) {
      const x = cluster.x + range(rng, -cluster.spread, cluster.spread);
      const z = cluster.z + range(rng, -cluster.spread, cluster.spread);
      const h = heightAt(x, z);
      if (h < 3 || h > 160) continue;
      if (RUNWAYS.some((rw) => runwayDistance(rw, x, z).dist < 70)) continue;
      buildings.push({
        x, z, h,
        w: range(rng, 16, 34), d: range(rng, 14, 28), tall: range(rng, 8, 20),
        rot: range(rng, 0, Math.PI),
        roof: ['#b5523c', '#8a5a3a', '#4a6a7a', '#c47a3a'][Math.floor(rng() * 4)],
        wall: ['#f0e2c8', '#e4d2ae', '#d8c8b0', '#efe8da'][Math.floor(rng() * 4)],
      });
    }
  }
  return buildings;
}

/** Navigation beacons the night-mail sortie hops between. */
export const BEACONS = [
  { name: 'Gullrock Light', x: -2600, z: -900 },
  { name: 'Palmshade Light', x: 300, z: -2900 },
  { name: 'Cindervale Light', x: 2350, z: -2100 },
  { name: 'Tern Light', x: 2900, z: 700 },
];

/** Volcano summit, for smoke, lava glow and the terrain warning. */
export const VOLCANO = ISLANDS[1];
