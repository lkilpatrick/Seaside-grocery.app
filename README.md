# Seaside Groceries
A first-person browser supermarket game designed with Mia.

## Prototype
Run `python3 -m http.server 8000 --directory public` and open http://localhost:8000/. Read the homepage tutorial and select Play game to enter the game. Requires internet to load Babylon.js.
Version 0.3.0 (Seaside Days): customers walk in through sliding doors with their own hats and outfits and wait at the register with a speech bubble. Each day has a customer goal, a patience bar, a tip jar, first-try streaks, three-star ratings and an end-of-day upgrade shop (shop bell, bunting and fairy lights, speedy sneakers, fish tank, ice cream freezer). After the two tutorial customers, orders are random and get bigger each day, and later days pay with $10 and $20 notes. Also new: lower shelves you can see over, a whale mobile, animated waves, confetti and helpful hints after two wrong answers. Walk with WASD or arrows, hold Shift for faster walking, drag to look, and use E or Interact near shelves and checkout. Progress (day, store money and upgrades) is saved in the browser at the end of each day. Use "Start a brand new shop" on the homepage to reset.

Future milestones: polished character animation, autonomous customers, stock clerks and cashiers, payroll, inventory purchasing, wall expansion buttons, equipment upgrades and self-checkouts. All money is fictional.

## Deployment
Connect this repository to Cloudflare Workers Builds. Production branch: `main`. Root: repository root. Build command: blank. Deploy command: `npx wrangler deploy`. Only `public/` is published. For local preview, run `python3 -m http.server 8000 --directory public`.
