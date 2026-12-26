# Changelog

Every version of Seaside Groceries, newest first. The game shows a short "What's new" card after an update (`public/whats-new.js`).

## 0.36.1 · Pelly’s new look

- **Menus on phones and tablets.** Use × to close a menu, even after scrolling. Find the team and shelves in Shop list. Keep the checkout keypad, order total and walking controls in reach when you turn the screen. Hide a day report and open it again before starting tomorrow.
- **Extra checkouts.** Select Checkout 2 or 3 to see who’s serving, assign a free cashier or open Staff. The same numbers appear in Build and Shop list.
- **Stock orders.** Drafts keep the boxes you can still order and explain what changed after you sell a shelf. Suggestions stop when the delivery van is full.
- **Easier building.** See every fixture at once. Swipe through shelf groceries or use the arrows. Turn, Place and Cancel stay in reach on a sideways phone.
- **A steadier walk.** Customers and staff turn to face their path. Children take slower, longer steps and step aside when a grown-up turns back.
- **Day 1 shopping.** Sam asks for the missing item by name. Tap the shelf shortcut to help, or let Sam find the rest.
- **A new welcome.** A painted shop on the pier fits phones and wide screens. Play or continue in one tap, with your day and cash visible. How to play, Math practice and My shop are close by. On a slow connection, the menu remembers your first tap while it loads.
- **Meet Pelly.** Your guide has a matching portrait in lessons, tips and the home guide. Try all five feather colours and hat choices while the shop is paused. Save when you are ready, or cancel. Open Your guide in Shop list even after the lessons end.
- **Shop postcards.** Older shops and backups show their real status. Picking a different file or closing the window clears the previous import prompt. Erasing a shop keeps practice stickers.
- **Practice.** A quick double tap counts just once. Switching levels starts a fresh question.

## 0.36.0 · Seaside stamp book

- **Seaside stamp book.** After the lessons, try a new challenge each day from Day 5. Pick orders, make bargains, solve checkout questions or let the team help. Collect six sea creatures to fill a page.
- **Safer saves.** The fish tank no longer resets a custom layout. Large shops keep empty shelf spaces, and both Auto serve buttons remember your choice.
- **Fair checkouts.** Undo updates the receipt, shoppers skip every overpriced item and the day ends even if the last visitor leaves empty-handed.
- **Helpful reports.** See your own math results and the team’s speed separately. Prices, customer reviews, guide prizes and paydays now reflect what happened in the shop.
- **Small screens.** On narrow phones the day and goal stay visible, and Auto serve leaves room for Undo.
- **Happier helpers.** Short shifts no longer count as missed breaks. Cashiers cover days off and give back the checkout when a teammate returns.

- **A new anime look:** the shop is drawn like an anime now, with clean light and shade, soft coloured lines and bright seaside colours instead of comic-book dots.
  - **New people:** six shoppers and two helpers made for this game in Blender, with big painted eyes, shiny hair and their own outfits.
  - **New groceries:** all the modelled products have new shapes and hand-drawn labels, on new striped shelves, with a new checkout, freezer, seashell table, basket and fruit barrel.
  - **New scenery:** painted clouds and a sparkling sea in the windows, a brighter beach with new palms, and sunlight falling through the windows onto the floor. The windows turn golden at sunset.
  - **Fixed:** the wallpaper on the side walls was lying on its side.
  - The **Classic 3D look** in Settings still works, with the new models.
  - **Light to draw:** the new models are kept small and never draw their hidden insides, so slower tablets keep up. The shop also draws faster than before: the lines, colours, floor and beach take much less work, and a very slow device draws the 3D picture with slightly fewer dots.
  - For builders: every model comes from a script in `tools/blender/`, so none of the downloaded packs are needed any more. See `docs/anime-look.md`.
