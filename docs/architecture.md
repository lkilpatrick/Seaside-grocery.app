# Seaside Groceries architecture

Since v0.3.1 (issue #3) the game is split into a **simulation** that owns every rule and number, and a **view** that draws it and turns taps and keys into commands.

```mermaid
flowchart LR
  input[Keyboard, touch, buttons] -->|command| commands
  subgraph sim [public/sim (no Babylon, no DOM)]
    commands[commands.js] --> state[(state)]
    clock[clock.js fixed 0.1 s steps] -->|tick| commands
    rng[rng.js seeded] --> commands
    save[save.js] <--> state
  end
  commands -->|events| view[public/game.js: Babylon scene + HUD]
  state -->|read| view
  save <--> storage[(localStorage)]
```

## Rules

- **All game state lives in `public/sim/state.js`** as plain JSON-safe data. Money is integer cents.
- **Every change is a command** in `public/sim/commands.js`. A command returns `{ ok: true, events }` or `{ ok: false, reason }`. A rejected command never changes the state (unit tested).
- **Randomness is seeded** (`rng.js`). The generator's state is saved, so a seed plus the same commands always gives the same result. Add `?seed=123` to the game URL to replay a shop.
- **One clock.** `clock.js` turns frame time into fixed 0.1 second steps and caps catch-up at 0.5 seconds, so a background tab or a slow phone never makes customers jump.
- **The view only reacts.** `game.js` calls `run(command)`, then handles the returned events (`sale`, `customer`, `dayClosed`...) to play sounds, confetti and animations. It never changes money, baskets or orders itself.
- **Shelf slots have stable ids** from `layout.js` (for example `shelf2-l0-e0`), shared by the simulation, the 3D models and tests.
- **Customer walking is still view-only** (hard-coded paths in `game.js`). Issue #5 moves movement into the simulation with grid navigation.

## Saves

`save.js` writes `seaside-groceries-save-v2` (plus a `-backup` copy of the previous good save) at closing time and after buying an upgrade. Version 1 saves from v0.3.0 are migrated automatically. If a save cannot be read, the game asks before replacing it and never overwrites it silently.

## Tests

- `npm run test:unit`: Node's built-in test runner on the simulation (`test/*.test.mjs`). Fast, no browser.
- `npm test`: Playwright, desktop and mobile Chromium, through real menus and controls.
- Browser tests use `window.seaside` (only present when the browser is automated, or with `?fixture=1`) to choose card or cash payments and to read the state. It cannot change money or orders.

## Views (v0.4.0)

Two cameras look at one scene and one simulation: the first-person `UniversalCamera` and the manager `ArcRotateCamera`. Meshes on layer `0x10000000` (ceiling, lights, whale mobile, bunting) are only rendered by the first-person camera. Walls are batched per side (`wallGroups`) so the manager view hides whichever side faces the camera. Taps are resolved with `scene.pick` against invisible pick boxes (`pickProxy`) on shelves, the register, the freezer and customers.
