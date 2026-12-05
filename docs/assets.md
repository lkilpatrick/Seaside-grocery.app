# Curated 3D art (issue #17)

The shop draws everything with simple shapes, and swaps in curated Kenney models (CC0) when they load. The models are **only looks**: slot positions, picking, paths, shelf space, register spots, save IDs and prices all come from the simulation and the layout, never from a model.

## Where things live
- `public/assets/<kind>/name.glb`: the runtime models. Kinds: `products/`, `fixtures/`, `characters/`, `environment/`. Each folder has the pack's `Textures/colormap.png` and its licence text.
- `public/assets/manifest.json`: the registry.
  - `assets`: one entry per model, with a stable game ID (`kind.name`), `url`, source `pack` and `file`, `scale`, `rotationY` (radians), `offset` [x,y,z] in metres, `bounds` (size in game, metres) and `tris`. Characters also list `animations` (game role to clip name).
  - `products`: product `type` (from `sim/catalog.js`) to asset ID. A product type that is missing keeps its drawn shape.
  - `fallbacks`: why a thing keeps its drawn shape.
  - `budget`: byte limits per kind and in total.
- `public/render/assets.js`: the loader. One request per URL per session (cached promise), at most 4 at a time, a time limit per model, and copies that share geometry, materials and textures. A failed, missing or slow model logs one warning and the game keeps the drawn shape.
- `public/render/manifest.js`: checks the registry (pure, used by the unit tests).
- `public/assets/LICENSES.md`: sources, licence, download date, changes, and the inventory table.

## Units and conventions
1 unit is 1 metre, +y is up. Kenney models rest on y=0 with their origin at the centre of the base, so `offset` is usually [0,0,0]. The game parents each copy under its own logical node (the shelf slot, the hand, the belt spot), so the model only needs to fit inside that footprint.

## Replace the apple (worked example)
1. Copy the new model to `public/assets/products/` (for example `apple-green.glb`). If it uses an external image, put it in `products/Textures/`.
2. In `manifest.json`, add an entry `"product.apple-green": { "url": "products/apple-green.glb", "pack": "food-kit", "file": "Models/GLB format/apple-green.glb", "scale": 1.7, "rotationY": 0, "offset": [0,0,0], "bounds": [0,0,0], "tris": 0 }` and point `"products": { "apple": "product.apple-green" }`.
3. Run `npm run assets:inventory` (fills in the real bounds and triangles; check the size in game is about 0.3 m) and add the file to `public/assets/LICENSES.md`.
4. Run `npm run check:assets` and `npm run test:unit`.
5. Look at it: the shelf, a shopper's basket on the belt, and the possessed worker's hand all use the same model. `game.html?assets=off` shows the drawn shapes for comparison.

No simulation file changes. The SKU, price and stock stay the same.

**Second replacement:** the round loaf is already registered as `product.bread-round`. Change `"bread": "product.bread"` to `"bread": "product.bread-round"` and reload.

## Fixtures and characters
Same pattern: add the file under `fixtures/` or `characters/`, register it, and map it in `fixtures` or `characters` in the manifest. Fixtures must fit the footprint from `sim/layout.js` (`sizeOf`), with slots at their existing heights. Characters list the clips for idle, walk, carry and serve; the clip names must exist in the file (`npm run check:assets` checks).

## Turning it off
`game.html?assets=off` skips the models (useful for before/after screenshots and slow devices).

### Character models

Register each GLB under `character.*` and list it in `characters.shoppers` or map a staff role to it. Fit the model to roughly 1.78 m with its feet at the origin and its face pointing toward +Z in the shop. Map `idle`, `walk`, `carry` and `serve` to the exact GLB clip names. The optional `wave` clip plays for cheers and farewells. Verify that clips leave horizontal position to the simulation.

The cashier and clerk share the worker GLB. The role materials use recolored copies of the original palette for the body mesh. If the worker GLB changes, check its body mesh name and outfit UVs against those textures. Run the asset inventory and targeted character browser tests.

### Fixture models

Use the fixture kind in `manifest.fixtures` to share a model between the shop and the Build preview. Register the source pack, filename, pivot and rotation. Check the footprint with `sizeOf` and stock heights with `slotsOfFixture` in `public/sim/layout.js`.

The adapted Mini Market GLBs contain the first fixture mesh from each source. Remove the display bread and spare stock nodes from the source before fitting. The double-sided shelf is oriented along Z at rotation zero and measures 1.8 by 2.8 metres. Align its three decks at 0.52, 1.00 and 1.48 metres. Fit the checkout and freezer to 2.5 by 1.3 and 2.4 by 0.9 metres. Keep the checkout belt surface near 1.14 metres and the freezer stock surface near 0.84 metres. Export GLB with the pack's palette beside it.

Run `npm run assets:inventory` and update the asset ledger, then check the layout from above and in first person. Turn a build preview, confirm its validity colour and place it. Check that products still sit on their slots when the fixture moves, rotates or reloads.
