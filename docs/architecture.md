# Seaside Groceries architecture

Since v0.3.1 (issue #3) the game is split into a **simulation** that owns every rule and number, and a **view** that draws it and turns taps and keys into commands.

```mermaid
flowchart LR
  input[Keyboard, touch, buttons] -->|command| commands
  subgraph sim [public/sim (no Babylon, no DOM)]
    commands[commands/] --> state[(state)]
    clock[clock.js fixed 0.1 s steps] -->|tick| commands
    rng[rng.js seeded] --> commands
    save[save.js] <--> state
  end
  commands -->|events| view[public/game.js + ui/: Babylon scene + HUD]
  state -->|read| view
  save <--> storage[(localStorage)]
```

## Rules

- **All game state lives in `public/sim/state.js`** as plain JSON-safe data. Money is integer cents.
- **Every change is a command** in `public/sim/commands/` (one file per part of the shop, all listed by `public/sim/commands.js`). A command returns `{ ok: true, events }` or `{ ok: false, reason }`. A rejected command never changes the state (unit tested).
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

## Shoppers (v0.5.0, issue #6)

Each shopper in `state.shoppers` has a list (`items`), what is still missing (`todo`), a `basket` of slot ids, a walker, patience, and a state:

```
entering -> shopping -> queued -> paying -> leaving
   (Day 1 starts Alex and Sam in waiting-help. Alex waits up to 90 s and Sam up to 20 s.)
```

- **Shopping:** take the next item on the list, reserve a free slot of it (`target`), walk to the nearest shelf side, browse for 1.2 s, put it in the basket. If no slot is free or no route exists, the item is skipped with a reason (`skipped` event, shown as 🤔). Someone who ends up with an empty basket leaves without counting as a sale.
- **Reservations:** `takenSlots()` is every basket item plus every slot someone is reaching for. No slot can be in two baskets, and the player can't take a reserved one.
- **Helping:** `collect` hands an item to the first shopper who still needs it. They cross it off, cancel their own reservation if they were heading for the same product, and never pick it twice. `undo` takes back the last item the player handed over and sends that shopper back to shopping.
- **The line:** shoppers who finish join `state.queue` (first come, first served) and walk to `QUEUE_SPOTS`. The first spot is the counter. Patience only runs down while waiting in line, and stops while their checkout is open. `openCheckout` always serves the first in line.
- **Arrivals:** new shoppers arrive every `spawnGap` seconds (or within 2 s if the shop is empty), up to `shopperCap`, and only until today's sales plus the shoppers inside reach the day's goal. On Day 1 the two tutorial shoppers come one at a time.
- **Focus:** `focusShopper()` decides who the order card shows: the one paying, else the first in line, else the first shopper who still needs something.
- Items go back on the shelf when a shopper pays (real stock arrives in #10).

## The register (v0.5.1, issue #7)

- `state.register` is a station: `{ auto, serving }`. One customer is served at a time, always the first in line.
- **Serve customer** (`openCheckout`) is the manual path: the receipt, keypad, card total or cash change, and counting-up hints. While it is open, only that customer's patience pauses; everyone else keeps shopping. **Back** (`closeCheckout`) keeps the same payment for next time.
- **Auto serve** (`setAutoServe`) switches on Pip, a starter helper (until hiring arrives in #8). When the first in line reaches the counter and the register isn't open, Pip serves them over `AUTO_SERVE_TIME` (6 s of game time). If the manager had opened that customer's checkout and gone Back, Pip takes over the same transaction.
- **One booking path:** `finalizeSale` books manual and helper sales alike, once per transaction id. Helper sales tip 60% of a first-try manual sale, never build or break the math streak, and are counted in `today.auto`. Stars count right-first-time answers plus helper sales made before the customer lost half their patience.
- **Closing time:** when today's sales reach the goal, `dayDone` stops arrivals; anyone left in the shop is already walking out. `closeDay` pays the tip jar exactly once, and `startDay` clears the floor.

## Staff and jobs (v0.6.0, issue #8)

- **Workers** (`state.staff`) have an id, name, role (`cashier` or `clerk`), one trait, a station (`'register'` or none), a walker, a status (`arriving`, `idle`, `working`, `leaving`), the job they hold, and cheer timers. Roles and traits live in `sim/staff.js`:
  - **Speedy** walks 30% faster.
  - **Friendly** earns 25% bigger tips at the register.
  - **Steady hands** serves 25% faster.
  - **Strong** is a placeholder for stock in #10.
- **Pip** is the free starter cashier, granted once per shop. `staffGranted` is saved, so reloading can't farm him, and old saves get him exactly once.
- **Jobs** are tasks: `{id, type, role, priority, target, state, claimedBy}` with states `queued → claimed → in-progress → completed`, or `cancelled`.
  - A worker can only take a job for their role, and holds one job at a time.
  - `nextTaskFor` picks the highest priority, then the oldest job, so the same state always gives the same answer.
  - A job can't be claimed twice.
  - `releaseTask` puts an interrupted job back in the queue.
  - Today the only job is `serve`: one per customer at the counter, while Auto serve is on. The cashier standing at the register claims it and serves over `6 s ÷ serve speed`.
- **Interruptions:**
  - Taking a cashier off the register, or picking them up mid-sale, sends the customer back to the front of the line and releases the job.
  - **Say goodbye** waits until the current customer is served, then the worker walks out of the door.
  - A failed route raises a `staffAlert` message instead of teleporting anyone.
- **Helping Hand:** in manager view, press and hold a worker for 0.45 s to pick them up, then drag and drop. `dropWorker` puts a cashier dropped within 1.6 m of the register to work there. Anyone else lands on the nearest open floor cell.
- **Cheer:** 10 s of 1.5× speed, then a 30 s cooldown.
- **Hiring:** three candidates a day (`candidatesFor(seed, day)`, deterministic), up to 4 staff. Wages are shown but not charged until the economy update (#14).
- **Saving money fairly:** saves record `banked` cash (what you had at the start of the day, after closing, minus upgrades bought). Saving the team mid-day can therefore never preserve that day's sales for a reload.

## Possession (v0.7.0, issue #9)

- `state.possessed` holds the id of the one worker the player controls, or `null`. It is a view of the same simulation, so it is never saved, and `startDay` clears it.
- `possess(id)` safely cancels what the worker was doing (through the same `interrupt` used by #8): a customer being served goes back to the front of the line and the job returns to the queue. The worker stops walking. Possessing someone else first ends the previous possession, so only one worker is ever controlled. It is refused while a checkout is open.
- While possessed, `stepWorker` skips the worker (no autonomous jobs). Each `tick(s, dt, {possessed: {x, z, heading}})` moves the worker's walker to the player's position, so shoppers and other staff step around them like any other body. There is no second, invisible avatar.
- `openCheckout` refuses a possessed stock clerk; a possessed cashier serves by hand through the normal checkout (one booking path, so no duplicate sale).
- `release({x, z, heading})` leaves the worker exactly where the player stood (nudged to the nearest open cell if inside a shelf). A register cashier then walks back to the register and resumes auto serving. Saying goodbye to the possessed worker ends possession first.
- **View:** the overhead camera glides down to the worker over 0.6 s (a cut with reduced motion), then the first-person rig (hands, sneakers, joystick, keys) attaches to the worker. Their own body is hidden. Walking is 25% faster (`POSSESS_BOOST`) times their trait and cheer. The Walk in button becomes **Return to manager** in the same corner, Escape also returns, and the manager camera glides back to the pose it had before.

## Stock and restocking (v0.8.0, issue #10)

- **One slot, one unit.** Each shelf block has 18 slots and the freezer 8 (the models the view already draws). `state.stock.empty` lists slots with nothing in them. A unit is always in exactly one place: the storeroom (`stock.storeroom`, whole numbers per product id, at most 60 each), on a shelf (perhaps reserved by a shopper heading for it, or carried in their basket, still owed to its slot), in a box being carried (a clerk's `restock` task `qty`, or the player's `state.hands`), or sold (`stock.sold`). `stockTotals(s)` checks that `delivered = storeroom + shelves + inTransit + sold`, and the unit tests check it every step.
- **Reservations:** a shopper's `target` reserves a slot, picking moves it to their basket, a sale empties those slots for good, and undo or an abandoned basket (a cleared shopper) leaves the unit on its shelf. `stockOf(s, fixture)` reports capacity, on shelf, available, reserved, carried, empty, incoming and storeroom.
- **Out of stock:** a shopper with nothing to take waits 2 s (10 s if a box is on its way), then skips the item (`skipped`, reason `outOfStock`). An empty-handed shopper leaves as before.
- **Clerk loop** (`stepClerk`): a `restock` job is queued for any fixture at half capacity or less with stock in the storeroom (one open job per fixture). A clerk claims it and takes `min(case size, storeroom, free slots - incoming)` units out of the storeroom at once, so two clerks never take the same units. They walk to `STORE_SPOT` by the Staff only door (`STAFF_DOOR`), fetch for 1.5 s, carry the box (`worker.carrying`) to the nearest port of that shelf, then `transfer()` fills empty slots bottom shelf first. Any extra goes back to the storeroom. Interrupting a clerk (pick up, possession, goodbye) returns the box. A trip with no route returns the box, raises `restockFailed` and leaves that shelf alone for 20 s.
- **Manager:** `requestRestock(fixture)` raises a job to priority 3 (or creates one even above half). With no clerk, the event tells the player to hire one or do it by hand. **By hand** (walking in, or as a possessed worker): `grabBox({x, z})` at the storeroom door takes a box for the emptiest shelf, and `stockShelf(fixture)` uses the same `transfer()`. Leaving walk mode, handing back a worker, closing time and a new day return any box.
- **Starter stock:** a new shop (or a save from before v0.8) starts with 36 of each unlocked product in the storeroom, once. The free daily delivery from v0.8 was removed in v0.9 (#11). A new freezer arrives full, with 12 more in the storeroom.
- **Saving:** like money, stock is saved as it stood at the start of the day or at closing (`bankedStock`), with boxes in transit returned first. A mid-day reload therefore restores shelves and storeroom together and can never duplicate a transfer. Saved counts are cleaned (unknown slots dropped, negatives and fractions refused) and `delivered` is recomputed on load.
- **View:** empty and basket slots hide their model. A billboard over each shelf shows ⚠️ Running low at 3 or fewer (gently pulsing unless reduced motion), Out of stock at 0, and 📦 More coming! when a box is on its way. Shelf cards show a row of slot squares, storeroom count and a Restock button. Tapping the Staff only door shows the storeroom. Clerks carry a cardboard box and the player holds one in first person.

## Ordering stock (v0.9.0, issue #11)

- **Catalog:** every product has a whole-cent wholesale `cost` (about 55% of the price) and a `caseSize` (6, or 4 for T-shirts and ice cream). `caseCost`, `marginOf` and `unitCost` live in `sim/supply.js`, with the supplier's name (`SUPPLIER`, Harbor Wholesale).
- **Orders** (`state.orders`): `{id: 'PO-001', ref, auto, day, placedAt, dueAt, lines: [{product, cases, units, delivered, unitCost}], cost, refunded, status}`. Status goes `ordered → delivered`, or to `waiting` when the storeroom is full, or to `cancelled`.
- **`placeOrder(lines, {ref})`** merges lines for the same product and refuses, changing nothing, when it gets:
  - an empty order, or zero, negative or fractional boxes
  - an unknown or locked product
  - more than 10 boxes of one product, or more than 30 in total
  - more than 6 open orders
  - not enough money
  - a `ref` it has already seen (so a double tap or a resubmission is only ever paid once)

  Payment happens once, at placing. **Only banked money can be spent** (`spendable = min(cash, banked)`), so a mid-day reload can never turn today's unsaved sales into saved stock. Placing an order lowers `cash` and `banked` together.
- **Delivery** (`stepSupply`, every tick): at `dueAt` (30 game seconds, frozen while paused), each line moves into the storeroom up to `STOREROOM_CAP` (60). Anything that doesn't fit stays on the order (`waiting`) and arrives as room frees, so stock is added exactly once and never lost. Delivered units are also added to the banked stock snapshot, so a mid-day reload keeps them.
- **Cancelling** refunds exactly the undelivered units, once. Delivered orders can't be cancelled.
- **Ledger:** `today.supplies` (net of refunds) shows on the closing-time summary, `totalSupplies` is the running total, `today.units` counts units sold per product, and the order list is the purchase history (the last 12 finished orders are kept).
- **Suggestions:** when the storeroom plus what's on the way is two boxes or less, suggest enough boxes to reach about four, plus half of what sold today.
- **Auto-order:** opt-in per product (`autoOrder.skus[id] = {on, threshold, cases}`, default 2 boxes at 12 or fewer). There is at most one open auto order per product, and it never spends below `autoOrder.reserve` (default $20; one `autoOrderSkipped` message when it can't). Checked every 5 game seconds.
- **Saving:** open orders and history are saved with the time left (`dueIn`), since the clock restarts after a reload, along with `nextOrder`, auto settings and totals. On load, units and costs are recomputed from the catalog, so a damaged save can't make stock free.
- **View:** the 📦 Order button (with a 🚚 count of open orders) and a "📦 Order stock for tomorrow" button on the closing screen open the order screen, which pauses time.
  - Each product row has a stepper and an Auto toggle.
  - The cart and the pay button stick to the bottom of the screen, and paying takes two taps.
  - Deliveries are listed with a countdown and a two-tap Cancel.
  - Delivered boxes pile up by the Staff only door for a few seconds.

## Build mode (v0.10.0, issue #12)

- **Layout** (`state.layout = {rev, nextId, fixtures}`): every fixture is `{id, kind, x, z, rot (0 or 90), product?, day, fixed?}`.
  - **Kinds and footprints** are listed in `FIXTURE_KINDS` (`sim/layout.js`). Shelves are 1.8 × 2.8 m and cost $30. The plant, bench and seashell display are decorations.
  - **Fixed fixtures** (register, freezer, aquarium) come from the shop and its upgrades and can't be moved or sold.
  - **Derived from the layout:** slots (`slotsOfFixture`), shelf ports (`shelfPorts`), blocking rectangles (`obstacleRects`) and the navigation grid (`gridFor`, cached per layout object).
  - **Old saves:** every layout function also accepts the old owned-upgrades list (meaning the original shop), so saves from before v0.10 load as `defaultLayout`. Shelf ids `shelf0`–`shelf5` and every slot id are unchanged, so baskets and stock carry over.
- **Several shelves can sell the same product.** Shoppers and clerks go to the nearest port of the right product, and stock, restock jobs and shelf cards work per fixture.
- **`checkPlacement(s, candidate, ignoreId)`** changes nothing and returns `{ok, reason, cost}`. It checks, in order:
  1. the kind is buildable and the turn is a quarter turn
  2. it stays inside the walls
  3. it misses the `RESERVED` areas (entrance, register line, behind the counter, Staff only door)
  4. it doesn't overlap other fixtures or the corner plants
  5. nobody is standing there
  6. the new layout still lets people get from the front door to the counter, the whole line, the cashier spot, the storeroom, the help spot, every shelf (at least one side each) and everyone currently in the shop
  7. there is enough money: banked money only, as for orders
- **Commands:**
  - `beginBuild` and `endBuild`. While building, `tick` does nothing, so no shopper or clerk can use the shop mid-change and undo is always exact.
  - `placeFixture`: pays once. A new shelf's slots start empty, in both the live and the banked stock, so no stock appears from nowhere.
  - `moveFixture`: the same id and slot ids, so stock and reservations come along. Shoppers reaching for it and clerks carrying a box to it are re-routed to its new side, and every other route is re-planned.
  - `sellFixture`: refunds 100% if built today, 75% otherwise. Shelf stock goes to the storeroom (live and banked). It refuses when a shopper has it in their basket or is reaching for it, a clerk is bringing it a box, or the storeroom has no room.
  - `undoBuild`: snapshots of layout, money and stock taken before each action, unlimited while Build mode is open.
- **Decorations:** each gives +3% patience to new shoppers, up to +15% (`decorBonus`).
- **Saving:** `progress.layout` holds the buildable fixtures and `nextId`. On load, fixed fixtures are added from owned upgrades, and an invalid layout (overlaps, outside the walls, duplicate ids) falls back to the original shop. Buying the freezer or fish tank requires its spot to be free.
- **View:**
  - Shelves and decorations are drawn per fixture (merged into one mesh each), and `syncFixtures()` only rebuilds fixtures whose kind, position, turn or product changed. Product models, stock signs and pick proxies follow.
  - Build mode shows a 0.5 m grid with the reserved areas in red, a green or red ghost with the shelf's two access spots marked, a catalog with a product chooser, Turn, Place, Cancel, Undo and Done, and a two-tap Sell.
  - **Touch:** tap to preview, then Place. **Mouse:** hover to preview, click to place. Dragging always pans the camera.
  - The five fixture choices fit on one row. The grocery picker supports swipes, previous/next buttons and keyboard focus. When it changes size it brings the selected grocery back into view.
  - First-person collision uses the same layout rectangles.

## Expanding the shop (v0.11.0, issue #13)

- **Plots** (`PLOTS` in `sim/layout.js`) are rectangles next to the shop, each with a price, a first day, other plots needed first, and products it unlocks (catalog `unlockedBy`). `layout.plots` lists the owned ones (always including `base`). The navigation grid always covers `WORLD`, the area of every plot (44 × 42 cells), and cells off the owned floor are blocked. Pathfinding has no layout-specific coordinates.
- **The floor is the union of owned plot rectangles.** `onFloor(x, z, margin, layout)` is used for nav cells, build placement ("through a wall") and first-person collision. `wallSegments(layout)` lists the outside walls. A side shared with another owned plot has no wall, so buying a plot opens the whole wall between.
- **`plotBlocker(s, id)`** says why a plot can't be bought yet (not for sale, already owned, plots needed first, day, money, or only today's unbanked takings). **`buyPlot`** pays once (from banked money), adds the plot and re-plans routes. Fixtures, stock, people and the camera are untouched.
- **`owns(s, id)`** is true for upgrades and plots, so products unlock either way. Shoppers only order products that have at least one shelf.
- **Saving:** `progress.plots`. On load, unknown plots or plots without their prerequisites are dropped, and saved fixtures must sit on the owned floor.
- **View:**
  - `syncPlots()` disposes the original wall sides that lead into owned plots and draws each owned plot's floor, ceiling (first-person only) and outside walls with a sea window. Walls are grouped by side with their position, so the dollhouse cutaway hides whichever walls are between the camera and the shop.
  - Unowned plots show a dashed "For sale" outline you can tap for a card with a two-tap Buy.
  - The manager camera can pan over the whole area and zoom out further. The Build grid is redrawn for the owned floor.

## Money: prices, wages and the day report (v0.12.0, issue #14)

- **All money is whole cents.** Balancing constants and expected margins are documented at the top of `sim/economy.js`. The seeded 5-day test (Pip plus one clerk, auto serve, auto-order) checks that a shop gains at least $30 every 2 days (about $80 to $180 in practice).
- **Prices:** `state.prices[productId]` (only when changed). `setPrice` takes steps of 25¢ from half to double the suggested price. The price is captured into `shopper.prices[slotId]` when an item goes in a basket, and totals use `itemPrice`. `reactionTo` compares the price with the suggested one: bargain (≤ 0.9×, +5 s patience), fair, pricey (≤ 1.5×, −5 s), or too pricey (skipped with reason `tooPricey`). Each shopper reacts once per product.
- **Cost of goods sold** uses a weighted average per product (`costPool`): deliveries add units at their unit cost, sales take units at the average, and gifts add at zero cost. Supplier prices are fixed, so the average equals the wholesale cost. The pool is rebuilt from stock counts when a shop loads.
- **Wages:** each hired worker's `shift` grows with game time in the shop (not while paused, building, or closed). `wageOf` = 60¢ (cashier) or 50¢ (clerk) per game minute, and Pip is free. A worker who leaves is paid for their time at closing (`today.departedWages`). Hiring needs a day of wages in hand.
- **Payday** happens in `closeDay`, once per day (the day number is saved in `paidDays`). It pays as much as the cash allows, and the rest goes into `wagesDue` and is paid first next time.
- **The day report** (`dayClosed.summary`):
  - `startCash`, `earn` (sales), `cogs`, `gross` = sales − cogs, `tips`, `todayWages`, `operating` = gross + tips − todayWages
  - cash outlays that aren't running costs: `supplies` (stock bought, net of refunds), `building` (net of sales of fixtures), `upgrades`
  - `wages` paid, `endCash`
  - `reconciles`: start + sales + tips − supplies − building − upgrades − wages paid = end, to the cent
- **Helping hand** (`RESCUE`): at the start of a day, a shop with under $10 to spend and under 12 units to sell gets 12 free units of its cheapest shelved product, at most every 3 days. No money is ever created, and there are no loans.
- **Saving:** `prices`, `wagesDue`, `paidDays`, `lastRescueDay`. Older saves load with default prices and nothing owed.
- **View:** price row on the shelf card (− / tag with reaction emoji / +, what you keep each, suggested price). Wage text on candidates, staff cards and the staff room. A "💰 Payday!" bubble over each helper at closing. The day report has three big rows plus a "Grown-up details" section that explains each term.

## Reputation, demand and upgrades (v0.13.0, issue #15)

- **Reputation** (`state.reputation`, 0 to 100, starts at 50 = 3 shells, saved). Each shopper's visit is recorded when they pay or leave (`visitOf`): found everything, what was missing and why, waited long (under half their patience left when paying), price feelings, department.
- **Scoring** (`dayScore`): at closing the day is scored with `REP_WEIGHTS` (found 40, wait 30, price 20, service 10). The rating moves 35% of the way to that score, at most 10 a day either way (`nextReputation`), and it never ends the game. `lastReport` keeps the parts for the rating card.
- **Demand** (`sim/state.js` with `sim/reputation.js`), all capped:
  - the gap between shoppers shrinks by up to 25% (`demandFor`, at least 5 s)
  - +1 item to the largest basket at 70+
  - +1 or +2 to the daily goal at 60+ or 80+
  - +1 shopper at once at 80+
- **Closing report:**
  - `reviewsFor` builds three short reviews from real visits: found everything (by department), waited, missing item, too pricey, bargains, the fish tank.
  - `suggestionsFor` gives tips for the one or two weakest parts below 85%.
- **Upgrades:** all effects are in `modifiers()` with `CAPS`. Patience is capped at 1.5×, tips at 1.6×, walking at 1.5×, serving at 2×. The two new upgrades, `scanner` (serve speed in `serveSpeedOf`) and `storeroom` (`storeroomCap`), are bought once like the others. Older saves keep their upgrades.
- **Crowds:** two walker fixes in `nav.js`.
  - A walker blocked within a metre of its final spot counts as arrived (it can reach the shelf from there).
  - A walker stuck behind others for `STUCK_LIMIT` (5 s) squeezes past.

## The guide and practice mode (v0.14.0, issue #16)

- **Objectives** are data in `sim/guide.js` (`OBJECTIVES`). Each has an id, the earliest day, a one-sentence text, an optional button to highlight, an optional reward, and `done(event)`.
  - `commands` (in `sim/index.js`) wraps every command, so the events it returns go past `guideStep`, which completes the current objective. Progress always comes from real play.
  - The view only sends two signals, through `noteGuide`: looked around, and tapped a shelf.
  - Rewards are paid once into saved money. `paid` remembers them, even after `replayGuide`. They show as "Gifts from your guide" in the day report and count in the reconciliation.
- **State:** `state.guide = {done, paid, skipped, name, color, hat}`, saved.
  - A save from before the guide starts with the day-1 lessons done.
  - `skipGuide` hides the guide and shows every tool.
  - `toolShown` hides Staff, Order and Build until the guide introduces them (or they have been used).
- **View:**
  - Pelly's bubble sits above the hint. Inside an open card, the same sentence shows at the top of the card.
  - The guide's button glows (by selector, or by matching a card button's words).
  - The guide card changes the name (letters only, 12 max), the colour, the hat, turns the guide off, or replays it.
  - The `?guide=replay` and `?guide=skip` links are used once and removed from the address.
  - Automated tests skip the guide for fresh shops unless they ask for it.
- **Practice** (`sim/practice.js`, used by the home page): seeded questions for three levels (one price, total of 2–3, change from $5/$10/$20/$50), kind answer reading, hints and stickers (5 right per level). It is stored in `localStorage` under `seaside-practice-v1`, and nothing personal is stored.

## Curated models (v0.15.0, issue #17)

- Rendering-only. `public/render/assets.js` loads `.glb` files listed in `public/assets/manifest.json` (one cached request per URL, 4 at a time, time limits) before the shop is built, for at most 8 seconds. `productModel` uses a model when its product type maps to a loaded asset, and otherwise draws the shape as before. Shelf slots, the belt and the held item all go through `productModel`.
- glTF materials are copied to standard materials with the same colour map (loaded as an ordinary sRGB texture), to match the shop's lights and tone mapping.
- `npm run check:assets` checks the registry, files, triangle counts, budgets and licence notes; `npm run assets:inventory` refreshes sizes. See `docs/assets.md`.

### v0.16.0 · Character rendering

The asset manifest maps shopper looks and staff roles to character rigs (Mini Characters until v0.25.0, Quaternius people since v0.26.0, our own Blender people since the anime look). Each visual root follows its simulation walker and keeps the existing selection proxy, bubble and possession behavior. Idle, walk, carry, serve and cheer clips run on per-person animation groups and skeletons. The walk clip moves the rig vertically for its stride while the simulation supplies all horizontal movement. Despawning disposes the groups, body and skeleton. Staff share one material per uniform color (since v0.26.0, one palette material per look). The procedural model fills in for unavailable assets.

### v0.17.0 · Fixture rendering and shelf stock

Mini Market meshes fit the existing fixture footprints and stock heights. Fixture roots and invisible selection proxies stay independent of the art. The same curated shell is used for the rotating Build preview. The placement result still comes from the simulation. Procedural fixtures and box previews cover missing assets.

Shelf stock uses one thin instance mesh per product where supported. The existing logical slot roots still drive picking and visibility. A shelf edit, pickup or restock updates the visible matrices. Held and checkout items still use individual product models.

### v0.17.1 · Fixture alignment

The basket sits inside the register worktop and the sign backing meets the top of the shelf shell. Both changes are in the view.

## v0.18.0 · Mobile controls and accessibility

The fixed-step simulation clock scales elapsed time at 1× or 2× and caps the total simulated time per frame. The build and modal pause paths share that clock. Audio waits for a trusted input event and reads the same mute setting as the homepage.

`public/settings.js` stores preferences under `seaside-groceries-settings-v1`. It leaves gameplay data on the existing save key. Shop list routes to existing manager selection cards. Build supports the arrow keys for placement and a fixture picker for moving or selling. Place and Move here explicitly commit changes. Interrupted gestures clear the pointer state and cancel a held worker without moving them.

### Touch menus (v0.36.1, issues #100–104)

The shared `.menu-head` keeps the title and a labelled close button above scrolling content. Staff and Order scroll inside `.menu-body`. The order total and payment button have their own space below the list. On short screens checkout puts the ticket beside the keypad. A player pause survives opening and closing panels.

Reopening Order clears payment and cancellation confirmations and removes draft lines for products that have lost their last shelf. The van and outstanding order limits come from the simulation. The day report collapses to a summary that keeps the shop closed. Only the next-day button opens tomorrow. Closing save recovery leaves the damaged data in place and plays without saving.

The manager's Shop list and floor taps both pass a selection to `select`. Extra checkouts use the fixture ID to find the lane and its cashier. The register counts as the first checkout. `laneNo` and `fixtureLabel` keep signs, selection cards and the Build picker consistent after layout edits.

`tests/menus.spec.ts` checks touch targets, scrolling, orientation changes and safe exits at phone and tablet widths. `tests/game.spec.ts` covers the corresponding game actions, including checkout, leaving the shop and recovery.

### Phone verification checklist

- Use widths from 320 to 430 CSS px in portrait and rotate to landscape during play. Check that the manager buttons, context card, Build controls and checkout keypad fit and scroll.
- Tap a shelf, pan, then pinch. Interrupt a drag by switching apps or opening a menu, and tap another shelf after returning.
- Serve a manager-only day. Take control of Pip, complete a checkout and return to the manager view.
- Adjust sound, motion, text size and handedness. Return home and reopen the shop to check persistence and restore defaults.
- Repeat on iOS Safari and Android Chrome with display cutouts if devices are available.

## Durable saves (v0.19.0, issue #19)

`sim/save.js` writes verified snapshots with a revision and a backup, migrates through a registry with fixtures for each release, and exports and imports "shop postcards". `public/shop-file.js` is the shared postcard and "Last saved" UI (home page and Settings). Full details in `docs/saves.md`.

## Release candidate (v0.20.0, issue #20)

- `register.auto` is saved as `autoServe`.
- `stepWalker` tracks progress towards the final waypoint (`NO_PROGRESS_LIMIT`) as well as time behind a blocker, so detours cannot hide a deadlock.
- The day also ends at closing time: twice the goal in visits, when shoppers leave with nothing.
- The helping hand stacks its gift on the shelf when there is no clerk.
- `public/whats-new.js` shows the once-per-release card.
- `test/release.test.mjs` holds the ten-day release runs. See `docs/release.md`.

## Job interviews and pay agreements (v0.22.0, issue #30)

- **Candidates** (`candidatesFor` in `sim/staff.js`) now also have a `pay` preference ('weekly' or 'monthly'). It comes from its own seed, so names, jobs and traits did not change. `progress.shopSeed` keeps the shop's seed, so the same people are looking for work after a reload (before, the page's new seed changed them).
- **Interviews:**
  - `askCandidate(s, id, question)` records the question in `s.interviews` (saved, cleared each new day) and returns the answer from `answerOf`.
  - `hire(s, id, {role})` refuses until both required questions are asked. The manager chooses the role, and `STRENGTHS[trait].role` is only a suggestion.
  - The answer to "best at" is the worker's trait, the same thing that changes how they work, so there is no hidden second bonus. `strong` now fills shelves 30% faster (`stockSpeedOf`).
- **Pay agreements:**
  - New hires save `{pay, hiredDay, owed}`. At closing, a worker with an agreement adds the day's wage to `owed`, and on payday (`isPayday`: every 7 or 30 days counting the hire day) `owed` is paid.
  - Workers without an agreement (older saves) are still paid daily.
  - Profit still counts wages as they are earned (`todayWages`), and the cash paid is reconciled as before. The summary adds `payday` and `owedLater`.
  - Leaving moves `owed` into `wagesDue`, which is saved and paid at that closing. A short payday pays what it can and the rest waits in `wagesDue`, as in #14.
- The view: the Staff room's interview card (`renderInterview` in `public/ui/staff-room.js`) and the agreement line on each team member.

## Breaks and days off (v0.35.0, issue #31)
- **Rules:** `public/sim/rest.js` holds the numbers and pure helpers (no Babylon, no DOM), with the balancing notes at the top. Each worker has `energy` and `mood` (0 to 100), `daysWorked`, `dayOff`, `graceUntil` and a short `warnings` history (`{day, kind}`, one per kind per day). Today only: `breaksToday`, `workedToday`, `breakLeft`, `breakFrom`, `dayStartEnergy`.
- **Commands** (`commands/breaks.js`): `startBreak`, `scheduleDayOff`, `cancelDayOff`, `setAutoBreaks`, `setAutoDaysOff`, plus `coverFor` and `dayOffCover` to explain who covers. A break uses the same `interrupt` as possession and stations, so a customer goes back to the line and a box goes back to the storeroom. A worker on a break has `status: 'break'` and no station (their old one is in `breakFrom`): they cannot claim tasks, be possessed, assigned or dropped. `endBreak` puts them back on a free station, and a cashier who covered steps aside.
- **Clock:** energy drains in `tick` only (so never while paused, building, in a panel or closed). Accelerated time is the same fixed steps.
- **Days off:** `s.away` holds workers having today off: they are on the team (`teamOf`) but not in `s.staff`, so they have no walker and nothing on the floor can reach them. `placeStaff` decides at `createState` and `startDay`. Hiring counts the whole team.
- **Closing** (`closeDay`): each worker's day is closed (`closeWorkday` or `closeDayOff`) before payday. A worker who `willQuit` (not the starter, mood at or below `QUIT_AT`, `leaveWarnings` on two earlier days) is paid everything owed at this closing (`payday` entry with `final`), then walks out. Paydays still happen for workers on a day off. The summary adds `staffNotes`, `quits` and `autoDayOff`. Closing runs once a day, so a resignation happens once.
- **Saves:** rest fields and `rest: {autoBreaks, autoDaysOff}` are saved; older saves get defaults and a grace period. Mid-day saves keep the energy from the start of the day (a reload restarts the day). A worker on a break is saved at their old station if it is free. Break time does not need saving, since a reload restarts the day.
- **View:** the Staff room (`renderRestSwitches`, `renderSchedule` in `public/ui/staff-room.js`), the worker card's Break now button, speech-bubble tags (☕, 🪫) and the day report's team notes.

## Pick your shop (v0.34.0)

- **Scene modules** (`public/render/`): `game.js` keeps the game loop, input, panels and the glue. The scene lives in modules that each take a context object and return what the rest needs:
  - `kit.js` `createKit(B, scene)`: materials (`M`), `box`/`sphere`/`cylinder`/`node`/`panel`, `texMaterial`, `fitText`, `sign`, `plant`.
  - `shell.js` `buildShell(ctx)`: floor, walls, wallpaper, windows, main sign. Returns `rnd` (the art-pass random sequence, shared with the outside so it looks the same as before), `view`, `wallpaper`, `PAPERS`.
  - `outside.js` `buildOutside(ctx)`: beach, sea, boardwalk, palms, grass, fog.
  - `decor.js` `createDecor(ctx)`: shop and room decor, the wall clock. Reads `ctx.S`, `ctx.assets` and `ctx.plotParts` through getters, because those arrive or change later.
  - `people.js` `createPeople(ctx)`: palettes, `makeCustomer`, accessories, kids, speech bubbles, `lookFor`.
  - `sky.js` `createSky(...)` and the pure `lightAt(hour)`.
- **Starting products:** `pickStarter(seed)` (catalog.js) draws three different products from `STARTER_POOL` (anything without `unlockedBy`). `createState({ starter })` passes them to `loadLayout`, which puts them on the first three shelf spots of a brand-new shop (a saved shop keeps its own). Without a valid list it falls back to apples, bread and milk, so the unit tests keep their classic start. `TUTORIAL_ORDERS` items are now positions in that trio (`starterOf(s)` maps them). The game passes `pickStarter(seed)`. `?starter=a,b,c` or the `seaside-groceries-starter` local-storage key overrides it; the browser tests' storage state sets apples, bread and milk.
- **Room for shelves:** `BASE_SHELVES` (6) and `baseShelvesLeft(layout)` in layout.js: before any new room, `checkPlacement` allows new shelves up to six in all (Infinity left once a room is bought). Extra checkouts still need a new room. Test hook: `seaside.build(kind, spot)`.
- **Products are stored by index** in saves, so new ones are only ever appended. New types without a drawn shape get a coloured box until their model loads.
- **Daylight:** `lightAt(hour)` blends four keyframes (9, 12.5, 15, 17): sun direction, colour and strength, sky light, clear colour (also the fog), window tint and a warm colour grade (Babylon colour curves). `createSky().update(decorKit.clockShown)` runs each frame and skips work when the hour hasn't moved. Test hook: `seaside.daylight(hour?)` (with an hour, it shows that hour).
- **People:** a look number's bits pick skin, hair, shirt, shorts, hat, sunglasses, height and cap colour (see `lookFor`). Hats and glasses are built on the person's root and moved to the Head bone each frame (`followHead`), because the rig's bone space is mirrored and parenting to the bone misplaced them. Models with their own hat (the classy gent) keep it. About a quarter of shoppers bring a kid: a 0.6-scale model, never in the simulation, that follows the grown-up's recent footsteps (`updateKid`), so they go round shelves the same way. The grown-up walks a little further out of the door before both go.

- **Movement:** `render/motion.js` turns toward actual displacement at any frame rate and pauses steps for sharp reversals. Children follow an interpolated point 80 cm along the adult’s trail, stepping aside if there is room to pass. The view never changes simulation routes or sales.

## Dressed-up rooms (v0.33.0)

- **Room decor:** `dressRooms(segs)` runs at the end of `syncPlots` once the decor models are ready (`decorReady`; `placeDecor` calls `syncPlots` again). Wall pieces (`roomWall`) are built only where that room still has the wall segment. They are baked per material, tagged with the wall's `at` for the cutaway and kept in `plotParts`, so a resync rebuilds them. Floor corners (`roomFloor`) join `decorFloor`. Their footprints are `DECOR` entries with a `plot`, which `decorShown` includes only when that plot is bought.
- **Shared textures:** paintings, the chalkboard, the clock face, net, trellis, deck chair and signs come from `sharedTex`, made once, so rebuilding rooms never leaks textures. Room walls use `paperFor(kind, len)`, a wallpaper drawn per wall length (cloning the DynamicTexture stalled startup).
- **Clock:** `clockOn()` builds the rim and face (baked) and two hand meshes on a pivot. `dayHour()` maps the day's progress (sales against the goal, or visits against twice the goal, or done) to 9:00 to 17:00. `updateClock` eases the hands there each frame. Test hooks: `seaside.clock()`, `seaside.decor()`.
- **Clock catch-up under tests:** `CATCH_UP` is 0.5 s per frame for players (no jumps) and 3 s under `navigator.webdriver`, so game time keeps pace with real time on slow CI software rendering.

## Seaside makeover (v0.32.0)

- **Floor and walls:** `drawShopFloor` paints one 1024×960 canvas for the whole base floor (64 px per metre, seeded `rnd`), including sun patches under the windows and wall shade. `wallpaper()` makes the plank-and-stripe wall textures (`seaPaper` front and back, `creamPaper` sides).
- **Outside:** a 120 m beach ground with a painted sea, wet sand and foam lines, the boardwalk, palms (`palm()`) and grass. Outdoor meshes are merged by material and frozen, and linear fog hides the far edge.
- **Decor:** GLBs live in `public/assets/decor` and the manifest's `decor` map. `loadDecor()` loads them after the shop opens; `placeDecor()` builds each group and `bakeDecor()` merges it into one mesh per material. Wall groups join `wallGroups`/`baseWalls`, so the cutaway hides them and a wall opened for a plot takes them with it (a wall already gone is skipped).
- **Floor decor in the sim:** `DECOR` in `sim/layout.js` lists the produce stand and crates. `decorShown(layout)` drops any piece a fixture overlaps, and `obstacleRects` blocks the rest. The produce stand is a shallow bench against the front wall, because staff idle spots are just in front of it.
- **Paintings:** `framed()` measures the frame model and puts a painted canvas (`PAINTINGS`) inside it.
- **Product jitter:** `addSlotModel` turns and nudges each slot by a hash of its id, so it is the same every visit and the thin-instance batches still work.

## Clean bubbles (v0.31.0)

- **Overlay cameras:** speech bubbles and stock tags use `BUBBLE_LAYER` (0x20000000), which neither main camera renders. `useCamera(c)` sets `scene.activeCameras` to the main camera plus a matching overlay (`overlayMgr` ArcRotate or `overlayCam` Universal) whose view is copied every frame. The overlay has no post-process, so the ink pass never sees bubbles; they draw on top.
- **Active camera:** Babylon leaves the last rendered camera active, so `onBeforeRender` (render targets, including the ink pass's geometry buffer) and `onAfterRender` (picking, tests) set `scene.activeCamera` back to the main camera.

## Clearer tutorial (v0.30.0)

- **World pointer:** `guideWorldTarget(o)` picks a spot for steps whose target is in the shop (`shelf`/`help`: the shelf a waiting shopper needs; `serve`: the register; `possess`: the cashier; `restock`: a shelf with room and storeroom stock; `expand`: an unbought plot). `pointGuideArrow` shows a bouncing arrow plus a floor ring sized by `r`, and once per step glides `mgr.target` partway toward it if it projects outside the middle of the screen. Hidden in walk view, build mode, under modals, and once the matching card is open. Test hook: `seaside.guideArrow()`.
- **Pelly in panels:** `pellySays(text)` builds the in-card guide for the staff room (`hire`), order screen (`order`) and checkout (`serve`); those renders add `guide-glow` to the next button (first Interview, the Stock clerk choice, Hire; the first +, then Place order).
- **Hire step:** `interviewRole` defaults to `clerk` while the objective is `hire`.
- **Text:** `objectiveText(o, s)` lets a step's sentence depend on the shop (`closeDay` reads differently once Auto serve is on).
- **Hint bar:** gets `.quiet` (hidden) while the guide box shows in manager view.
- **Auto serve on Day 1:** `autoServeShown()` hides it on the register card and HUD until the `auto` step (or Day 2, or a skipped guide).
- **Closing card:** `#next-day` moved above the order button and upgrades.
- **Monitor:** on a taller pole (bezel at 1.82 m) so it clears the lowered till's display.

## Easy Auto serve (v0.29.0)

- **HUD button:** `#auto-serve` (under `#speed`) runs `setAutoServe`; `updateAutoButton()` runs first in the HUD refresh so the guide can point at it. Hidden on Day 1 until the guide's `auto` step (which now has `highlight: '#auto-serve'`) or until Auto serve was used.
- **Card press hold:** `renderSelection()` defers while a pointer is down on `#select-card` (`cardHeld`), and catches up 350 ms after the pointer lifts or right after the click. Before, a rebuild between finger down and up swapped the button out and iPad Safari dropped the tap.
- **Guide glow:** hidden targets are skipped by `getClientRects()`; `offsetParent` is null for fixed-position buttons, so they never glowed.
- **Touch slop:** `TAP_SLOP` is 16 px on coarse pointers (9 px with a mouse).

## Book corner (v0.28.0)

- **Product:** `book` (index 9, appended so existing product indices are unchanged), unlocked by the `bookcorner` upgrade. Upgrades with `needsRoom` refuse until `layout.plots` has a bought room, and the closing-time shop hides them until then. Buying it puts 8 books in the storeroom (like the freezer's first stock).
- **Art:** `artMaterial()` loads `public/art/kingtide/book1-cover.webp` (Book 1 cover, 256 x 410) for the cover of the drawn book, which lies face up, and `tee-print.webp` (the series logo) for a print on the drawn T-shirt. The shelf card adds a one-line nod for both; 35% of shoppers who pick a book say "Ooh, the octopus one!".
- **Tests:** `test/release.test.mjs` checks the room requirement, the starter box and building a Storybook shelf.

## Smoother shop (v0.27.0)

- **Interpolated people:** `animCustomer` keeps each walker's last two simulation positions (`prevX/Z`, `simX/Z`) and draws them at `simClock.carry / simClock.step` between the two, then glides at about walking pace (snaps only past 3 m). Before, bodies chased each 0.1 s step at 2.5 m/s and stopped, which looked choppy at 60 fps.
- **Patience** stays full for tutorial shoppers and stops ticking during checkout math. Alex gets `TUTORIAL_HELP_WAIT` (90 s) for the first lesson. Sam gets `HELP_WAIT` (20 s). A partial handoff caps the remaining wait at `FOLLOW_UP_WAIT` (10 s). Only time at the help spot counts. Undo never extends the wait.
- **Checkouts:** `COUNTER_K` (0.78) scales the register model's height; `DROP` (0.24 m) lowers the belt, basket, monitor and signs to match, for the main register and extra checkouts.
- **Ink:** `LINE_WIDTH(h)` in `look.js` is 1.1 to 2.25 px (was 1.5 to 3).
- **Bubbles:** `BUBBLE_BIG` (2) scales speech bubbles in manager view.
- **Phone camera:** portrait `centerCamera` uses beta 0.34 and radius 15.5 and lets beta go down to 0.3.
- **Safari fix:** before blending, any bone targeted by a rotationQuaternion track gets a quaternion (Babylon's blend copies the current value and threw on null).
- **CI:** see `playwright.config.ts`: tests default to the Classic look via `tests/classic-look.json`, the phone project runs only `@mobile` and `@smoke` tests, video is off, and the workflow runs unit tests, 4 browser shards and a WebKit job in parallel.

## Anime look (v0.36.0)

The style guide is `docs/anime-look.md`. It replaces the comic look below; the notes on where the code hooks in still hold.

- **Shading:** `BANDS` in `render/look.js` is two tones with one crisp edge that follows the sun (`seasideSun`, updated each frame). Shade is multiplied by a lavender tint. No halftone. Round shapes get a thin rim of light (WebGL 2 only).
- **Lines:** the same single full-screen pass, but each line is a dark version of the nearer object's colour mixed with plum (`INK`), 1.2 to 2.3 pixels wide (`LINE_WIDTH`).
- **Models:** made by `tools/blender/` (see its README). Products, fixtures and decor share one colour sheet, so they share a material.
- **People:** `render/paint.js` paints a 512 x 256 picture per look (face, hair shine, clothes). `paintPerson()` in `render/people.js` shares it between matching people and frees it when the last one leaves. Hats and sunglasses are still simple shapes fitted to the head.
- **Scenery:** `render/scenery.js` paints the sky, clouds, sea and beach for the windows, the door and the ground. Window views are tinted by the time of day (`sky.js`). The simple palms from `outside.js` are swapped for modelled ones when the decor loads.
- **Walls:** use `wallBox()` from the kit, which keeps wallpaper upright on every side.

## New people (v0.26.0, models replaced since)

- **Models:** eight bodies from Quaternius's Ultimate Animated Character Pack (CC0), converted from FBX with three.js (`FBXLoader` then `GLTFExporter`) and cleaned with glTF-Transform (weld, resample, dedup, prune, quantize). About 260 to 470 KB each, about 3 MB for all people.
- **One draw call per person:** each body's colours are baked into an 8 x 1 palette texture; every vertex points at its colour's pixel. `manifest.json` lists the palette as `[name, hex]` pairs (Skin is skin and hands, Face is the eyes).
- **Per-person looks:** `paintPerson()` in `game.js` draws a new palette (DynamicTexture, nearest sampling) from `lookColors(look, role)`: skin, hair, trousers and shirt for shoppers; a teal (cashier) or orange (clerk) vest and cap for staff. Materials are cached by asset and colours, so identical looks share one.
- **Clips:** idle `Idle`, walk `Walk`, carryWalk `Walk_Carry` (a clerk walking with a box), serve `PickUp`, wave `Victory`. `STRIDE` (1.8) is the walk playback rate at normal pace; the clip covers about 0.72 m/s at rate 1.
- **Reduce motion:** walking legs always play; only waves, serving gestures, the camera bob and other extras are calmed. Before, the OS setting froze every person in one pose.
- **Embedded textures:** `plainTexture` keeps images packed inside a .glb (`name.glb#image0`) instead of trying to fetch them again.

## Comic look (v0.25.0)

- **Shading:** `BANDS` is now two hard steps plus a small shine. Shadows get screen-space halftone dots (`HALFTONE`: a 45 degree grid of round dots, only where the light is in the shadow step).
- **Ink:** near-black `INK`, sampled at 8 neighbors `lineWidth` pixels away (1.5 to 3, from screen height). Depth silhouettes are full strength; normal creases are capped at 0.35 so boxy models are not outlined facet by facet. Distance fade keeps at least 40% of the line.
- **Color:** the ink pass also lifts saturation by 1.28; drawn mode uses contrast 1.12.
- **Ceiling:** lowered to overlap the wall tops; the old 2.5 cm slit showed as a dotted ink line in walk view.

## Drawn look (v0.24.0)

- **Where:** `public/render/look.js`, only rendering. `setupLook(B, scene, camerasOf)` returns `{ set, isOn, hasOutlines }`; `game.js` calls `set()` from the settings callback (`classic` pref or `?look=classic` turns it off).
- **Toon shading:** a `MaterialPluginBase` (`SeasideToon`) registered for every `StandardMaterial`. It bands `diffuseBase` with smoothsteps (`BANDS`, mirrored by `toonBand()` for tests) and tints shade and light, and makes specular a small crisp highlight. `isFlat(m)` skips unlit materials and names like sign, label, bubble, screen, ghost or grid.
- **Ink outlines:** one `PostProcess` per camera reading the `GeometryBufferRenderer` depth and normals. Edges come from relative depth jumps and normal changes, faded with distance. Cost is per pixel, not per mesh, and skinned characters work without extra geometry.
- **Image processing:** while drawn, tone mapping is off with slightly more exposure and contrast; classic restores the previous settings.
- **Why not inverted hulls or CellMaterial:** tried first. Hulls doubled draw calls and broke on skinned characters and windows; CellMaterial replaces materials and loses the models' textures.
- **Cost (swiftshader, start of day):** classic 88 draw calls, 3.1 ms; drawn 177 draw calls (the geometry buffer pass), 3.9 ms.
- **Assets:** `soften()` in `assets.js` now shares one material per texture, color and culling key.

## More checkouts (v0.23.0)

- **Fixture and placement:** `checkout` is a buildable fixture (layout `laneSpots(f)`: cashier behind, customer in front, both turned with the fixture). It needs a bought room, at most `MAX_EXTRA_CHECKOUTS` (2). Placement checks that both spots are on the floor, free and reachable.
- **Stations:** a cashier's `station` is `'register'` or a checkout's fixture id, saved and validated, falling back to free if that checkout is gone. `freeStation` gives a new cashier the main register, then a free checkout. `staffLimit(s)` grows by 2 per bought room.
- **Serving (`stepLanes`):**
  - Each checkout with its cashier in place calls the first person in the shared line who is not at the main counter, and serves them in `s.lanes[id].serving` (not saved, like the main register).
  - The sale goes through the same `finalizeSale` (with the lane id), so booking, tips, stock and the transaction-id guard are shared.
  - If the cashier leaves or moves, `releaseLane` puts the customer back in line behind the main counter.
  - A checkout in use can't be moved or sold. Moving one re-routes its cashier, and selling frees them.

## Offline (v0.34.x)

- **Babylon.js is vendored** in `public/vendor/babylonjs-7.54.3/` (`babylon.js` and `babylonjs.loaders.min.js`, byte for byte the npm packages `babylonjs@7.54.3` and `babylonjs-loaders@7.54.3`, with the Apache 2.0 licence). A unit test checks their sha256. Nothing is loaded from another site. To upgrade: `npm pack babylonjs@X babylonjs-loaders@X`, copy the two files into a new `vendor/babylonjs-X/` folder, update the two `<script>` tags in `game.html`, the prefetch links in `index.html` and the hashes in `test/offline.test.mjs`, then run `npm run sw`.
- **Service worker (`public/sw.js`)**, registered by `public/sw-register.js` a few seconds after the page loads (in the game, after the shop has opened), so it never slows down the first load.
  - On install it caches every file in `public/` except licence texts (about 13 MB, about 5.5 MB over the wire with compression) into a cache named after a hash of all their contents. The new version takes over straight away once every file is cached, and older caches are deleted.
  - Requests for cached files are answered from the cache, whatever their query string (`?seed=`, `?guide=`). Anything else goes to the network. Offline pages that are not cached get the home page.
  - Pages are also cached under Cloudflare's pretty URLs (`/` and `/game`).
- **No build step:** the list of files and the version live in the `PRECACHE` block at the top of `sw.js`, written by `npm run sw` (`scripts/precache.mjs`). `test/offline.test.mjs` fails if it is out of date, so every change to `public/` must re-run it. Without that, players would keep the old cached game.
- **Tests:** browser tests block service workers (`serviceWorkers: 'block'` in `playwright.config.ts`) so each one loads fresh. The `offline` test opts in, visits once, goes offline and plays.

## Smaller files (after v0.34.0)

- **Commands** (`public/sim/commands/`): `shoppers.js` (orders, walking in, the line, helping), `checkout.js` (the math, `finalizeSale`, extra checkouts), `day.js` (`tick`, closing, opening, upgrades, prices, the helping hand), `workers.js` (staff, interviews, possession), `restock.js` (clerks and the player's box), `build.js` (Build mode and plots), `guide.js`, `breaks.js` (breaks and days off), and `shared.js` (`ok`/`no` and timings). The files call each other's helpers directly. `commands.js` re-exports only the public commands, so `sim/index.js` wraps exactly the same list as before.
- **Screens** (`public/ui/`): `build-mode.js`, `orders.js`, `staff-room.js` and `day-end.js` each export a `create...(deps)` function that `game.js` calls where the code used to be, so everything runs in the same order. `deps` passes what the screen needs from `game.js`; values that are made later or change (the manager camera, the view mode) are passed as getters. State that `game.js` also reads, such as `buildMode.building` and `buildMode.tool`, is read through the returned object. `dom.js` has the shared `el()` helper.
