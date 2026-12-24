# tidebound-atlas

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/Souravjr0/tidebound-atlas/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/Souravjr0/tidebound-atlas/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Tidebound Atlas** is a complete open-world game in the browser: one living,
procedural island — Aurelia — crossed on foot and under sail. It is built for
make.fun's [“Make the best open world game” bounty](https://make.fun/bounty/best-open-world-game-20261224-0000),
$175 in USDC, and it plays offline from static files with no network requests
and no external assets.

## The island

- A seeded procedural world (3,840 × 2,880) of harbour town, lighthouse,
  windmill of bells, emberwood, mirror lake, standing stones, observatory,
  farm, summit and a sail-only islet — the same island on every visit.
- A full day-night cycle with golden hour, lamp-lit nights, a rotating
  lighthouse beam, and weather: clear skies, drifting cloud, rain and sea fog.
- Fourteen named islanders with daily routines and dialogue, ambient
  sailboats, bird flocks, fireflies, swaying trees and animated water.
- Synthesized WebAudio sound throughout: surf, rain, a slow shore pad,
  birdsong, bells and fanfares. No audio files.

## The game

Six chapters — a keeper's chart, five tide shards, a timed parcel run across
the island, three beacons to light, a six-buoy sailing race, and the Festival
of Returning Tides — plus 18 tide shards, 12 shells, 12 discoverable
landmarks with lore, 12 achievements, score and completion percentage, and
progress saved in the browser.

Walk and sprint with **WASD**, board the sloop *Paper Moon* with **E** and
sail her with momentum and steering, click the world (or the chart) to set an
A\* route and follow the dotted line, open the full named chart with **M**,
read the journal with **J**, raise a lantern with **F**, and pause with **P**.
Settings cover sound, volume, quality (with automatic 60 fps scaling),
reduced motion, quest route and large text; menus are keyboard navigable
with focus rings and aria labels.

## Source layout

- `game/js/rng.js` — deterministic RNG, value noise/fbm, easing, colour ramps
- `game/js/world.js` — seeded terrain, roads, buildings, people, quests, lore
- `game/js/render.js` — pre-rendered terrain, depth-sorted painted world,
  lighting and weather grades, minimap and full chart
- `game/js/audio.js` — synthesized ambience, music and effects
- `game/js/main.js` — state, physics-feel movement and sailing, A\* routing,
  quest logic, dialogue, HUD, menus, persistence, screenshot staging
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
