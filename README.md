# Emberfall Vale — a tiny survival game

An original top-down 2D survival game that runs offline in a desktop
browser from static files. Gather by day, endure the night.

## How to play

You wake in a vale of trees, rocks and berry bushes. Daylight lasts 75
seconds; then the night comes, and the gloom wolves come with it.

- **Gather** — aim with the mouse and click (or press Space) to swing your
  axe: trees give wood, rocks give stone, berry bushes give food. Nodes
  regrow after a while.
- **Stay fed** — hunger falls all the time. Press **F** to eat a berry meal.
  At zero hunger your health drains.
- **Craft** (keys **1 / 2 / 3**):
  - **1 Campfire** (5 wood, 3 stone) — heals you nearby and the wolves will
    not step inside its light. It burns for a while; press **E** near it
    with 2 wood to feed it.
  - **2 Ember Spear** (4 wood, 2 stone) — longer reach, much heavier hits.
  - **3 Pine Torch** (2 wood, 1 food) — a wider circle of light at night.
- **Survive the night** — wolves chase you; thorn brutes join from the
  second night. Fighting beside your campfire is safer than fighting in
  the open. Red arrows at the screen edge point at creatures you cannot see.
- **Score** — 100 points for every dawn you live to see, 15 per wolf, 30
  per brute, 5 per node gathered.

**Controls:** WASD / arrows to move · mouse to aim, click or Space to swing
· F eat · E feed the fire · 1/2/3 craft · P or Esc pause · M mute · R
restart after game over · Enter to start.

## Details

- Seeded RNG (`?seed=N`) and a fixed 1/60 s timestep: the same seed and
  the same inputs always give the same game.
- Day/night cycle with a sun–moon dial, rain that sometimes moves in over
  the vale, and a pond that slows your steps.
- Synthesised WebAudio sound effects (chops, pickups, crafting, howls);
  no audio files, no network requests, no libraries.
- `?shot=start|day|night|end&seed=N` stages a screenshot scene: the game
  plays itself forward with an autopilot and sets `window.__shotReady`.

## Run it

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Or open `game/index.html` from any static server. To hand the entry in:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/index.html` — the page
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — the seeded RNG
- `game/src/world.js` — the simulation: gathering, crafting, day/night, creatures
- `game/src/render.js` — the canvas renderer, lighting, HUD and screens
- `game/src/audio.js` — synthesised sound effects
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — the screenshot scenes and their autopilot
- `game/src/main.js` — boot and the fixed-step loop
- `main.ts` — the hand-in program (writes `game/`, `screenshots/`, `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