- **Google Analytics:** the live site (seaside-grocery.app only) now counts visits with Google Analytics 4 and a few game events: days finished, checkout math right or wrong, staff hired, stock ordered, things built, rooms and upgrades bought, Auto serve, Take control, Walk in and manager view, guide steps, practice answers and stickers, and shop postcards. No names or typed text are sent, Google signals and ad personalization are off, and nothing loads on localhost or in browser tests. The privacy notes on the home page now say so.
- **Play offline:** Babylon.js now comes with the game (`public/vendor/`) instead of from another website, and after the first visit a service worker keeps the whole game on the device, so it opens without internet.
- **Under the hood:** the README is now a short guide, and this changelog holds the release notes. `public/sim/commands.js` is split into one file per part of the shop in `public/sim/commands/`, and build mode, ordering, the staff room and the end of day moved out of `public/game.js` into `public/ui/`. Nothing changes in the game.

## 0.35.0 · Breaks and days off (Mia's idea)

Helpers need rest too. Look after your team as well as your customers.
- **Energy and happiness:** every helper (Pip too) has energy and happiness, shown in the Staff room as words and icons (😊 Happy, 🙂 Okay, 😟 Unhappy; ⚡ Full of energy, 🔋 A bit tired, 🪫 Tired). Working uses energy. A tired helper works a little slower and says "I could use a break."
- **Breaks:** tap ☕ Break now in the Staff room or on a helper's card. A customer being served goes back to the front of the line, a box goes back to the storeroom, and if another cashier is free they look after the register. The helper rests by the Staff only door for 20 seconds, then goes back to their job. **Auto breaks** (on to start with) sends one tired helper at a time on a short break once a day. Breaks are paid.
- **Days off:** tap 🏖️ Day off to give a helper tomorrow off. Before you do, the Staff room says who will cover, or that nobody else can (so you serve customers yourself, hire someone, or accept a slower day). On their day off the helper stays home and comes back the next day full of energy and happier. **Plan days off for me** (off to start with) does this for whoever has worked the longest. Days off are not paid, but paydays still happen on them.
- **Looking after people:** a day with a break makes a helper a bit happier; a long day without one, or more than six days in a row without a day off, makes them a bit unhappier. They warn you first ("I haven't had a day off in a while", "I'm thinking about leaving"), at most once a day each. Only after sustained neglect, and after warning you on two earlier days, does a helper decide to leave at closing time. Their pay is settled in full and the day report says why and how to prevent it. Pip never leaves.
- New helpers and helpers from older saves start rested, with a two-day grace period.

## 0.34.0 · Pick your shop

- **26 products** (up from 10): carrots, tomatoes, strawberries, lemons, pineapple, watermelon, croissants, donuts, cupcakes, cookies, cheese, eggs, soda and honey, plus coconuts with the Seaside annex and mussels with the Dock storage. Each has its own Kenney model.
- **Every new shop starts different:** three shelves of products picked at random from everything that needs no upgrade. The first shoppers (Alex and Sam in the tutorial, then everyone on day 1) ask only for those. The first room fits up to three more shelves of your choice (the Shelf card shows how many are left); after that a new room makes space for more. What you build decides what kind of shop it becomes: a fruit stand, a bakery, a deli... The Build menu lists products by department to help plan.
- **Daylight follows the clock:** cool morning light at 9, a high bright sun at midday and a golden sunset at closing, in the sky, the sea haze and the window views too.
- **More varied people:** more skin tones, hair (including a couple of fun dyes), beachy shirts and shorts, sun hats, caps, bucket hats and sunglasses, different heights, and about one shopper in four brings a kid who follows them around.
- **Under the hood:** `game.js` is split into scene modules in `public/render/` (it was about 2,400 lines). Reorder suggestions only list products the shop has a shelf for.

## 0.33.0 · Dressed-up rooms

- **Every bought room is decorated:**
  - Seaside annex: surfboards, bunting, a life ring, a palm painting, and a beach umbrella with a deck chair.
  - Dock storage: a ship's wheel, a fishing net with floats, an anchor painting, a life ring, and barrels with a coiled rope.
  - Garden corner: a flower trellis, a Garden corner sign, flower paintings, and a cluster of pots.
