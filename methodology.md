# EMBERWING: Aurora Mail — methodology

## Design intent
Round 2 is a measured iteration on round 1's EMBERWING (volcanic archipelago
mail/rescue flight, 6 sorties, chase + cockpit, stall/fuel/damage, landing
grades). Neighbouring entries that ranked above it sold three things:
aurora/dusk/evening-sky spectacle, quantified scale in the title
(islands/rings/routes counts), and a carrier deck. Screenshot legibility
beat feature-list density. So round 2 keeps the core theme and mechanics
and rebuilds the first impression:

1. **Screenshot legibility first** — big HUD type (34px objective banner,
   46px speed/altitude), strong contrast panels, gold target ring with a
   light pillar and distance marker, plane large in frame with banking,
   prop blur, nav lights and an ember trail.
2. **Sky spectacle** — four animated aurora curtain ribbons with parallax,
   dusk gradient, twinkling stars, big low sun (crescent moon at night),
   sun-glitter sea with aurora sheen, volumetric-feel cloud puffs, islands
   with lit villages and sweeping lighthouse beams, volcano lava glow,
   rivers and a drifting smoke plume, bird flocks.
3. **Quantified world** — 18 islands, 72 rings (6 routes × 12), 6 sorties,
   3 airfields + 1 carrier deck with arrestor landing; counts on the title
   screen, README and submission title.
4. **Mission depth** — per-sortie briefing card, par times, S/A/B/C medals,
   ring combo chains, wind gusts on the HUD, cargo/fire aiming reticle with
   predicted splash marker, sea-scoop refill, rescue winch hold.
5. **Cockpit** — readable round gauges (speed/altitude/climb/fuel),
   warning lamps (STALL/FUEL/HULL/GEAR), gunsight reticle, horizon ladder.
6. **Sound** — WebAudio synth only: engine hum tied to throttle, ring
   chime, stall beep, splash noise; starts on first input, M mutes.

## Architecture
Static files under `game/`, no build step, no network, no assets — every
pixel is vector-drawn on one canvas. ES modules split by concern:
`random` (seeded RNG), `config`, `world` (18 islands / 72 rings / carrier),
`missions` (6 sorties + objectives + medals), `sim` (pure flight model +
state machine, shared by browser and self-test), `sky`, `render`
(pseudo-3D projection + painter's order), `plane` (chase + cockpit),
`hud`, `screens` (title/briefing/debrief), `input`, `audio`, `shots`
(deterministic `?shot=` staging), `main`.

The world is derived from a seed (`?seed=`, default 7) with mulberry32, so
players, screenshots and tests all see the same archipelago. Screenshot
scenes stage the aircraft deterministically and advance the sim by fixed
steps; captures are real headless-Chromium renders at 1280×720.

## Flight model
Arcade-but-honest: throttle/thrust vs quadratic drag and gravity along the
flight path, bank-to-turn, stall below 34 m/s with nose-drop and warning,
fuel burn, hull damage on hard arrivals, wind base + gusts pushing the
aircraft and drifting drops, ballistic cargo with a predicted splash
marker, landing grades from sink rate / speed / centreline offset.

## Verification
- `node tools/selftest.mjs` — logic tests over world counts, determinism,
  terrain, landing surfaces, ring/drop/rescue/landing objectives, stall,
  medals, drop prediction (≥15 checks).
- `MAKEFUN_OUTPUT_DIR=/tmp/flight-r2-out node main.ts` run twice —
  byte-identical `dossier.json`.
- Headless Chromium: 4 screenshots inspected visually; console-error check
  and simulated keys on the served game.
