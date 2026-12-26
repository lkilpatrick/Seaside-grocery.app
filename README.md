# Seaside Groceries

A 3D seaside shop game for kids, designed with Mia. You run a little grocery by the beach: help shoppers find what they need, do the checkout math, hire helpers, order stock, build shelves and grow the shop room by room. All the money is pretend.

Play it at [seaside-grocery.app](https://seaside-grocery.app). Current version: **0.36.1 · Pelly’s new look**. What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

## How to play

- **Manager view** (the start): look down into the shop. Tap a shelf to hand a shopper what they want, tap the register to serve, tap a helper to cheer them on or move them. Drag to pan, pinch or scroll to zoom.
- **Walk in** to see the shop in first person (WASD or arrows, drag to look, E or Interact near shelves and the register). On a phone or tablet, use the on-screen stick.
- **The checkout math** is the heart of the game: add up a card payment, or work out the change from a cash note. Right first time earns the best tips and a streak.
- **Run the shop:** hire and interview staff, give them breaks and days off, turn on Auto serve, order boxes from Harbor Wholesale, set prices, build shelves and checkouts, buy new rooms and earn up to 5 🐚 seashells.
- The **Seaside stamp book** opens from Day 5 once Pelly’s lessons are finished or skipped. Tap the stamp below the shopping list or use Shop list to choose a goal. Earn one stamp at closing. Fill all six spaces to start a new page. Your choice never costs money or blocks the next day.
- **Pelly the pelican** guides new managers step by step. Tap Pelly, or choose **Your guide** in **Shop list**, to preview a new name, hat and feather colour. **Math practice** on the home page lets you try checkout questions without a timer.

The game saves itself in the browser at the end of each day. **My shop** on the home page and **Settings** can save a "shop postcard" file to move a shop to another device. There are no accounts or ads. The live site uses Google Analytics, which sets cookies, to count visits and a few game events (Google signals and ad personalization are off, and nothing is sent on localhost or in browser tests); the events are listed in `public/analytics.js`.

## Run it locally

```sh
python3 -m http.server 8000 --directory public
```

Then open http://localhost:8000/. Babylon.js is served from `public/vendor/`, so no internet is needed, and after the first visit a service worker (`public/sw.js`) caches the whole game so it also opens offline. **After changing any file in `public/`, run `npm run sw`** to update the list of cached files (a unit test checks it). Handy links: `game.html?seed=123` replays the same shop, `?assets=off` shows the drawn models instead of the 3D packs, and `?look=classic` turns off the comic look once.

## How the code is laid out

The game is a static site in `public/`, with no build step.

- `public/sim/`: every rule and number, as plain JavaScript with no 3D engine. All state lives in `state.js`, and every change goes through a command in `sim/commands/` (one file per part of the shop: shoppers, checkout, the day, workers, breaks, restocking, building, the guide). `sim/commands.js` lists them all.
- `public/game.js`: the Babylon.js scene, the game loop, input and the glue between the view and the simulation.
- `public/render/`: scene modules (walls, the outside, decor, people, sky, the drawn look, models).
- `public/vendor/`: Babylon.js 7.54.3, and `public/sw.js`: the offline cache.
- `public/ui/`: game screens (build mode, ordering stock, the staff room, the end of day).
- `docs/`: [architecture](docs/architecture.md), [saves](docs/saves.md), [art assets](docs/assets.md), [release checks](docs/release.md) and the [30-day playtest](docs/playtest/README.md).

## Tests

```sh
npm install
npm run test:unit   # fast simulation tests, Node's built-in runner
npm test            # Playwright browser tests (desktop and phone Chromium, WebKit smoke tests)
```

GitHub Actions runs the browser tests on every pull request.

## Deployment

Cloudflare Workers Builds deploys `main` to seaside-grocery.app. Root: the repository root. Build command: blank. Deploy command: `npx wrangler deploy`. Only `public/` is published.

## Credits

Made with [Babylon.js](https://www.babylonjs.com/) (Apache 2.0, in `public/vendor/`). The 3D models are made for this game with [Blender](https://www.blender.org/) (`tools/blender/`, details in `public/assets/LICENSES.md`); versions up to 0.35.0 used CC0 models by [Kenney](https://kenney.nl/), [Quaternius](https://quaternius.com/) and [KayKit](https://kaylousberg.com/). The storybook cover and wave logo are from Luke Kilpatrick's own Mia Kingtide books (`public/art/kingtide/`).