- **Room walls** use the same plank and wallpaper look as the shop.
- **The wall clock follows the day:** 9 o'clock when the shop opens, moving towards 5 as the day's goal fills up (or the visitors come and go). If the annex opens up the clock's wall, the clock moves to the annex.
- **Tests on GitHub:** game time keeps up with real time under automated tests, even when software rendering is slow. Before, slow runners made deliveries miss their test timeouts.

## 0.32.0 · Seaside makeover

The shop looked too plain and too repetitive, so it got an art pass (after looking at how cozy shop games dress their rooms: varied floors, busy walls, props and warm light).
- **Outside:** a sandy beach with the sea on two sides, a plank boardwalk to the door, palm trees and dune grass, fading into a soft sea haze.
- **Floor:** tiles vary in tint, with sea-glass accent tiles, scuffs, patches of sun under the windows and shade along the walls. Bought rooms get varied tiles too.
- **Walls:** wood planks below the rail and striped seaside wallpaper above.
- **Props:** a produce stand of fresh crates under a "Fresh today!" chalkboard, spare crates by the Staff only door, floating shelves with jars and books, four painted pictures (sailboat, lighthouse, whale, shells), a wall clock, a surfboard, cacti on the window sills and a striped rug. Floor props block walking and pack away if you build over them.
- **Shelves look hand-stocked:** every product sits at its own small angle.
- **Warmer light** and a sunnier sky colour.
- New CC0 models from KayKit (Kay Lousberg): see `public/assets/LICENSES.md`.

## 0.31.0 · Clean bubbles

- **No extra thick line around speech bubbles:** the comic ink pass outlined them on top of their own drawn border. Bubbles and stock tags now draw after the ink pass, so they keep just their own border and stay readable even behind a shelf.

## 0.30.0 · Clearer tutorial

From playing the whole tutorial on an iPad:
- **Pelly points at things in the shop:** a bouncing arrow and a pulsing ring mark the register, Pip, the shelf to use or a plot for sale, and the camera glides over if it is off screen.
- **Pelly helps inside screens:** the staff room (interview, pick Stock clerk, Hire), the order screen (+ then pay) and the first checkout ("Tap the numbers, like 3 . 5 0") each show Pelly's line and glow the next button.
- **Hiring a stock clerk can't go wrong:** during that step the clerk job starts picked.
- **One voice at a time:** the hint bar stays quiet while Pelly is talking.
- **Day 1 teaches the math first:** Auto serve appears at Pelly's Auto serve step. As Pip, Pelly suggests trying Checkout before going back; once Pip serves, the last step says to help shoppers find their things.
- **"Open the next day" is at the top** of the closing card, above the upgrades.
- **Restock step** asks for a shelf that is not full (and the arrow picks one).
- **Fixed:** the register screen no longer has the till's little display poking through it.

## 0.29.0 · Easy Auto serve

- **One-tap Auto serve button** under the speed button. On Day 1 it appears (glowing) when Pelly asks you to turn on Auto serve; from Day 2 it is always there when you have a cashier.
- **Taps on cards are never lost:** cards (like the register card) used to rebuild every second or two in a busy shop, and on an iPad a tap that landed during a rebuild did nothing. Now a card holds still while a finger is on it.
- **Touch taps can wiggle a little more** (16 px instead of 9) and still count as a tap.

## 0.28.0 · Book corner

- **Book corner** ($40): appears in the upgrades once the shop has a new room. It brings a box of 8 storybooks; build a Storybook shelf ($8 each) to sell them.
- **A quiet nod to the Mia Kingtide books:** the storybooks are Book 1, *Mia Kingtide: The Octopus' Gift*, with the real cover, and the shop's T-shirts carry the Mia Kingtide wave logo. The game never advertises it: you notice it on the shelf, in the shelf card, or when a shopper says "Ooh, the octopus one!"
- Cover art and logo are from Luke Kilpatrick's own books (`public/art/kingtide/`).

## 0.27.0 · Smoother shop

