// Six sorties + free flight. Each sortie is a chain of objectives:
// ring gates, cargo/water drops, a rescue hover, and a graded landing.
// Par times and medal thresholds make every sortie replayable.
export const SORTIES = [
  {
    id: 1, name: 'Aurora Slalom', tag: '12 rings over the Emberfall road',
    brief: 'Thread all 12 rings of Route 1 under the aurora. Chain rings without a miss to build your combo multiplier, then put her down at any airfield.',
    kind: 'rings', route: 0, par: 150, wind: 2, sky: 'dusk',
    start: { x: -1500, z: -600, y: 420, heading: 0.9 },
  },
  {
    id: 2, name: 'Lantern Post', tag: 'Cargo drops to 4 lit villages',
    brief: 'Four villages are waiting on mail and medicine. Line up the amber splash marker inside each glowing drop zone and press SPACE. Closer to the beacon, more points.',
    kind: 'cargo', drops: 4, par: 210, wind: 4, sky: 'dusk',
    start: { x: -2200, z: 400, y: 520, heading: 1.2 },
  },
  {
    id: 3, name: 'Emberfall Fireline', tag: 'Water drops on the lava flank',
    brief: 'Brush fires are crawling down Mount Emberfall. Scoop low over the sea to refill, then douse 3 fire fronts before they reach the village lights.',
    kind: 'fire', drops: 3, par: 200, wind: 5, sky: 'ember',
    start: { x: -600, z: 900, y: 560, heading: 0.55 },
  },
  {
    id: 4, name: 'Storm Rescue', tag: 'Winch a crew off a sinking trawler',
    brief: 'A trawler is going down in a gust front. Fly the rings to her, slow to a hover over the deck flare, and hold SPACE to winch the crew up. Watch the gusts.',
    kind: 'rescue', route: 3, par: 190, wind: 11, sky: 'storm',
    start: { x: 1800, z: -1800, y: 480, heading: -0.7 },
  },
  {
    id: 5, name: 'Night Mail', tag: 'Aurora route, full dark, 12 rings',
    brief: 'The classic: full dark, aurora overhead, village lights below. Fly Route 5 clean — at night the rings are your only road signs.',
    kind: 'rings', route: 4, par: 160, wind: 3, sky: 'night',
    start: { x: -1200, z: -2200, y: 460, heading: 0.35 },
  },
  {
    id: 6, name: 'Carrier Trap', tag: 'Arrestor landing on CSV Aurora',
    brief: 'Bring the mail home to the carrier. Fly the approach rings, catch the deck centreline, and trap the wire. Touchdown grade decides your medal.',
    kind: 'carrier', route: 5, par: 170, wind: 6, sky: 'dusk',
    start: { x: -4200, z: -4800, y: 420, heading: 0.65 },
  },
];

export const FREE_FLIGHT = {
  id: 0, name: 'Free Flight', tag: '18 islands · 72 rings · no clock',
  brief: 'The whole archipelago, no objectives. Chase the aurora, buzz the volcano, trap the carrier — the sky is yours.',
  kind: 'free', par: 0, wind: 3, sky: 'dusk',
  start: { x: -1800, z: -900, y: 500, heading: 0.8 },
};

export function sortieById(id) {
  return SORTIES.find((s) => s.id === id) || FREE_FLIGHT;
}

// Objective chain for a sortie, resolved against the built world.
export function buildObjectives(sortie, world) {
  const objs = [];
  if (sortie.kind === 'rings' || sortie.kind === 'rescue' || sortie.kind === 'carrier') {
    const route = world.rings.filter((r) => r.route === sortie.route);
    const take = sortie.kind === 'rings' ? route : route.slice(0, 6);
    for (const ring of take) objs.push({ type: 'ring', ring, label: `Ring ${ring.index + 1}` });
  }
  if (sortie.kind === 'cargo') {
    const targets = world.islands.filter((i) => !i.volcano && i.village > 14).slice(0, sortie.drops);
    for (const isl of targets) {
      // Shore villages, not the island peak: reachable, visible, landable.
      const a = isl.id * 2.399; // golden-angle spread around the coast
      objs.push({
        type: 'drop',
        x: isl.x + Math.cos(a) * isl.r * 0.58,
        z: isl.z + Math.sin(a) * isl.r * 0.58,
        y: isl.h * 0.16, r: 150, label: `Drop · ${isl.name}`,
      });
    }
  }
  if (sortie.kind === 'fire') {
    const v = world.islands[0];
    for (let i = 0; i < sortie.drops; i++) {
      const a = 0.7 + i * 0.85;
      objs.push({
        type: 'drop', fire: true,
        x: v.x + Math.cos(a) * v.r * 0.52, z: v.z + Math.sin(a) * v.r * 0.52,
        y: v.h * 0.34, r: 170, label: `Fire front ${i + 1}`,
      });
    }
  }
  if (sortie.kind === 'rescue') {
    objs.push({ type: 'rescue', x: -900, z: 1500, y: 60, r: 120, label: 'Trawler · hold SPACE' });
  }
  if (sortie.kind === 'carrier') {
    const c = world.carrier;
    objs.push({ type: 'land', carrier: true, x: c.x, z: c.z, y: c.y, r: 200, label: 'Trap the wire · CSV Aurora' });
  } else if (sortie.kind !== 'free') {
    const f = world.airfields[0];
    objs.push({ type: 'land', x: f.x, z: f.z, y: f.y, r: 320, label: `Land · ${f.name}` });
  }
  return objs;
}

export function medalFor(score, par, time, landedGrade) {
  if (score <= 0) return '—';
  let pts = score;
  if (par > 0 && time > 0) pts += Math.max(0, (par - time)) * 12;
  if (landedGrade === 'S') pts += 600; else if (landedGrade === 'A') pts += 350;
  if (pts >= 5200) return 'S';
  if (pts >= 3800) return 'A';
  if (pts >= 2400) return 'B';
  return 'C';
}
