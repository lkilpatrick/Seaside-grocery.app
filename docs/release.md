# Release readiness (issue #20)

Version **0.20.0, "Ready for opening day"**, is the release candidate. It becomes **1.0.0** after the playtest with Mia (below), once the biggest "huh?" moments are fixed.

## Release scenario
A new manager runs the shop for ten days: finishes day 1 in manager view, turns on Auto serve and auto-ordering, hires a clerk, places an order, buys every plot and stocks the new departments. The shop is saved at closing time and reloaded every night, the same way the game does.
- **Automated (unit, `test/release.test.mjs`):** ten seeded days from a clean shop and ten from an upgraded v0.3.0 save. Checks run every second of game time:
  - every unit of stock is accounted for, and nothing is negative
  - money is in whole cents and never below zero
  - no task stays claimed and no shopper stays waiting for over 4 minutes
  - every day finishes and reconciles to the cent
  - money and stock survive each reload exactly once
- **Browser:** the same steps are covered by the existing Playwright tests: manager view first day, hiring, ordering, build mode, expansion, taking control of a worker for the math, and reloads. They run on desktop and phone Chromium. `@smoke` tests also run on WebKit.

### Ten-day trajectories (cash in dollars at the start and end of each day)
| Day | Clean shop | | From v0.3.0 (starts on day 5) | |
|---|---|---|---|---|
| 1 | 100.00 → 123.50 | | 234.50 → 328.00 | |
| 2 | 123.50 → 163.95 | hires a clerk | 328.00 → 434.70 | hires a clerk |
| 3 | 152.55 → 240.21 | | 423.30 → 491.63 | |
| 4 | 90.21 → 121.14 | buys the annex | 21.63 → 132.70 | buys all three plots |
| 5 | 121.14 → 245.18 | | 132.70 → 125.75 | |
| 6 | 45.18 → 140.86 | buys the dock | 125.75 → 214.09 | |
| 7 | 20.86 → 158.68 | buys the garden | 214.09 → 278.28 | |
| 8 | 158.68 → 173.49 | | 278.28 → 366.45 | |
| 9 | 173.49 → 214.09 | | 366.45 → 402.67 | |
| 10 | 214.09 → 302.22 | 5 shells | 402.67 → 473.98 | 5 shells |

The shop grows steadily, spends its money on the plots as soon as they unlock, and is never stuck.

## Bugs found and fixed by the release scenario
1. **Pip stopped serving after a reload.** Auto serve was not saved, so a returning player found shoppers queuing with nobody at the till. It is now saved with the shop.
2. **A full queue could circle for ever** in a fully expanded shop. The first shopper walked round the second one, who was standing in the way, and back again. Each detour reset the "squeeze past" timer, so the day never ended. Walkers now also track real progress: after 10 seconds without getting closer, they squeeze past.
3. **A broke shop with no clerk could never recover.** The free "helping hand" box went to the storeroom, but nobody could carry it out, and shoppers kept coming and leaving with nothing. The supplier now stacks the shelf when there is no clerk. The day also ends at **closing time** (twice the usual number of visits) when the shelves are bare.

## Performance
Measured in headless Chromium with SwiftShader (software WebGL) at 1280×800. **This is emulated, not a real phone.** Frame times are CPU time per frame, and the fps value from software rendering is meaningless.

| | New shop (day 1) | Expanded shop (day 9, all plots) |
|---|---:|---:|
| Draw calls | 111 | 134 |
| Active meshes | 102 | 129 |
| Meshes in scene | 165 | 201 |
| Textures | 59 | 70 |
| CPU frame time | 4.2 ms | 6.2 ms |
| JS heap | 52 MB | 58 MB |
| Time to playable (local server) | 1.9 s | 1.9 s |
| Console errors | 0 | 0 |

- **Draw calls** stay well under the ~150 target in both shops.
- **First load (cold cache):**
  - About 2.6 MB over the network: Babylon.js 1.0 MB (Brotli from jsDelivr), the glTF loader 53 KB, five character models 1.26 MB (Cloudflare does not compress `.glb`), and the game, products and fixtures about 0.3 MB.
  - On a typical 4G connection (about 10 Mbps) that is about 2 to 3 seconds. On "slow 4G" (1.6 Mbps) it is longer.
  - The home page now prefetches Babylon.js and the loader, so tapping Play starts with them already cached.
- **Simulation:** ten full days (about 10,000 ticks of 0.1 s, with all the checks) run in about half a second in Node, so a tick costs roughly 0.05 ms.

