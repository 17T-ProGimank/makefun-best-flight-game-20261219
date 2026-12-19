// Deterministic seeded random numbers. Every cloud, tree, bird and gust in
// EMBERWING comes from a seed, so a ?seed= link and the screenshot staging
// render the identical archipelago on every machine.

/** Mulberry32: tiny, fast, good enough for scenery and weather. */
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random float in [lo, hi). */
export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

/** Random integer in [lo, hi] inclusive. */
export function intRange(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** Pick one element of a list with the seeded rng. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length) % list.length];
}

/**
 * Hash a pair of integers to a stable 0..1 value. Used for terrain detail
 * and sea glitter so the pattern is fixed in world space, not screen space.
 */
export function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise over the world plane, deterministic per seed. */
export function valueNoise(x, z, seed = 7) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const sx = xf * xf * (3 - 2 * xf), sz = zf * zf * (3 - 2 * zf);
  const a = hash2(xi + seed * 131, zi), b = hash2(xi + 1 + seed * 131, zi);
  const c = hash2(xi + seed * 131, zi + 1), d = hash2(xi + 1 + seed * 131, zi + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Fractal noise: a few octaves of value noise summed. */
export function fractalNoise(x, z, seed = 7) {
  return valueNoise(x, z, seed) * 0.55
    + valueNoise(x * 2.1, z * 2.1, seed + 3) * 0.3
    + valueNoise(x * 4.3, z * 4.3, seed + 9) * 0.15;
}
