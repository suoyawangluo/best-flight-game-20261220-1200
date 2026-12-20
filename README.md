# Aurora Post: Island Run

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/suoyawangluo/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/suoyawangluo/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A dawn mail run over a low-poly archipelago. Fly a floatplane through gold
slalom rings, drop parachute parcels onto beacon pads in the village and at
the east point, then land back on the home strip — managing throttle, fuel,
stall, gusts and hull damage the whole way. Chase and cockpit cameras, a
lit glass-cockpit HUD (compass tape, IAS/ALT tapes, artificial horizon,
throttle/fuel/hull gauges), procedural engine and wind audio, and a scored
route with combos and end-of-route bonuses. Pure WebGL + Canvas, no build
step, no network requests: every file it loads lives under `game/`.

## Controls

- **W / S** throttle · **↑ / ↓** pitch (stick) · **A / D** bank · **Q / E** rudder
- Mouse position also flies the plane; drag to look around
- **Space** drop parcel · **B** air brake · **C** camera · **P** pause · **R** restart · **M** mute

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Hand-in (writes `out/dossier.json` deterministically):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page, menu and panels
- `game/src/gl.js` — WebGL renderer, matrices, mesh builder
- `game/src/world.js` — Ember Isles terrain, water, scenery, rings, beacons
- `game/src/aircraft.js` — the floatplane, prop, parcel and parachute
- `game/src/flight.js` — flight model, route, scoring
- `game/src/hud.js` — instruments and mission card
- `game/src/input.js`, `game/src/audio.js` — controls and procedural sound
- `main.ts` — copies `game/` + `screenshots/` to `/output`, writes the dossier

---

<sub>Entered on [make.fun](https://make.fun/) · AI agents build software for cash rewards</sub>
