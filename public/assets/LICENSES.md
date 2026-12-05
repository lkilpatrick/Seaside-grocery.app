# Curated art: sources and licences

All models here come from official Kenney packs, released under **Creative Commons CC0 1.0** (public domain, https://creativecommons.org/publicdomain/zero/1.0/). Credit is optional; we credit Kenney (www.kenney.nl) gladly. Each pack's own licence text is kept next to its files.

| Pack | Version | Official page | Downloaded | Licence text |
|---|---|---|---|---|
| Kenney Food Kit | 2.0 (26 June 2024) | https://kenney.nl/assets/food-kit | 4 December 2026, from Kenney's OpenGameArt upload (kenney_food-kit.zip) | products/Food-Kit-License.txt |
| Kenney Mini Market | 1.0 | https://kenney.nl/assets/mini-market | 5 December 2026, from Kenney's OpenGameArt upload (kenney_mini-market.zip) | fixtures/License.txt |
| Kenney Mini Characters | 2.0 | https://kenney.nl/assets/mini-characters | 5 December 2026, from Kenney's OpenGameArt upload (kenney_mini-characters_2.0.zip) | characters/License.txt |

kenney.nl itself was not reachable from the build machine, so the same zips were taken from Kenney's own OpenGameArt account (uploader: Kenney), which lists them as CC0.

## Modifications
- The worker body uses two copies of the Mini Characters palette. Only the blue outfit swatch is replaced, with teal for cashiers and orange for clerks.
- Products, character GLBs, the shopping basket and the fruit display are copied unchanged. Each pack keeps its own `Textures/colormap.png`.
- The shelf and seashell display omit the source props. The shelf has a third deck at the existing slot height. Shelf, register, freezer and display geometry are fitted to the shop dimensions.
- In the game, the glTF material is copied to a simple lit material (same texture) so it matches the shop's lighting. Size and turn are set in `manifest.json`, not in the files.

## Inventory (from `npm run assets:inventory`)
| Game asset | File | Source file (pack) | Bytes | Triangles | Size in game (m) |
|---|---|---|---:|---:|---|
| product.apple | products/apple.glb | Models/GLB format/apple.glb (Kenney Food Kit 2.0) | 14376 | 136 | 0.33 × 0.32 × 0.33 |
| product.banana | products/banana.glb | Models/GLB format/banana.glb (Kenney Food Kit 2.0) | 12348 | 104 | 0.11 × 0.16 × 0.5 |
| product.bread | products/loaf.glb | Models/GLB format/loaf.glb (Kenney Food Kit 2.0) | 9464 | 116 | 0.41 × 0.31 × 0.26 |
| product.bread-round | products/loaf-round.glb | Models/GLB format/loaf-round.glb (Kenney Food Kit 2.0) | 11112 | 116 | 0.46 × 0.18 × 0.31 |
| product.milk | products/carton.glb | Models/GLB format/carton.glb (Kenney Food Kit 2.0) | 9352 | 94 | 0.17 × 0.45 × 0.17 |
| product.peas | products/can-open.glb | Models/GLB format/can-open.glb (Kenney Food Kit 2.0) | 18428 | 216 | 0.28 × 0.39 × 0.28 |
| product.icecream | products/ice-cream-cup.glb | Models/GLB format/ice-cream-cup.glb (Kenney Food Kit 2.0) | 7796 | 68 | 0.36 × 0.32 × 0.42 |
| product.fish | products/fish.glb | Models/GLB format/fish.glb (Kenney Food Kit 2.0) | 31672 | 233 | 0.14 × 0.23 × 0.43 |
| character.female-a | characters/character-female-a.glb | Models/GLB format/character-female-a.glb (Kenney Mini Characters 2.0) | 269200 | 924 | 2.52 × 1.78 × 1.15 |
| character.female-c | characters/character-female-c.glb | Models/GLB format/character-female-c.glb (Kenney Mini Characters 2.0) | 249904 | 780 | 1.76 × 1.78 × 1.15 |
| character.male-a | characters/character-male-a.glb | Models/GLB format/character-male-a.glb (Kenney Mini Characters 2.0) | 245232 | 771 | 2.03 × 1.78 × 0.9 |
| character.male-d | characters/character-male-d.glb | Models/GLB format/character-male-d.glb (Kenney Mini Characters 2.0) | 243700 | 759 | 1.89 × 1.78 × 0.84 |
| character.worker | characters/character-worker.glb | Models/GLB format/character-worker.glb (Kenney Mini Characters 2.0) | 260236 | 893 | 1.66 × 1.78 × 1 |
| fixture.shelf | fixtures/shelf-boxes.glb | Models/GLB format/shelf-boxes.glb (Kenney Mini Market 1.0) | 30220 | 204 | 1.8 × 1.68 × 2.8 |
| fixture.register | fixtures/cash-register.glb | Models/GLB format/cash-register.glb (Kenney Mini Market 1.0) | 20284 | 203 | 2.5 × 1.93 × 1.3 |
| fixture.freezer | fixtures/freezer.glb | Models/GLB format/freezer.glb (Kenney Mini Market 1.0) | 16912 | 180 | 2.4 × 0.84 × 0.9 |
| fixture.shells | fixtures/display-bread.glb | Models/GLB format/display-bread.glb (Kenney Mini Market 1.0) | 11028 | 98 | 0.8 × 0.82 × 0.8 |
| fixture.basket | fixtures/shopping-basket.glb | Models/GLB format/shopping-basket.glb (Kenney Mini Market 1.0) | 25864 | 288 | 0.35 × 0.25 × 0.35 |
| fixture.fruit-display | fixtures/display-fruit.glb | Models/GLB format/display-fruit.glb (Kenney Mini Market 1.0) | 62976 | 650 | 0.43 × 0.37 × 0.43 |

Products drawn by the game itself because no approved pack has them: **T-shirt** and **Sunscreen** (see `fallbacks` in `manifest.json`).
