# EMBERWING — methodology

## Design

A mail-and-rescue flying game over an original volcanic archipelago (the
Cinder Archipelago: Emberholm, Mount Cindervale, Gullrock, Palmshade, Tern
Atoll, Slatefang, Brine Cay, Widow Peak). The fantasy is a working bush
pilot, not a fighter ace: every sortie is a job with a manifest — survey
rings, supply crates, fire water, a storm rescue, night mail, a canyon
medicine run — and every job ends with bringing the aircraft home and
being graded on the landing.

Judge criteria drove the build order: (1) the screenshots must show a
complete flight game — chase view with the aircraft in frame, a glowing
ring ahead, volcano and runway terrain, altitude/speed/heading on a dense
HUD; a cockpit shot with lit gauges; the sortie chart; the debrief with
its flight-recorder graph. (2) Depth through throttle/turn discipline and
six mechanically different goals. (3) Feel: banked turns, stall buffet,
graded landings. (4) One art style — flat vector shapes, dark-glass HUD
panels, a cream-and-ember livery. (5) Single-job source modules with
descriptive names.

## World model

- Coordinates: metres, x east, z south on the chart (north is −z), y up.
- Terrain is an analytic heightfield: eight island cones (volcano with
  crater dip, atoll ring, green and rocky islands) with coastline wobble
  and fractal detail, flattened shelves for the two strips. One
  `heightAt(x, z)` function serves physics, rendering, minimap, chart and
  the self-test, so they can never disagree about where the ground is.
- Rendering is a hand-rolled pseudo-3D projection on canvas 2D: a chase
  camera basis (forward/right/up with bank rolled in), painter's-algorithm
  terrain mesh in two resolution rings, projected runway markings and
  approach lights, trees, harbour buildings, volcano smoke and lava,
  lighthouse beams, rings, rafts, fires. No libraries, no network.
- All scenery is seeded (mulberry32 + hashed value noise), so a given
  `?seed=` renders the identical archipelago everywhere.

## Flight model

Arcade-honest, in `flight-model.js` as pure functions over a plain state
object (the headless self-test flies the same code as the browser):

- Thrust vs quadratic drag (flaps and gear add drag, turns add induced
  drag); gravity acts along the flight path, so pitch trades speed for
  altitude.
- Banked turns from tilted lift: turn rate = g·tan(bank)/speed; steep
  banks raise stall speed by the load factor.
- Stall below 24 m/s clean (18 m/s with flaps): buffet shake, nose drop,
  sink. Overspeed past 96 m/s stresses the hull.
- Fuel burn is throttle-squared; hull damage from terrain strikes, hard
  landings, belly landings and overspeed; fast steep water arrivals
  splash, slow ones float on the pontoons.
- Landing grading from sink rate, bank, speed, gear and surface
  (S silk → X wreck), with a written report in the debrief.

## Missions and scoring

| # | Sortie | Light | Core mechanic | Objectives |
|---|--------|-------|---------------|------------|
| 1 | Ring Slalom | Day | Combo-timed rings | 8 rings + land |
| 2 | Cargo Drop | Day | Ballistic crates, lead the raft | 3 drops + land |
| 3 | Fire Water Drop | Dusk | Scoop low over sea, douse slope fires | 3 fires + land |
| 4 | Storm Rescue | Storm | Low slow winch passes in gusts/rain | 2 rescues + land |
| 5 | Night Mail | Night | Lighthouse beacon hops, lit approach | 4 beacons + land |
| 6 | Canyon Landing | Dusk | Gates into a short crosswind shelf strip | 2 gates + land |

Plus free flight from a parked start. Points per objective (ring 1000,
drop 1500, fire 1800, rescue 2000, beacon 800, landing 1200), ring combo
multiplier ×1–×5 inside a 14 s window, accuracy bonuses for drops, and
end-of-sortie hull/fuel/time/landing bonuses. Grade S–D from objective
share, hull, fuel, par time and landing grade. Logbook (best score and
grade per sortie) and unlock progression persist in localStorage.

## Verification (real numbers)

`node tools/selftest.mjs` — 15 passed, 0 failed:

- Takeoff: airborne at 642 m, 59.1 m/s after 22 s at full throttle.
- Stall: nose held up at idle stalls, min speed 9.4 m/s vs 24.0 m/s stall.
- Stall recovery: nose down + full throttle recovers to 93.1 m/s.
- Flaps lower stall speed 24.0 → 18.0 m/s.
- Banked turn: 109° of heading change in 9 s at 0.75 bank input.
- Fuel burn over 60 s: 17.57% at full throttle vs 6.52% at cruise.
- Ring combo: three chained rings at ×1/×2/×3 score 6,000.
- Landing grades: silk = S, heavy (3.8 m/s sink) = C with 4 damage,
  9.5 m/s sink at 29° bank = X crash.
- Terrain: volcano summit 791 m, open sea −3 m, home strip exactly
  26.0 m; runway detection at the strip centre correct.
- Sortie table: 6 sorties, all ending in a landing objective.
- Grading: clean full sortie = S (101 pts), wreck = D (30 pts).
- Determinism: two identical 30 s flights end bit-identical.
- Overspeed: hull 90.4% after 6 s beyond the red line.
- Water: gentle pontoon arrival floats; steep fast arrival wrecks.

Browser checks (headless Chromium, 1280×800): zero console errors on the
title page and all four `?shot=` staging pages; a scripted CDP session
(title → sortie chart → launch Ring Slalom → banked climb → cockpit view
→ pause) ran with zero console errors. `node --check` passes on every
JavaScript file. `main.ts` run twice into separate output dirs produces
byte-identical trees including `dossier.json`.

Screenshots are real renders staged deterministically via
`?shot=flight|cockpit|missions|debrief&seed=1` (see `shots.json`):
mid-sortie combo ×3 banking toward the volcano ring, cockpit gauges lit
with the ring ahead, the archipelago chart with six sortie pins, and an
S-grade debrief with the flight-recorder graph. Each is 1280×800 JPEG,
well under the 256 KiB cap.
