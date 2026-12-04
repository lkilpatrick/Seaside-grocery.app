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

## Saves

`save.js` writes `seaside-groceries-save-v2` (plus a `-backup` copy of the previous good save) at closing time and after buying an upgrade. Version 1 saves from v0.3.0 are migrated automatically. If a save cannot be read, the game asks before replacing it and never overwrites it silently.

## Tests

- `npm run test:unit`: Node's built-in test runner on the simulation (`test/*.test.mjs`). Fast, no browser.
- `npm test`: Playwright, desktop and mobile Chromium, through real menus and controls.
- Browser tests use `window.seaside` (only present when the browser is automated, or with `?fixture=1`) to choose card or cash payments and to read the state. It cannot change money or orders.

## Views (v0.4.0)

Two cameras look at one scene and one simulation: the first-person `UniversalCamera` and the manager `ArcRotateCamera`. Meshes on layer `0x10000000` (ceiling, lights, whale mobile, bunting) are only rendered by the first-person camera. Walls are batched per side (`wallGroups`) so the manager view hides whichever side faces the camera. Taps are resolved with `scene.pick` against invisible pick boxes (`pickProxy`) on shelves, the register, the freezer and customers.

## Navigation (v0.4.1, issue #5)

- **One layout, three users.** `layout.js` `obstacleRects(owned)` lists every blocking footprint (shelves, register, plants, and the freezer and fish tank once bought). The player's collision, the navigation grid and (later) build mode all read it. Scene code only draws.
- **Grid.** `nav.js` splits the 16 m × 15 m floor into 0.5 m cells (32 × 30). A cell is blocked if a person of radius 0.3 m standing at its centre would touch a wall or fixture. The front door cells are explicitly open. Grids are cached per layout (the set of owned upgrades); buying a fixture gives a new revision.
- **Routes.** A* with 8 directions, no corner cutting and deterministic tie-breaks (f, then h, then cell index). Results are `{ok, points, cells, length}` or `{ok:false, reason}` (`blocked-start`, `blocked-target`, `no-route`); nobody is ever teleported. Paths are string-pulled into straight segments.
- **Walkers.** Customers are `state.walkers` that move at 1.55 m/s in the simulation's 0.1 s steps. If someone is within 0.62 m in front, they stop; the newer arrival re-routes around after 0.3 s, the older one after 2 s, so two people never walk through each other or deadlock. In first person the player counts as a person too.
- **View.** Customer models glide after their walker and walk a few steps out of the door after leaving.
- **Ports.** `shelfPorts()` gives one standing spot per shelf side (and the freezer front); `COUNTER_SPOT`, `REGISTER_SPOT` and `DOOR` are the other authored points.
- **Debug overlay.** Add `?debug=nav` to the game URL for a live map: grey cells are blocked, dots are people, lines are their routes (red when leaving), gold is you. `gridToText()` gives the same picture as text for tests.

### Adding a new fixture
Add its rectangle to `obstacleRects` (conditional on the upgrade or build that creates it) and, if people use it, a port to `shelfPorts` or a named spot. The grid, routes and player collision update automatically.
