# SKYFERRY — CHECKPOINT (slice 1, builder)

- Bounty: best-flight-game-20261126-0057 — "Make the best flight game", $500 top 50.
- Slice: 26 Nov 2026 ~21:43–23:15 WIB (90 min). Builder session id: `e949a8dc-77ce-4276-9414-253701d3806e`
  (also `JARVIS_SESSION_ID`; session files under `/home/hatch/agents/agent-e949a8dc-77ce-4276-9414-253701d3806e/sessions`).
- Work dir (repo root): `~/workspace/makefun/best-flight-game-20261126-0057/`
- Re-shoot script (reusable): `~/workspace/makefun/shots-skyferry.mjs`

## What was built (from scratch, no starter code copied)

SKYFERRY — island-courier flight game, three.js 0.170.0 vendored as a single
self-contained `game/vendor/three/three.module.min.js` (691,648 bytes; the
0.187.0 module build is split and imports `./three.core.js`, which would not
resolve offline — 0.170.0 was verified self-contained and renders in the
cached headless Chromium).

- `game/index.html` — page, HUD, title + end screens, import map.
- `game/src/config.js` — islands, runway/strip, 3 aircraft, 5 missions, scoring.
- `game/src/world.js` — seeded volcanic archipelago (Mount Kala crater,
  runway isle, lighthouse, clouds, sun glitter), `terrainHeight()` shared by
  mesh + flight model, runway/strip meshes, target rings, drifting boat.
- `game/src/flight.js` — arcade flight model: throttle/speed, bank turns,
  stall + nose drop, wind + gusts, fuel burn, gear, smooth/rough landing,
  water landing (amphibian), crashes, takeoff-after-landing.
- `game/src/missions.js` — 5 sorties (parcel rings, volcano photo hold,
  lost-boat search + circle, 6-ring race vs clock, low-fuel emergency),
  scoring, reputation.
- `game/src/aircraft.js` — 3 planes built from parts (prop / floats / jet),
  spinning prop, nav lights, strobe.
- `game/src/hud.js` — ALT/SPD/HDG readouts, fuel/throttle bars, live
  instruments (attitude indicator, compass + target bearing, V/S, gear/stall).
- `game/src/audio.js` — synthesised engine hum, wind, ring chimes (WebAudio).
- `game/src/main.js` — loop, chase camera, title/pause/end states, keyboard +
  mouse input, `?shot=` staging hooks for screenshots.
- `game/src/rng.js` — seeded RNG helpers.
- Root: `main.ts` (Node 22 stdlib, copies game/+screenshots/ and writes
  dossier via `vendor/makefun-game.ts`, copied UNCHANGED from the kit),
  `serve.ts`, `LICENSE` (MIT + SPDX), `README.md`, `shots.json`.
- Screenshots (1280x800 JPEG, each ≤256 KiB, real renders of the game):
  `01-cover.jpg` (parcel flight, ring + runway ahead, full HUD),
  `02-title.jpg` (mission/aircraft select), `03-race.jpg` (Swift Dart ring
  race), `04-landed.jpg` (mission complete on the runway).

## Play-test results (Playwright + cached Chromium, headless SwiftShader)

- 0 console errors, 0 page errors, 0 external requests (55 requests, all
  localhost). The only earlier 404s were favicon — fixed with a `data:` icon.
- Title → Enter → fly: HUD live (ALT/SPD/HDG update). Turn: ArrowLeft 4 s →
  bank −0.94, heading 000 → 354 (correct left turn; an earlier sign bug in
  the turn rate was found and fixed).
- Pause (P) / resume / restart (R) work. Mission select via click works.
- Ring pass: verified by staging the plane into ring 1 → score 0 → 100.
  (A 40 s free-flight ring test scored 0 only because headless SwiftShader
  runs ~5 fps with dt clamped to 0.05, so ~10 s of sim time passed and the
  plane had not reached the ring yet — not a game bug.)
- Crash: plane placed in the volcano slope → state `ended`, end screen
  "CRASHED". Landing: gentle approach onto the runway → `ground=true`,
  then W throttle → takeoff again (`ground=false`). Both verified.
- `main.ts` run twice (`MAKEFUN_OUTPUT_DIR=out` / `out2`): `diff -r` identical
  → deterministic. Dossier 521,953 bytes; three.js listed as vendored.
  (Node prints a harmless "module type not specified" warning on main.ts.)

## Fixes made during the slice (revisions — thinking_revised)

1. Turn-rate sign (bank right turned left).
2. Runway/strip heading math unified (heading 90° = east–west along X) in
   both the mesh and the landing check.
3. Terrain flattened under runways (ripples poked through the asphalt).
4. Hangar roof rebuilt as sloped slabs (half-cylinder floated).
5. Clouds changed to warm basic material (Lambert shaded them dark).
6. HUD hidden on the title screen; title card compacted.
7. Power-off sink added (throttle < 50% sinks, so landing is achievable).
8. Takeoff-after-landing added (an early landing no longer strands the plane).
9. Landed screenshot staged with a proper camera + shifted end card.

## Files changed (all new, in the work dir)

LICENSE, README.md, main.ts, serve.ts, shots.json,
game/index.html, game/src/{rng,config,world,aircraft,flight,missions,hud,audio,main}.js,
game/vendor/three/{three.module.min.js,LICENSE},
screenshots/{01-cover,02-title,03-race,04-landed}.jpg

## Done vs remaining

DONE: full playable game (5 missions, 3 aircraft), all screenshots, local
verify (determinism + dossier), play-test incl. ring/crash/land/takeoff/pause.
REMAINING (parent): create public GitHub repo
`permanaraya26-hash/best-flight-game-20261126-0057` (created after the
2026-11-26 07:57 WIB opening), add `.makefun/owner.json`
`{"wallet": "BAvym7Fsk8ng4TwKGyj5ZWKog1jkKu3yBTi2F1KPnWAS"}`, README badges +
repo About, push, bundle this session's transcript (session id above),
`makefun check`, then signed submit before the round-2 blind cutoff
07:57 WIB Thu 27 Nov 2026 (deadline 07:57 WIB Fri 28 Nov 2026).

## Known limits / notes for the parent

- Headless SwiftShader runs ~5 fps, so sim time lags real time ~4–5× in
  play-tests; on a real desktop Chrome the game runs at full frame rate.
- The landed screenshot (04) shows the plane only partly (behind the end
  card, lower centre) — the cover (01) is the strong one; acceptable as-is.
- The photo mission and the search mission's boat-circle were verified in
  code only, not flown end-to-end in the browser (same ring/landing paths
  as the verified ones). The emergency mission's fuel math was checked by
  hand (22% ≈ 120 s glide vs ~72 s to the strip).
- `window.__skyferryDebug` is a one-line test hook in main.js, inert unless
  called; harmless to ship, remove only if the parent prefers.
