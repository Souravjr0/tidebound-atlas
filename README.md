# TIDEBOUND ATLAS — chart a living island on foot, by sloop and by wing: 12 landmarks, 6 chapters, 18 tide shards, 3 beacons, 1 festival

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/Souravjr0/tidebound-atlas/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/Souravjr0/tidebound-atlas/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Tidebound Atlas** is a complete 3D open-world game in the browser: one
living, procedural island — Aurelia — crossed three ways in third person —
on foot, under sail in the sloop *Paper Moon*, and by wing, gliding
from the high places on a striped hang-glider. It is built for make.fun's
["Make the best open world game" bounty](https://make.fun/bounty/best-open-world-game-20261224-0000),
$175 in USDC, and it plays offline from static files with no network
requests and no external assets beyond the vendored three.js build.

## The island

- A seeded procedural heightfield island: harbour town, striped lighthouse
  with a rotating beam, windmill of bells, emberwood, mirror lake, standing
  stones, observatory, farm, snow-capped summit and a sail-only islet —
  the same island on every visit, painted in varied biome colour.
- A full day-night cycle with golden hour, lamp-lit windows, stars and
  moon, and weather: clear skies, drifting cloud, harbour rain, sea fog.
- Animated shader sea, instanced pine and round-tree forests, palms,
  flower meadows, birds, fireflies, ambient sailboats and a festival of
  fireworks. Ten named islanders wander, talk and remember the crossing.
- Synthesized WebAudio throughout: surf, rain, a slow shore pad, birdsong,
  bells, footsteps and fanfares. No audio files.

## The game

Six chapters — a keeper's chart, five tide shards, a timed parcel run
across the island, three beacons to light, a six-buoy sailing race, and
the Festival of Returning Tides — plus 18 tide shards, 12 shells, 12
discoverable landmarks with lore, 12 achievements, score and completion
percentage, and progress saved in the browser.

Walk, sprint and jump with **WASD / Shift / Space** — hold **Space**
while falling to open your wing and glide — drag the mouse to orbit the
camera, board the sloop *Paper Moon* with **E** and sail her with
momentum and steering. Every task is priced three ways in the route
card (on foot / by sloop / by wing, with times), the compass strip
names the landmarks around you with distances, and the gold route and
objective beam lead the way,
open the full named chart with **M** (click it to set a route), read the
journal with **J**, raise a lantern with **F**, and pause with **P** for
sound, quality, reduced-motion and large-text settings.

## Source layout

- `game/js/rng.js` — deterministic RNG, value noise/fbm, easing, colour ramps
- `game/js/terrain.js` — seeded heightfield, biomes, paths, landmarks, people
- `game/js/builders.js` — clock-tower village, domed harbour houses, bunting,
  fountain square, lighthouse, windmill, forests, islanders, sloop, labels
- `game/js/sky.js` — sky dome, shader sea, day-night grade, weather, fireworks
- `game/js/audio.js` — synthesized ambience, music and effects
- `game/js/hud.js` — minimap and full chart painted from the heightfield
- `game/js/main.js` — state, movement, sailing and wing-gliding, quest chain,
  dialogue, compass strip, route card, stat chips, persistence, self-test
- `game/vendor/three.min.js` — vendored three.js (MIT), the only library
- `main.ts` — hand-in entry point; copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with `vendor/makefun-game.ts`

## Run it

```sh
node main.ts
```

That hands the entry in (writing `game/`, `screenshots/` and `dossier.json`
to `/output`, or to `$MAKEFUN_OUTPUT_DIR` when set). To play, open
`game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=efvebqp4&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
