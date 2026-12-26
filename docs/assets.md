# 3D models (issue #17)

The shop draws everything with simple shapes, and swaps in our own Blender models when they load (see `docs/anime-look.md` for the style and `tools/blender/README.md` for how they are made). The models are **only looks**: slot positions, picking, paths, shelf space, register spots, save IDs and prices all come from the simulation and the layout, never from a model.

## Where things live
- `public/assets/<kind>/name.glb`: the runtime models. Kinds: `products/`, `fixtures/`, `characters/`, `decor/`. Products, fixtures and decor share one painted colour sheet, `Textures/anime.png` beside them, so a whole shelf draws with one material.
- `public/assets/manifest.json`: the registry.
  - `assets`: one entry per model, with a stable game ID (`kind.name`), `url`, source `pack` and `file` (for our own models, the script in `tools/blender/` that makes it), `scale`, `rotationY` (radians), `offset` [x,y,z] in metres, `bounds` (size in game, metres) and `tris`. Characters also list `animations` (game role to clip name), `palette` (the colours a person can change) and `art` (which face and print to paint).
  - `products`: product `type` (from `sim/catalog.js`) to asset ID. A product type that is missing keeps its drawn shape.
  - `fallbacks`: why a thing keeps its drawn shape.
  - `budget`: byte limits per kind and in total.
- `public/render/assets.js`: the loader. One request per URL per session (cached promise), at most 4 at a time, a time limit per model, and copies that share geometry, materials and textures. A failed, missing or slow model logs one warning and the game keeps the drawn shape.
- `public/render/paint.js`: paints one small picture per person (eyes, brows, mouth, blush, hair shine, clothes). Its layout must match `tools/blender/atlas.py`.
- `public/render/manifest.js`: checks the registry (pure, used by the unit tests).
- `public/assets/LICENSES.md`: sources, licence, download date, changes, and the inventory table.

## Units and conventions
1 unit is 1 metre, +y is up. Models rest on y=0 with their origin at the centre of the base, so `offset` is usually [0,0,0]. The game parents each copy under its own logical node (the shelf slot, the hand, the belt spot), so the model only needs to fit inside that footprint.

## Change the apple (worked example)
1. Edit `apple(t)` in `tools/blender/things.py`. Colours come from the names in `COLORS` at the top.
2. Build it: `python tools/blender/things.py public/assets apple` (setup in `tools/blender/README.md`).
3. Run `npm run assets:inventory` (fills in the real bounds and triangles; check the size in game is about 0.3 m) and copy the new table into `public/assets/LICENSES.md`.
4. Run `npm run check:assets`, `npm run test:unit` and `npm run sw`.
5. Look at it: the shelf, a shopper's basket on the belt, and the possessed worker's hand all use the same model. `game.html?assets=off` shows the drawn shapes for comparison.

To add a model instead, write a new function with `@thing('products')` above it, and add an entry to `manifest.json`: `"product.pear": { "url": "products/pear.glb", "pack": "seaside-originals", "file": "tools/blender/things.py", "scale": 1, "rotationY": 3.14159, "offset": [0,0,0], "bounds": [1,1,1], "tris": 1 }`. Products are turned round (`rotationY`) so their labels face the shopper. A pack from Kenney, Quaternius or KayKit (CC0) is still allowed: the checks accept either an official CC0 pack or our own.

No simulation file changes. The SKU, price and stock stay the same.

**Second replacement:** the round loaf is already registered as `product.bread-round`. Change `"bread": "product.bread"` to `"bread": "product.bread-round"` and reload.

## Fixtures and characters
Same pattern: add the file under `fixtures/` or `characters/`, register it, and map it in `fixtures` or `characters` in the manifest. Fixtures must fit the footprint from `sim/layout.js` (`sizeOf`), with slots at their existing heights. Characters list the clips for idle, walk, carry and serve; the clip names must exist in the file (`npm run check:assets` checks).

## Turning it off
`game.html?assets=off` skips the models (useful for before/after screenshots and slow devices).

### Character models

Register each GLB under `character.*` and list it in `characters.shoppers` or map a staff role to it. Fit the model to roughly 1.78 m with its feet at the origin and its face pointing toward +Z in the shop. Map `idle`, `walk`, `carry` and `serve` to the exact GLB clip names. The optional `wave` clip plays for cheers and farewells. Verify that clips leave horizontal position to the simulation.

The cashier and the clerk have their own bodies (`worker-female`, `worker-male`). `paintPerson()` in `public/render/people.js` paints each look once and shares it between people who match; the picture is freed when the last one leaves. Run the asset inventory and the character browser tests after a change.

### Fixture models

Use the fixture kind in `manifest.fixtures` to share a model between the shop and the Build preview. Register the source pack, filename, pivot and rotation. Check the footprint with `sizeOf` and stock heights with `slotsOfFixture` in `public/sim/layout.js`.

`fit()` in `tools/blender/things.py` stretches a fixture to exactly its floor space. The double-sided shelf is oriented along Z at rotation zero and measures 1.8 by 2.8 metres, with decks at 0.52, 1.00 and 1.48 metres. The checkout is 2.5 by 1.3 with its belt near 1.14 metres (the game lowers it to 78% and adds the screen), and the freezer is 2.4 by 0.9 with its stock surface near 0.84 metres.

Run `npm run assets:inventory` and update the asset ledger, then check the layout from above and in first person. Turn a build preview, confirm its validity colour and place it. Check that products still sit on their slots when the fixture moves, rotates or reloads.