### Offline and load time (Babylon.js vendored, service worker)
Measured in headless Chromium with SwiftShader at 1280×800, served with Brotli like Cloudflare (`.glb` uncompressed), time from opening `game.html` until the shop is open and drawing. **Emulated, not a real phone**: on this 4-core cloud machine the game itself takes about 5.4 s to open even with no network at all, because software WebGL does the GPU's work on the CPU (it was the same before this change).

| | Before (Babylon.js from the CDN) | After, first visit | After, return visit |
|---|---:|---:|---:|
| 4G (10 Mbps, 40 ms) | 10.8 s | 10.9 s | 5.4 s, nothing downloaded |
| Slow 4G (1.6 Mbps, 150 ms) | 35.1 s | 36.0 s | 5.4 s, nothing downloaded |
| Offline | does not open | does not open | opens |

- The first visit is unchanged: about 6 MB (Babylon.js about 1 MB compressed, the 3D models most of the rest, as `.glb` is not compressed). The service worker starts caching only after the shop has opened, so it does not slow it down.
- Return visits and the Home Screen app load everything from the device, so the network no longer counts. On a real phone the remaining time is the game starting up on a real GPU.

### Long session (expanded shop)
10 switches between manager and walk view, 5 rounds of taking control of Pip and returning, 3 background and foreground events, 20 more seconds of play, then 3 reloads:
- Character animation groups and skeletons stay at 5 and 2 per person on screen (25 and 10 for 5 people before, 35 and 14 for 7 people after).
- One render observer before and after. The JS heap after garbage collection went from 39.6 to 41.3 MB, with two more people in the shop.
- No console errors. The day and money were the same after the reloads.

## Audit
- **Money:** all game money is pretend (stated on the home page). No real-money features.
- **Privacy:** no accounts, ads, analytics or tracking scripts (checked: none in `public/`). Saves and postcards hold only game data. The home page footer says so.
- **Links:** every link on the home page and the game page points to a page in the game, the web app manifest and icons, the pinned Babylon.js CDN files, or the credit links.
- **Art and code credits:**
  - Babylon.js 7.54.3 (Apache 2.0) from jsDelivr, pinned.
  - 3D models by Kenney (CC0), with sources in `public/assets/LICENSES.md`.
  - Icons and home page art made for this game.
  - Both credits are now in the home page footer.
- **Fallbacks:** missing models fall back to drawn shapes. A damaged save offers a new shop, play without saving, or loading a postcard. A browser that cannot store anything says so.

## Device and browser coverage
| | How it was checked |
|---|---|
| Desktop Chromium | Full Playwright suite (CI) |
| Phone Chromium (Pixel 7 emulation) | Full Playwright suite (CI) |
| WebKit (Safari engine, iPhone 13 emulation on Linux) | `@smoke` tests (CI) |
| Real iPhone, iPad or Android phone | **Not yet.** Needs a person: see the playtest below |
| Firefox | Not tested |

## Live checks
CI runs the unit tests, the desktop, phone and WebKit browser tests, and, after each deploy to main, the live smoke test against https://seaside-grocery.app. The live test waits until the home page shows the new `Release:` marker and every script and stylesheet matches the commit.

## Rollback
The site is static, deployed by Cloudflare from `main`.
- **Fast:** in the Cloudflare dashboard, roll the Worker back to the previous deployment.
- **Lasting:** `git revert` the merge commit on `main` and push. Cloudflare deploys the revert, and live smoke checks it.
- **Saves stay safe either way.** This release adds one optional field (`autoServe`), which older versions ignore. If a future release ever changes the save format, it must bump `STATE_VERSION`. Older versions then refuse the newer save and never overwrite it.

## Known limitations
- No real-device test yet. Performance numbers are from software rendering.
- The very first visit needs an internet connection. After that the game opens offline (see docs/architecture.md, Offline).
- Safari may clear a website's saves after 7 days without a visit, unless the game is on the Home Screen. Postcards are the backup.
- T-shirt and sunscreen are still drawn shapes (no matching Kenney model).

## Playtest with Mia (to do before 1.0.0)
Give her the game cold and say only "This is your shop." Watch for 15 minutes without helping, and note:
1. Where she taps first.
2. Whether she finds the register, the Staff button and the Build button without help.
3. Whether she chooses to do the math herself.
4. What makes her smile or laugh, and what makes her say "huh?".
5. Whether she wants to come back tomorrow.

Also note any phone or tablet she plays on, and whether it felt smooth. Fix the biggest "huh?" moments, then tag 1.0.0.
