// The six EMBERWING sorties plus free flight. Each sortie is a list of
// objectives the game layer walks in order; objective kinds are ring, drop,
// fire, rescue, beacon, scoop and land. Weather, light and wind differ per
// sortie so throttle and turn discipline get tested a new way each time.

export const SORTIES = [
  {
    id: 'rings', number: 1, name: 'Ring Slalom', palette: 'day',
    brief: 'Thread eight survey rings around Emberholm. Chain them inside the combo window to multiply the score, then bring her home.',
    goal: '8 rings, then land at Emberholm',
    wind: { x: 1.5, z: 0.5, gust: 0.4 }, fuel: 100, parTime: 240,
    spawn: { x: -900, y: 300, z: 2600, heading: 0, speed: 52, throttle: 0.62, onGround: false, gearDown: false },
    objectives: [
      { kind: 'ring', x: -900, y: 300, z: 1500, r: 62, label: 'Ring 1 — over the strip' },
      { kind: 'ring', x: -350, y: 340, z: 700, r: 58, label: 'Ring 2 — harbour turn' },
      { kind: 'ring', x: 450, y: 420, z: 250, r: 58, label: 'Ring 3 — climb east' },
      { kind: 'ring', x: 1050, y: 520, z: -450, r: 55, label: 'Ring 4 — volcano shoulder' },
      { kind: 'ring', x: 700, y: 430, z: -1250, r: 55, label: 'Ring 5 — ash drift' },
      { kind: 'ring', x: -250, y: 360, z: -1050, r: 58, label: 'Ring 6 — westbound' },
      { kind: 'ring', x: -1150, y: 320, z: -250, r: 58, label: 'Ring 7 — Gullrock gate' },
      { kind: 'ring', x: -1250, y: 280, z: 800, r: 62, label: 'Ring 8 — final gate' },
      { kind: 'land', label: 'Land at Emberholm Strip 36' },
    ],
  },
  {
    id: 'cargo', number: 2, name: 'Cargo Drop', palette: 'day',
    brief: 'Three supply crates for the raft crews. Press B to release — lead the target, mind your altitude, the crate keeps your speed.',
    goal: 'Drop 3 crates on the rafts, then land',
    wind: { x: 3.5, z: -1, gust: 0.7 }, fuel: 100, parTime: 300,
    spawn: { x: -900, y: 380, z: 2400, heading: 0, speed: 50, throttle: 0.6, onGround: false, gearDown: false },
    objectives: [
      { kind: 'drop', x: 200, z: 900, r: 95, label: 'Crate 1 — fishing raft' },
      { kind: 'drop', x: 1500, z: 150, r: 90, label: 'Crate 2 — survey raft' },
      { kind: 'drop', x: 2650, z: 950, r: 90, label: 'Crate 3 — Tern Atoll raft' },
      { kind: 'land', label: 'Land at Emberholm Strip 36' },
    ],
  },
  {
    id: 'fire', number: 3, name: 'Fire Water Drop', palette: 'dusk',
    brief: 'Brush fires on the Cindervale slope. Skim the sea low and slow to scoop a bucket, climb, and press B over the flames. Three fires.',
    goal: 'Scoop water, douse 3 fires, then land',
    wind: { x: -2, z: 1.5, gust: 0.9 }, fuel: 100, parTime: 360,
    spawn: { x: 200, y: 420, z: 600, heading: 0.7, speed: 54, throttle: 0.65, onGround: false, gearDown: false },
    objectives: [
      { kind: 'fire', x: 950, y: 300, z: -1050, r: 130, label: 'Fire 1 — lower slope' },
      { kind: 'fire', x: 1250, y: 470, z: -1350, r: 125, label: 'Fire 2 — pine bench' },
      { kind: 'fire', x: 1650, y: 560, z: -1750, r: 125, label: 'Fire 3 — high ridge' },
      { kind: 'land', label: 'Land at Emberholm Strip 36' },
    ],
  },
  {
    id: 'rescue', number: 4, name: 'Storm Rescue', palette: 'storm',
    brief: 'A yacht crew is in a raft off Gullrock, firing flares into the rain. Gusts will shove you around — make a low, slow pass over the raft to winch them up, twice.',
    goal: 'Two low rescue passes, then land in the storm',
    wind: { x: 7, z: 3, gust: 2.6 }, fuel: 100, parTime: 300,
    spawn: { x: -900, y: 340, z: 2200, heading: -0.5, speed: 54, throttle: 0.66, onGround: false, gearDown: false },
    objectives: [
      { kind: 'rescue', x: -2150, z: -350, r: 120, label: 'Rescue pass 1 — winch the skipper' },
      { kind: 'rescue', x: -2400, z: -620, r: 120, label: 'Rescue pass 2 — winch the mate' },
      { kind: 'land', label: 'Land at Emberholm Strip 36' },
    ],
  },
  {
    id: 'nightmail', number: 5, name: 'Night Mail', palette: 'night',
    brief: 'The mail run after dark. Hop the four lighthouse beacons by their rotating beams, then fly the lit approach into Emberholm.',
    goal: '4 beacons, then a night landing',
    wind: { x: 1, z: -1.5, gust: 0.5 }, fuel: 100, parTime: 420,
    spawn: { x: -900, y: 420, z: 2400, heading: 0, speed: 52, throttle: 0.6, onGround: false, gearDown: false },
    objectives: [
      { kind: 'beacon', x: -2600, z: -900, r: 260, label: 'Beacon 1 — Gullrock Light' },
      { kind: 'beacon', x: 300, z: -2900, r: 260, label: 'Beacon 2 — Palmshade Light' },
      { kind: 'beacon', x: 2350, z: -2100, r: 260, label: 'Beacon 3 — Cindervale Light' },
      { kind: 'beacon', x: 2900, z: 700, r: 260, label: 'Beacon 4 — Tern Light' },
      { kind: 'land', label: 'Night landing at Emberholm' },
    ],
  },
  {
    id: 'canyon', number: 6, name: 'Canyon Landing', palette: 'dusk',
    brief: 'Medicine for the Slatefang mine, and their strip is a shelf in a canyon with a crosswind. Two gates to line you up, then put her down short.',
    goal: '2 canyon gates, land on the Slatefang shelf',
    wind: { x: 5.5, z: 0.5, gust: 1.4 }, fuel: 100, parTime: 300,
    spawn: { x: -900, y: 460, z: 2300, heading: -0.35, speed: 54, throttle: 0.64, onGround: false, gearDown: false },
    objectives: [
      { kind: 'ring', x: -1450, y: 420, z: 3300, r: 70, label: 'Gate 1 — canyon mouth' },
      { kind: 'ring', x: -1780, y: 300, z: 3150, r: 62, label: 'Gate 2 — final shelf gate' },
      { kind: 'land', canyon: true, label: 'Land on the Slatefang shelf strip' },
    ],
  },
];

