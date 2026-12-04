# Seaside Groceries
A first-person browser supermarket game designed with Mia.

## Prototype
Run `python3 -m http.server 8000 --directory public` and open http://localhost:8000/. Read the homepage tutorial and select Play game to enter the game. Requires internet to load Babylon.js.
Walk with WASD or arrow keys, drag to look, and use E or Interact near shelves and checkout. Touch controls are included. Enter the correct payment total or change. Return Home or reload to start a fresh session; progress is not saved.

Future milestones: cel-shaded characters with animated hands and feet, autonomous customers, stock clerks and cashiers, payroll, inventory purchasing, wall expansion buttons, equipment upgrades and self-checkouts. All money is fictional.

## Deployment
Connect this repository to Cloudflare Workers Builds. Production branch: `main`. Root: repository root. Build command: blank. Deploy command: `npx wrangler deploy`. Only `public/` is published. For local preview, run `python3 -m http.server 8000 --directory public`.
