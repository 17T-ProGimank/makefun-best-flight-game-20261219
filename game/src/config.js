// EMBERWING shared constants: palettes for the three times of day, flight
// envelope numbers, and small math helpers every module leans on.

export const WORLD = {
  seaLevel: 0,
  ceiling: 2600,          // metres; thin air above this pushes the nose down
  mapHalf: 5200,          // archipelago spans roughly +/- this in x and z
  gravity: 9.81,
};

export const ENVELOPE = {
  stallSpeed: 24,         // m/s indicated, clean wing
  flapStallSpeed: 18,     // m/s with flaps down
  maxSpeed: 96,           // m/s before overspeed buffet and hull stress
  cruiseSpeed: 52,
  maxBank: 1.15,          // radians of roll the ailerons will hold
  maxPitch: 0.62,
  fuelCapacity: 100,      // percent units; burn is throttle-squared
  hullMax: 100,
};

// One palette per mission lighting. Sky stops run zenith -> horizon.
export const PALETTES = {
  day: {
    sky: ['#2e6fb7', '#6fb3dd', '#cfe9f2'],
    sun: '#fff3c4', sunGlow: 'rgba(255,236,170,0.55)',
    sea: '#1d6f8e', seaDeep: '#155a78', glitter: 'rgba(255,244,190,0.85)',
    fog: 'rgba(207,233,242,0.55)', cloud: '#ffffff', cloudShade: '#c9dbe8',
    sand: '#e8d29a', grass: '#4d9a4a', grassDark: '#418544', rock: '#7a6a58', // close tones: no checkerboard
    volcano: '#5d5049', lava: '#ff6a26', night: 0,
  },
  dusk: {
    sky: ['#2b2a5e', '#8a4a7a', '#f29a5c'],
    sun: '#ffb347', sunGlow: 'rgba(255,150,70,0.6)',
    sea: '#27506e', seaDeep: '#1b3a54', glitter: 'rgba(255,170,90,0.9)',
    fog: 'rgba(242,154,92,0.4)', cloud: '#f7c9a8', cloudShade: '#9a6a86',
    sand: '#d9b57e', grass: '#3f7d46', grassDark: '#2b5c34', rock: '#6b5a4e',
    volcano: '#4c403c', lava: '#ff7a2a', night: 0.35,
  },
  storm: {
    sky: ['#33424f', '#5a6d7a', '#93a5ad'],
    sun: '#d8dee2', sunGlow: 'rgba(200,210,215,0.3)',
    sea: '#2c5566', seaDeep: '#1f404e', glitter: 'rgba(220,230,235,0.5)',
    fog: 'rgba(147,165,173,0.6)', cloud: '#aebac0', cloudShade: '#6d7d86',
    sand: '#c9b98d', grass: '#3d7a44', grassDark: '#2a5a32', rock: '#65584c',
    volcano: '#4c423c', lava: '#ff6a26', night: 0.2,
  },
  night: {
    sky: ['#050a1e', '#0d1b3a', '#1d3358'],
    sun: '#e8eef7', sunGlow: 'rgba(190,210,245,0.45)',
    sea: '#0d2c44', seaDeep: '#081f33', glitter: 'rgba(200,220,250,0.8)',
    fog: 'rgba(29,51,88,0.55)', cloud: '#22365c', cloudShade: '#141f3a',
    sand: '#8a7a58', grass: '#24502e', grassDark: '#173a20', rock: '#463c34',
    volcano: '#332b28', lava: '#ff7a2a', night: 1,
  },
};

export const HUD = {
  panel: 'rgba(8,20,32,0.78)',
  panelEdge: 'rgba(140,220,255,0.55)',
  ink: '#eaf6ff',
  dim: '#9fc3d8',
  accent: '#ffb347',
  good: '#5fe08a',
  warn: '#ffd23f',
  bad: '#ff5a4e',
  cyan: '#53d8fb',
  font: '"Segoe UI", system-ui, sans-serif',
  mono: '"Consolas", "SF Mono", monospace',
};

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const deg = (rad) => rad * 180 / Math.PI;
export const rad = (d) => d * Math.PI / 180;

/** Wrap an angle to [-PI, PI]. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Heading in degrees 0..359 from a heading in radians (0 = north). */
export function headingDegrees(h) {
  return ((Math.round(deg(h)) % 360) + 360) % 360;
}

/** Compass point label for a heading in radians. */
export function compassPoint(h) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(headingDegrees(h) / 45) % 8];
}

/** Format metres as feet for the altimeter tape. */
export const toFeet = (m) => Math.round(m * 3.28084);
/** Format m/s as knots for the airspeed tape. */
export const toKnots = (ms) => Math.round(ms * 1.94384);

/** Smoothstep easing used by camera and screen transitions. */
export function smoothstep(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Mix two hex colours; t=0 gives a, t=1 gives b. */
export function mixHex(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t, 0, 1))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