export const FREE_FLIGHT = {
  id: 'free', number: 0, name: 'Free Flight', palette: 'day',
  brief: 'No manifest, no clock. The whole archipelago, a full tank, and the volcano smoking on the horizon.',
  goal: 'Fly anywhere; land when you like',
  wind: { x: 1.5, z: 0.5, gust: 0.5 }, fuel: 100, parTime: 0,
  spawn: { x: -900, y: 26, z: 1850, heading: 0, speed: 0, throttle: 0, onGround: true, gearDown: true },
  objectives: [],
};

/** Score for one objective by kind, before combo multipliers. */
export const OBJECTIVE_POINTS = {
  ring: 1000, drop: 1500, fire: 1800, rescue: 2000, beacon: 800, land: 1200,
};

/**
 * Final sortie grade from score share, hull, fuel and time.
 * Returns { grade, title } for the debrief stamp.
 */
export function gradeSortie({ objectivesDone, objectivesTotal, hull, fuel, seconds, parTime, landedGrade }) {
  const share = objectivesTotal ? objectivesDone / objectivesTotal : 1;
  let points = share * 55 + (hull / 100) * 20 + (fuel / 100) * 10;
  if (parTime > 0) points += seconds <= parTime ? 15 : Math.max(0, 15 - (seconds - parTime) / 30);
  else points += 10;
  if (landedGrade === 'S') points += 5;
  if (landedGrade === 'X') points = Math.min(points, 30);
  if (points >= 92) return { grade: 'S', title: 'Archipelago Legend', points: Math.round(points) };
  if (points >= 80) return { grade: 'A', title: 'Mail Pilot, First Class', points: Math.round(points) };
  if (points >= 65) return { grade: 'B', title: 'Steady Hand', points: Math.round(points) };
  if (points >= 45) return { grade: 'C', title: 'Brought Her Home', points: Math.round(points) };
  return { grade: 'D', title: 'The Sea Keeps the Receipt', points: Math.round(points) };
}

/** Pilot logbook in localStorage: best grade and score per sortie. */
export const LOGBOOK_KEY = 'emberwing-logbook-v1';

export function loadLogbook(storage) {
  try {
    const raw = storage?.getItem(LOGBOOK_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function recordLogbook(storage, sortieId, entry) {
  const book = loadLogbook(storage);
  const prev = book[sortieId];
  if (!prev || entry.score > prev.score) book[sortieId] = entry;
  try { storage?.setItem(LOGBOOK_KEY, JSON.stringify(book)); } catch { /* private mode */ }
  return book;
}

/** How many sorties are unlocked: finishing one opens the next. */
export function unlockedCount(logbook) {
  let n = 1;
  for (const sortie of SORTIES) {
    if (logbook[sortie.id]) n = Math.min(SORTIES.length, sortie.number + 1);
  }
  return n;
}