From a full playtest on an iPad-sized and a phone-sized screen:
- **Smooth walking:** people glide at their real walking pace instead of dashing and stopping ten times a second.
- **No rush during the math:** nobody's patience runs down while the checkout math screen is open, and Day 1's two tutorial shoppers never get tired (they also wait 90 seconds for help instead of 20).
- **Life-sized checkouts:** counters, belts, screens and signs come down to 78% height so cashiers show above them.
- **Finer ink:** the comic outlines are 25% thinner.
- **Easier to read and use:** speech bubbles are twice as big from above; the shelf card closes after Pick 1 and is simpler on Day 1 (no prices yet); in walk-in mode you hear how many are waiting at the register.
- **Phones:** the shop fills the screen held upright, and today's goal stays on screen.
- **One money number for kids** at closing time ("Left over"); profit moved to Grown-up details.
- **Shorter home page:** how to play and the grown-up details fold away.
- **Fixed:** a Safari error when a person's walk blended in.

## 0.26.0 · New people

- **Shoppers and helpers look like people, not blocks:** six cartoon body shapes for shoppers (including an older gentleman) and two for staff, from Quaternius (CC0).
- **Everyone looks a little different:** each person gets their own skin tone, hair, shirt and trousers. Cashiers wear a teal vest and cap, stock clerks wear orange.
- **They walk again:** if your computer or phone has "Reduce motion" turned on, people used to slide around frozen. Now their legs always walk; Reduce motion still calms waves, cheers and camera bob.
- **Clerks carry boxes as they walk,** with a proper carrying walk.

## 0.25.0 · Comic look

- **Bold black ink** around shelves, people and walls, thicker on big screens and still strong from the manager view.
- **Fewer lines inside things:** folds get only a faint line, so the blocky models read as shapes instead of stacks of boxes.
- **Comic colors:** brighter colors, two hard shading steps and halftone dots in the shadows, like a printed comic.
- **Fixed:** a thin gap between the ceiling and the walls that showed as a dotted line.

## 0.24.0 · Drawn look

- **The shop looks hand-drawn:** soft toon shading in three steps (cool sea-teal shade, warm light) and dark teal ink outlines around shelves, people and walls.
- **Signs, labels and speech bubbles stay crisp:** they are not shaded, so prices and words are easy to read.
- **Classic 3D look:** a new switch in Settings turns the drawn look off. It can help on older devices. Add `?look=classic` to the game link to try it once.
- **A little lighter under the hood:** shared materials for the groceries and shelves (18 fewer copies) and spare textures cleaned up.

## 0.23.0 · More checkouts

- **Build a second (and third) checkout** once your shop has a new room: Build → 🛒 Checkout ($120). It needs room for a cashier behind it and a customer in front.
- **Every checkout needs a cashier.** Hire one, and the first free checkout is theirs. You can also tap a cashier and choose "Put on checkout 2", or drag them behind it.
- **One line for everyone:** the person at the front waits for the main register (so you can still do the math there yourself), and the extra checkouts call the next people forward. Each extra cashier serves on their own.
- **Bigger team:** two more staff for every room you buy (up to 10).

## 0.22.0 · Job interviews (Mia's idea)

- **Interview before you hire:** in Staff, tap **💬 Interview**. Ask "What are you best at?" and "Would you like to be paid every week or every month?" (and, if you like, "What job would you most enjoy?").
- **You choose the job:** the game suggests one (⭐) and says why, but you can put anyone at the register or on the shelves. "Not today" is free.
- **What they are good at really matters:**
  - Quick at scanning: serves 25% faster.
  - Friendly with customers: customers tip 25% more.
  - Fast on their feet: walks 30% faster.
  - Great at filling shelves: fills shelves 30% faster.
- **Weekly or monthly pay:** new helpers earn the same each day, but are paid on their payday (every 7 or 30 game days). The Staff room shows what they have earned so far and their next payday. If someone leaves, everything they are owed is paid at closing. Helpers hired before this update keep being paid every day.
- Today's job seekers are now the same people after a reload.

## 0.21.1 · Walking and talking

- **Real walk cycles:** shoppers and staff swing their legs in step as they walk, faster at 2× speed. Before, the walk restarted every few frames, so people looked like they were sliding.
- **Speech bubbles fit:** long messages shrink to fit, or wrap onto two lines, instead of running past the edge of the bubble. Shelf labels, signs and the register screen fit their text the same way.

