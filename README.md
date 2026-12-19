# EMBERWING — Volcanic Archipelago Mail & Rescue Flying: 6 Sorties (Ring Slalom, Cargo Drops, Fire Water, Storm Rescue, Night Mail, Canyon Landing), Chase + Cockpit Views, Stall/Fuel/Damage Flight Model, Dense HUD with Minimap

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/17T-ProGimank/makefun-best-flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/17T-ProGimank/makefun-best-flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

You fly **Ember**, a high-wing mail plane on floats, out of Emberholm Strip in the Cinder Archipelago — eight islands, a smoking volcano, and a manifest that never gets shorter. A pseudo-3D projected world on canvas 2D: island heightfield terrain with beaches and green slopes, a lava-glowing volcano cone with a drifting smoke plume, harbour towns, palm trees, layered clouds, sun glitter on the sea, gulls, and day / dusk / storm / night palettes per sortie.

## The six sorties

1. **Ring Slalom** — thread eight survey rings; chain them inside the combo window to multiply the score.
2. **Cargo Drop** — drop supply crates on target rafts (B). Crates keep your speed: lead the target.
3. **Fire Water Drop** — skim the sea to scoop a bucket, climb the volcano slope, douse three brush fires at dusk.
4. **Storm Rescue** — find the flare, make two low slow winch passes in gusts and rain, land in the storm.
5. **Night Mail** — hop four lighthouse beacons by their rotating beams, then fly the lit approach home.
6. **Canyon Landing** — two gates into the Slatefang shelf strip, crosswind, short field.

Plus **Free Flight** from a parked start. Campaign progression with unlocks, S/A/B/C grades, a pilot logbook in localStorage, and a debrief screen with a flight-recorder altitude/speed graph and full score breakdown.

## The aircraft

- Flight model with throttle discipline, pitch trading speed for altitude, banked turns, rudder coordination, **stall with buffet and nose drop**, flaps, gear, wind gusts, fuel burn by throttle, hull damage (terrain strike, hard landing, overspeed), crash and splash states, and **landing grading** on sink rate, bank and speed.
- **Chase view** with a detailed vector aircraft: spinning prop blur, canopy glint, floats, blinking nav lights, exhaust puffs, wingtip vapour in hard turns, terrain shadow.
- **Cockpit view (C)** with a lit six-pack — airspeed, artificial horizon, altimeter, turn coordinator, compass, vertical speed — plus fuel/RPM/hull/water dials, warning lamps and a moving yoke.
- **Dense HUD**: airspeed and altitude tapes, heading compass strip, mini horizon, throttle/fuel/hull bars, vertical speed, mission objective card with distance and bearing arrow, archipelago minimap, warning lamps (STALL / GEAR / FUEL / TERRAIN), score and combo.
- WebAudio synth throughout: engine hum by RPM, wind by airspeed, ring chimes, warning beeper, splashes, success sting. M mutes.

## Controls

| Key | Action |
|---|---|
| ↑ / ↓ | Push / pull the stick (nose down / up) |
| ← → or A / D | Bank left / right |
| W / S (Shift / Ctrl) | Throttle up / down |
| 9 / 0 | Full throttle / chop throttle |
| Q / E | Rudder |
| F | Flaps |
| G | Landing gear |
| B | Drop crate / release water bucket |
| C | Chase view ⇄ cockpit view |
| Mouse hold | Steer with the mouse |
| P / Esc | Pause |
| R | Restart sortie |
| M | Mute |
| H | Help overlay |

## Run it

Static files, no build step, no network. Serve the `game/` folder with any static server:

```sh
node serve.ts          # http://localhost:8080
```

Hand-in program (copies `game/` + `screenshots/` to `/output` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Headless flight-model self-test:

```sh
node tools/selftest.mjs
```

Screenshot staging is deterministic: `?shot=flight&seed=1`, `?shot=cockpit&seed=1`, `?shot=missions&seed=1`, `?shot=debrief&seed=1` (see `shots.json`).

## Source layout

Single-job ES modules under `game/src/`: `config`, `rng`, `terrain-data` (island heightfield), `flight-model`, `missions`, `input-controls`, `audio-synth`, `projection` (chase camera), `render-sky`, `render-terrain`, `render-plane`, `render-cockpit`, `hud-panels`, `screens`, `shot-staging`, `main`. No libraries; hand-rolled canvas 2D rendering.

<sub>Entered on [make.fun](https://make.fun/?ref=m4psg5rh&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
