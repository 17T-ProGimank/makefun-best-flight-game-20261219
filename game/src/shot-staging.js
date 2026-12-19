// Deterministic screenshot staging. ?shot=flight|cockpit|missions|debrief
// freezes a richly staged frame — mid-sortie, combo running, objective card
// and minimap populated — so the dossier screenshots are real renders of
// the game at its best, identical on every run with the same seed.

/** Parse ?shot=...&seed=... from the query string. */
export function parseShotRequest(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot) return null;
  return { shot, seed: Number(params.get('seed') ?? 1) || 1 };
}

/**
 * Stage one screenshot scene on the game object. helpers carries the
 * constructors main.js owns (startSortie, createAircraft, burstParticles)
 * so this module stays free of import cycles.
 */
export function applyShotStaging(game, request, helpers) {
  const { startSortie, createAircraft, burstParticles } = helpers;
  game.time = 42.35;                       // fixed clock: lights, plume, sea
  if (request.shot === 'flight' || request.shot === 'cockpit') {
    stageFlightShot(game, startSortie, createAircraft, burstParticles);
    game.view = request.shot === 'cockpit' ? 'cockpit' : 'chase';
  } else if (request.shot === 'missions') {
    game.screen = 'missions';
    game.selected = 2;                     // Fire Water Drop highlighted
    game.unlocked = 4;
    game.logbook = {
      rings: { score: 9840, grade: 'A', date: '2026-12-19' },
      cargo: { score: 7210, grade: 'B', date: '2026-12-19' },
    };
  } else if (request.shot === 'debrief') {
    stageDebriefShot(game, startSortie, createAircraft);
  } else if (request.shot === 'title') {
    game.screen = 'title';
    game.logbook = { rings: { score: 9840, grade: 'A', date: '2026-12-19' } };
  }
}

/**
 * Cover shot: banking toward the volcano shoulder ring at dusk-lit day,
 * combo ×3 running, vapour off the wingtips, harbour and strip behind.
 */
function stageFlightShot(game, startSortie, createAircraft, burstParticles) {
  startSortie(0);                          // Ring Slalom, day palette
  // Reposition: south-west of the volcano, heading north-east at ring 4.
  game.plane = createAircraft({
    x: -420, y: 438, z: 1320, heading: 0.58, pitch: 0.045, bank: 0.38,
    speed: 56, throttle: 0.74, rpm: 0.82, flaps: 0, gearDown: false,
    fuel: 76, hull: 96, onGround: false,
  });
  // Ring 4 ahead and above the nose so it frames over the aircraft,
  // ring 5 beyond it, three already banked. Volcano dead ahead.
  const fx = Math.sin(0.58), fz = -Math.cos(0.58);
  const ringAhead = {
    kind: 'ring',
    x: game.plane.x + fx * 760, y: 528, z: game.plane.z + fz * 760,
    r: 58, label: 'Ring 4 — volcano shoulder',
  };
  const ringNext = {
    kind: 'ring',
    x: game.plane.x + fx * 1750, y: 470, z: game.plane.z + fz * 1750,
    r: 55, label: 'Ring 5 — ash drift',
  };
  game.sortie = {
    ...game.sortie,
    objectives: [
      { kind: 'ring', x: -900, y: 300, z: 1500, r: 62, label: 'Ring 1 — over the strip' },
      { kind: 'ring', x: -350, y: 340, z: 700, r: 58, label: 'Ring 2 — harbour turn' },
      { kind: 'ring', x: 450, y: 420, z: 250, r: 58, label: 'Ring 3 — climb east' },
      ringAhead, ringNext,
      { kind: 'ring', x: -250, y: 360, z: -1050, r: 58, label: 'Ring 6 — westbound' },
      { kind: 'ring', x: -1150, y: 320, z: -250, r: 58, label: 'Ring 7 — Gullrock gate' },
      { kind: 'ring', x: -1250, y: 280, z: 800, r: 62, label: 'Ring 8 — final gate' },
      { kind: 'land', label: 'Land at Emberholm Strip 36' },
    ],
  };
  game.objectiveIndex = 3;
  game.objectivesDone = 3;
  game.score = 12400;
  game.combo = 3;
  game.comboUntil = game.time + 9.5;
  game.sortieTime = 96;
  game.message = '';
  game.messageUntil = 0;
  game.terrainWarning = false;
  // Exhaust puffs and a sparkle burst at the last ring for life.
  for (let i = 0; i < 9; i++) {
    game.puffs.push({
      x: game.plane.x - fx * (8 + i * 7) + (i % 3 - 1) * 2.4,
      y: game.plane.y - 1.5 + i * 0.8,
      z: game.plane.z - fz * (8 + i * 7),
      size: 1.8 + i * 0.85, alpha: 0.3 - i * 0.028, life: 1,
    });
  }
  burstParticles(game.plane.x - fx * 120, game.plane.y + 6, game.plane.z - fz * 120, '#ffd23f', 26, 18);
  game.trace = syntheticTrace();
}

/** Debrief shot: an S-grade ring slalom with a full recorder trace. */
function stageDebriefShot(game, startSortie, createAircraft) {
  startSortie(0);
  game.plane = createAircraft({
    x: -900, y: 28.2, z: 1420, heading: 0, pitch: 0, bank: 0,
    speed: 0, throttle: 0, rpm: 0.25, gearDown: true, flaps: 1,
    fuel: 61, hull: 97, onGround: true,
  });
  game.view = 'chase';
  game.objectivesDone = 9;
  game.objectiveIndex = 9;
  game.score = 16776;
  game.sortieTime = 214;
  game.debrief = {
    sortieName: 'Ring Slalom',
    headline: 'Manifest complete. The archipelago sends its thanks.',
    grade: 'S',
    gradeTitle: 'Archipelago Legend',
    score: 16776,
    hasNext: true,
    landingLine: 'Silk landing — the mail never rattled · sink 0.8 m/s · 54 kt · Emberholm Strip 36',
    trace: syntheticTrace(),
    rows: [
      ['Objectives 9/9', '9,200'],
      ['Combo bonus', '5,500', '#ffd23f'],
      ['Accuracy bonus', '0'],
      ['Landing S', '900'],
      ['Hull 97% bonus', '776'],
      ['Fuel 61% bonus', '244'],
      ['Time 3:34 (par 4:00)', '156'],
    ],
  };
  game.screen = 'debrief';
}

/** A believable altitude/speed trace: climb, slalom undulations, descent. */
export function syntheticTrace() {
  const trace = [];
  for (let i = 0; i < 220; i++) {
    const t = i / 219;
    const alt = 300
      + Math.sin(t * Math.PI) * 260
      + Math.sin(t * 22) * 46 * Math.sin(t * Math.PI)
      - Math.max(0, t - 0.88) * 2400;
    const spd = 52 + Math.sin(t * 17 + 1) * 9 - Math.max(0, t - 0.9) * 260;
    trace.push({ alt: Math.max(26, alt), spd: Math.max(0, spd) });
  }
  return trace;
}