## 0.21.0 · Start small, grow big

- **A new shop opens with three shelves:** apples, bread and milk. Shoppers only ask for what you sell.
- **More shelves need more room:** the Shelf card in Build mode stays locked (🔒) until you buy a new room. Then you can add shelves for bananas, peas, T-shirts and the new departments, anywhere in the shop. Plants, benches and shell displays can be added any time.
- You can only order things you have a shelf for.
- Shops saved before this update keep the shelves they already have.

## 0.20.1 · Easier building

- **Your spot stays put:** tap (or click) the floor to choose a spot. Moving the mouse to the Place button no longer drags the shelf somewhere else. Tap the same spot again to place it.
- **Keyboard:** Enter places, R turns, the arrow keys nudge, Esc cancels.
- **Lines up with the grid:** everything you build takes whole grid squares, shown as a green (fits) or red (doesn't fit) patch on the floor, and the floor tiles now match the grid.
- While you place something, the build panel shrinks so more of the floor can be tapped.

## 0.20.0 · Ready for opening day

- **Pip remembers Auto serve** when you come back to your shop.
- **No more stuck days:** a full line in a big shop always reaches the counter, and a shop with bare shelves closes at closing time instead of waiting for ever.
- **A helping hand that helps:** if you have no money and nothing to sell, the free box from Harbor Wholesale goes straight onto the shelf when you have no clerk yet.
- **What's new:** after an update, returning players see a short card once.
- The home page gets Babylon.js ready while you read, credits Babylon.js and Kenney, and says there is no tracking.
- Release checks, performance numbers, rollback steps and the playtest plan are in `docs/release.md`.

## 0.19.0 · Your shop is safe

- **Shop postcards:** in Settings or on the home page, save your whole shop to a small file and load it back later (on this device or another). Loading always asks first, and a bad file is turned away kindly.
- **Last saved** shows in Settings, so you know your shop is kept.
- **Safer saves:** every save is checked after it is written, the previous good save is kept as a backup, and a damaged save opens the backup instead.
- **Add to Home Screen:** the game is now installable. iPhone and iPad players get a tip, because Safari can forget a website's saves after a week away.
- Under the hood: save fixtures from v0.3.0 to v0.18.0, randomised book-keeping tests, and WebKit (Safari engine) smoke tests. See `docs/saves.md`.

## 0.18.0 · Your shop, your pace

Play at 1× or 2×, or pause to plan. Open Shop list to find shelves, helpers and the register. Settings on the home page and in the shop let you mute sounds, reduce motion, make text bigger and swap touch controls.

## 0.17.1 · Finishing touches

The shopping basket sits on the counter. Each shelf sign has a support.

## 0.17.0 · A shop makeover

The shop has new shelves, a checkout counter, a freezer, and little displays. You can see the shelf shape as you turn it in Build mode. Thanks to Kenney for Mini Market 1.0 (CC0).

## 0.16.0 · Meet the crew

Shoppers have new outfits and walking animations. Pip wears teal and stock clerks wear orange. Thanks to Kenney for Mini Characters 2.0 (CC0); since v0.26.0 people come from Quaternius's Ultimate Animated Character Pack (CC0).

## 0.15.0 · Fresh from the pack

- **Real little groceries:** apples, bananas, bread, milk, peas, ice cream and fish are now proper 3D models from Kenney's free **Food Kit** (CC0). They show on the shelves, on the checkout belt and in your hand. T-shirts and sunscreen keep their drawn shapes for now (no matching model in the packs).
- The shop is lighter to draw: about half the draw calls and a quarter of the triangles of the drawn shapes.
- If a model cannot load, the game draws that product itself, so the shop always opens. `game.html?assets=off` shows the drawn version.
- Art credit: models by Kenney (www.kenney.nl), CC0. Sources and the replacement steps are in `public/assets/LICENSES.md` and `docs/assets.md`.

## 0.14.0 · Meet your guide

- **Pelly the pelican:** shows new managers around, one short sentence at a time, and highlights the button to press.
  - The steps: look around, tap a shelf, help a shopper, serve at the register, turn on Auto serve, become Pip and come back, finish the day. Later: hire a clerk, restock, order, build, make a profit, grow the shop, and reach 4 shells.
  - Some steps come with a small reward, paid only once.
  - The Staff, Order and Build buttons appear when Pelly gets to them.
- **Make Pelly yours:** tap Pelly to change the name, colour and hat, turn the guide off, or start the lessons again. The home page also has links to play with the guide from the start, or skip it.
- **Practice the math:** on the home page, with no timer: one price, adding up, or giving change. Wrong answers get a hint, and 5 right earns a sticker. Nothing about the player is collected; everything stays on the device.

## 0.13.0 · Seashell ratings

- **Rating:** your shop is rated from 1 to 5 🐚 seashells (shown under "served" at the top, and on the homepage). Tap the shells to see why.
- **What counts:** each day, shoppers rate the shop on finding what they wanted (40), not waiting too long (30), fair prices (20) and right-first-time service (10). The rating moves a little towards that score.
- **Busier shops:** a better rating brings shoppers more often, with a bit more to buy and a slightly bigger daily goal, always within limits.
- **At closing:** three short reviews from real visits, and the one or two most useful tips.
- **Upgrades:**
  - Bunting: shoppers are 30% more patient.
  - Fish tank: 25% bigger tips.
  - Speedy sneakers: you walk 30% faster and helpers 15% faster.
  - Fast scanner (new): serving is 30% faster.
  - Bigger storeroom (new): room for 100 of each product.
  - Ice cream freezer: unlocks ice cream.
  - Shop bell: a cheerful ding.

  Combined bonuses are capped.

## 0.12.0 · Payday and prices

- **Prices:** tap a shelf and use − and + (25¢ steps, from half to double the suggested price). Shoppers show how they feel: 😍 bargain, 🙂 fair, 😬 pricey, and 🙅 for far too pricey, which they won't buy. A basket keeps the price each item was picked at.
- **Wages:** helpers are paid per minute they spend in the shop (about $2 a day; Pip is free), never while paused or building. Payday is at closing time, once. If there isn't enough money, the rest waits for the next payday and cash never goes below zero.
- **The day report:** Money in, Money out and Left over, with "Grown-up details" (cost of the things sold, gross and operating profit, wages, stock bought, building) and a check that it all adds up.
- **Helping hand:** a shop with less than $10 and fewer than 12 things to sell gets a free box of its cheapest product at the start of a day (at most every 3 days).

## 0.11.0 · A bigger shop

Plots for sale sit outside the walls, shown in manager view as dashed "For sale" outlines with a price. Tap one to see what it unlocks and when it's for sale, then tap Buy twice. The wall between opens up and the new floor is empty, ready for Build mode.
- **Seaside annex** (right side, from day 3, $150): unlocks 🧴 sunscreen.
- **Dock storage** (back, from day 4, $200): unlocks 🐟 fresh fish.
- **Garden corner** (from day 5, $120): needs the annex and the dock storage first.

Every product now belongs to a department (Produce, Bakery, Chilled, Pantry, Clothing, Freezer, Beach, Seafood), and shoppers only ask for things you have a shelf for.

## 0.10.0 · Build mode

Tap **🔨 Build** to design your shop. Time stops while you build and a grid appears, with red areas you can't build on (the entrance, the line for the register, behind the counter and in front of the Staff only door).
- **Build:** pick a shelf (and choose what it sells), a potted plant, a bench or a seashell display. Tap the floor to see it there: green means it fits, red tells you why not. Turn it, then press **Place**. With a mouse you can just hover and click.
- **Change:** tap something already built to **Move** it (its stock moves with it), **Turn** it or **Sell** it. Anything built today sells for its full price, older things for three quarters, and a shelf's stock goes back to the storeroom.
- **Undo** works for everything you did since opening Build mode. New shelves start empty, so a stock clerk (or you) needs to fill them. Decorations make shoppers a little more patient.

## 0.9.0 · Ordering stock

Tap **📦 Order** to buy boxes from **Harbor Wholesale**. Each row shows the price of a box, what one unit costs you, what you sell it for and what you keep. It also shows what's on the shelf, in the storeroom and on the way, and a 💡 suggestion when you're running low. Choose boxes with the + and − buttons, then tap the pay button twice to confirm. The van arrives about 30 seconds later, the boxes appear by the Staff only door, and your clerk carries them to the shelves. You can cancel an order before it arrives for your money back (only what hasn't been delivered). **Auto-order** is off unless you switch it on for a product, and it never spends below the amount you choose to keep. The closing-time summary shows what you spent on stock.

## 0.8.0 · Stock

Shelves really run out now. Every item you see on a shelf is one unit: shoppers take them, sales use them up, and empty spots stay empty until someone restocks. A ⚠️ sign means a shelf is down to 3, and "Out of stock" means it's empty. Tap a shelf to see how many are left and in the storeroom, and press **📦 Restock now**. A **stock clerk** fetches boxes from the storeroom (the Staff only door on the left wall) and fills shelves when they're half empty. With no clerk, walk in (or take control of a helper), grab a box at the door and carry it to its shelf. A new shop starts with a stocked storeroom; after that you buy more.

## 0.7.0 · Take control

Tap a helper and choose **🎮 Take control** to become them: the camera glides down into their eyes and you walk the shop as that worker, 25% faster than usual (with their trait and any cheer on top). A cashier can work the register by hand; a stock clerk can pick items for shoppers. Everyone else keeps working. Tap **Return to manager** (or press Escape) and the worker carries on from exactly where you left them.

## 0.6.0 · Staff

Tap **Staff** to see your team and today's job seekers: each has a role (cashier or stock clerk), a trait (Speedy, Friendly, Steady hands, Strong) and a wage preview. Hired helpers walk in from the front door. Tap a helper to cheer them on (a 10-second speed boost), put a cashier on or off the register, rename them, or say goodbye. Press and hold a helper to pick them up, then drop them where they're needed. Pip, your free starter cashier, serves the line when Auto serve is on.

## 0.5.1 · The register

Tap the register to **Serve customer** (do the checkout math for full tips and streaks) or switch on **Auto serve** so Pip, your starter helper, serves the line for smaller tips. A whole day can now be run from the manager view without walking.

## 0.5.0 · Shoppers

Shoppers walk in, browse the shelves and fill their own baskets, then line up at the register, first come first served. Your first two shoppers ask for help (tap the shelf with what they need). Several people shop at once, each with a thought bubble showing what they're looking for. Serve the first in line from the register to do the checkout math.

## 0.4.0 · Manager view

The game opens looking down into the shop (an angled overhead camera, with the ceiling and the nearest walls hidden). Tap a shelf to pick items for the current customer, tap the register to serve, tap a customer to see what they want. Drag to pan, pinch or scroll to zoom, twist or right-drag to orbit, and use Center and Pause. Walk in switches to the first-person view of the same shop at any time.

## 0.3.0 · Seaside Days

Customers walk in through sliding doors with their own hats and outfits and wait at the register with a speech bubble. Each day has a customer goal, a patience bar, a tip jar, first-try streaks, three-star ratings and an end-of-day upgrade shop (shop bell, bunting and fairy lights, speedy sneakers, fish tank, ice cream freezer). After the two tutorial customers, orders are random and get bigger each day, and later days pay with $10 and $20 notes. Also new: lower shelves you can see over, a whale mobile, animated waves, confetti and helpful hints after two wrong answers. Walk with WASD or arrows, hold Shift for faster walking, drag to look, and use E or Interact near shelves and checkout. Progress (day, store money and upgrades) is saved in the browser at the end of each day. Use "Start a brand new shop" on the homepage to reset.

At the time, the plans for later were: polished character animation, autonomous customers, stock clerks and cashiers, payroll, inventory purchasing, wall expansion buttons, equipment upgrades and self-checkouts. All money is fictional.
