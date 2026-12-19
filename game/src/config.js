// EMBERWING: Aurora Mail — shared constants.
// World units are metres. x = east, z = north, y = altitude above sea.
export const WORLD = {
  radius: 9000,          // soft boundary; autopilot nudges you back inside
  islands: 18,
  ringsTotal: 72,        // 6 routes x 12 rings
  airfields: 3,
  carrier: 1,
  sorties: 6,
};
export const PLANE = {
  minSpeed: 28,          // m/s, below this the wing stalls
  stallSpeed: 34,
  maxSpeed: 118,
  cruise: 72,
  maxPitch: 0.52,        // rad of flight-path angle
  maxRoll: 1.05,
  turnRate: 0.62,        // rad/s at full bank
  ceiling: 1600,
  fuelMax: 100,
  fuelBurn: 0.55,        // per second at full throttle
};
export const KEYS_HELP = [
  ['← → / A D', 'bank & turn'],
  ['↑ ↓', 'climb / descend'],
  ['W / S', 'throttle up / down'],
  ['SPACE', 'drop cargo · water · rescue winch'],
  ['C', 'chase ⇄ cockpit camera'],
  ['1–6', 'choose sortie'],
  ['P', 'pause'],
  ['R', 'restart sortie'],
  ['M', 'mute'],
];
export const PALETTE = {
  ink: '#0b1026', panel: 'rgba(8,12,32,0.72)', panelEdge: 'rgba(140,220,255,0.55)',
  amber: '#ffb347', gold: '#ffd166', cyan: '#7fe7ff', mint: '#7dffc4',
  auroraA: '#3dffb0', auroraB: '#38c8ff', auroraC: '#b07dff',
  danger: '#ff5d5d', paper: '#fff6e5',
};
