# Thirty days at Seaside Groceries

On 26 December 2026, an isolated desktop Chromium shop completed Days 1–30 on the public game at `83d0b5a`. The run used seed 123, the manager and walk views, normal and double speed, and the browser controls. It used real checkouts and the in-game closing flow. Snapshots of the game state supplied the numbers below. Separate test profiles were used for edge cases and retests.

## What happened

| Period | Experience in the public build |
| --- | --- |
| Days 1–4 | Followed Pelly, served by card and cash, raised the banana price, hired Juno and bought the annex. The final $10 guide prize was credited but missing from the report. |
| Days 5–11 | Reached five shells and ten customers per day. With Pip off on Day 6, Auto serve needed manual intervention. Marlo's sales were credited to Pip. A second checkout helped. |
| Days 12–18 | Expanded to the dock and garden, bought a freezer and stocked books. Marlo quit despite automatic breaks and days off. |
| Days 19–23 | Hired Tilly and finished buying the eight upgrades. After a reload, six default shelves replaced ten placed objects. The second checkout disappeared. |
| Days 24–30 | Rebuilt part of the shop. Juno quit. Hired Remy and Wren, served by hand, switched views ten times and ended with three checkouts. |

The shop rang up **286 sales of 1,080 items**. Staff handled 277 transactions. The player solved eight of nine checkouts on the first try. The shop finished at 98/100 reputation and earned three stars on 28 days. No uncaught page errors were recorded in the main run.

The $100 opening cash plus $4,199.75 in sales, $222 in tips and $30 in guide rewards covered $2,764 of supplies, $1,073 of construction, $385 of between-day upgrades and $37.75 in paid wages. **Day 30 closed at $292**, with $26.99 earned by helpers still awaiting payday.

## What to verify first

1. **Save integrity (#83, #84).** Reload an expanded shop with a fish tank and a second checkout. Compare the layout with the original postcard. A separate 216-empty-slot shop must still have all 216 empty slots after importing and exporting it.
2. **Day completion (#74).** Raise every price until shoppers refuse it. All 20 visitors can leave a ten-customer shop without buying. The report still opens and the next day is playable.
3. **Checkout math (#78).** Back out of a receipt, undo a pickup, change the price and pick it again. Enter the amount shown on the new receipt. Check that it is accepted exactly once.

| Public Day 23 | Same saved shop with the fix |
| --- | --- |
| ![Six default shelves and only one checkout](day-23-live.png) | ![The original layout with books, sunscreen and both checkouts](day-23-fixed.png) |

Both shifts started at $233.96. Different shelves triggered different automatic orders before the screenshots. The fix preserves a valid saved layout. If a later save has already replaced it, recovery requires an earlier backup or postcard.

| 320px phone before (#87) | With the revised controls |
| --- | --- |
| ![Auto serve obscures Undo and there is no day goal](phone-live.png) | ![Undo, day goal and Auto serve all visible](phone-fixed.png) |

## More reasons to play

The guide ended on Day 4 and the customer target stayed at ten for the next 26 days. The stamp book offers a different decision after the guide. In a separate browser run from the end of Day 4, the shop earned Octopus for correct answers, Crab for picking, Seal for timely service, Turtle for variety, Reef fish for bargains and Dolphin for full baskets. Each challenge is optional. Missing one leaves the rest of the page intact.

![Six stamps earned in six shifts on the review branch](stamps.png)

## Regression checks

- Run `npm run test:unit`. The 30-shift scenario in `test/release.test.mjs` starts with an anonymous Day 9 test shop and reloads every night. It checks balanced money, stock, staffing, weekly and monthly pay through Day 38.
- Run `npm run check:assets` and `npm test` with the repository's Playwright browsers installed. The browser tests include price refusals, rest, checkout, the fish tank, report scrolling, narrow screens and stamp persistence.
- The test shop used browser automation. Physical-device and child playtests remain open under #20. In particular, ask whether a new player can find the stamp book, explain how to earn a stamp and choose to play another day.
