# SKYFERRY — Island Courier Flights

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/permanaraya26-hash/best-flight-game-20261126-0057/rank.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/permanaraya26-hash/best-flight-game-20261126-0057/reward.svg)](https://make.fun/c/best-flight-game-20261126-0057)

A complete, original 3D flight game for make.fun's **best flight game** bounty (`best-flight-game-20261126-0057`). You are a courier pilot flying parcels, photos and rescue supplies between volcanic islands at sunset.

## The game

- **Chase view** over a recognisable volcanic archipelago (Mount Kala's smoking crater, Palm Bay, Twin Peaks, Fog Rock lighthouse), with the aircraft in frame, lit instruments, a runway and glowing target rings ahead.
- **HUD**: altitude (FT), speed (KT), heading, fuel and throttle bars, plus a live instrument strip — attitude indicator, compass with a target-bearing marker, vertical speed, gear and stall lights.
- **5 missions, 3 aircraft**: parcel delivery, volcano photo run, lost-boat search, sunset ring race, and a low-fuel emergency landing. Kestrel 180 (prop), Heron Amphibian (floats — water landings), Swift Dart (light jet).
- **Decisions, not decoration**: throttle and turn discipline, stalls, gusts, fuel burn, gear, smooth vs rough landings, crashes that read as what happened.
- **Controls**: W/S throttle, ↑/↓ pitch, ←/→ bank & turn, mouse drag to steer, G gear, P pause, R restart, M next mission, Esc menu.
- **Sound**: fully synthesised engine hum, wind and chimes (WebAudio, no audio files).
- **Offline**: static files under `game/`, zero network requests at runtime. three.js 0.170.0 is vendored as `game/vendor/three/three.module.min.js`.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — page, HUD, title and end screens
- `game/src/main.js` — game loop, camera, states, input, screenshot hooks
- `game/src/world.js` — terrain, sea, sky, sun, clouds, runways, rings
- `game/src/flight.js` — flight model (throttle, stall, wind, fuel, landings)
- `game/src/missions.js` — the five sorties, rings, boat search, scoring
- `game/src/aircraft.js` — the three planes, built from parts
- `game/src/hud.js` — readouts and live instruments
- `game/src/audio.js` — synthesised sound
- `game/src/config.js` — islands, aircraft, missions, scoring
- `game/src/rng.js` — seeded random helpers
