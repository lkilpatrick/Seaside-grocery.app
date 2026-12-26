# Models: sources and licences

Every 3D model in the game was **made for this game**. The shapes, colours, labels and animations come from the Python scripts in `tools/blender/`, run with headless Blender (`bpy` 5.3.1). Nothing was downloaded, traced or converted from another pack, and no character copies or imitates one from a show or studio. `tools/blender/README.md` says how to rebuild them.

| Pack | Version | Source | Licence |
|---|---|---|---|
| Seaside Originals | 1 | https://github.com/lkilpatrick/Seaside-grocery.app (`tools/blender/`) | Made for this game |

- `tools/blender/people.py` makes the eight people. Their faces, hair and clothes are painted by the game (`public/render/paint.js`).
- `tools/blender/things.py` makes the products, fixtures and decor, and paints the one colour sheet they share (`Textures/anime.png`, the same picture in each folder). The words on the labels (MILK, PEAS, FIZZ, HONEY) are drawn with the font that comes with Pillow.
- Blender itself is GPL software, but the files made with it belong to whoever made them (https://www.blender.org/about/license/).

Up to version 0.35.0 the game used CC0 models by Kenney, Quaternius and KayKit. None of those files are left; they and their licence texts are in the git history.

Drawn by the game itself, without a model: **T-shirt**, **Sunscreen** and the **Mia Kingtide book** (see `fallbacks` in `manifest.json`).

## Inventory (from `npm run assets:inventory`)
| Game asset | File | Source file (pack) | Bytes | Triangles | Size in game (m) |
|---|---|---|---:|---:|---|
| product.apple | products/apple.glb | tools/blender/things.py (Seaside Originals 1) | 8384 | 358 | 0.33 × 0.35 × 0.33 |
| product.banana | products/banana.glb | tools/blender/things.py (Seaside Originals 1) | 10004 | 456 | 0.47 × 0.27 × 0.31 |
| product.bread | products/loaf.glb | tools/blender/things.py (Seaside Originals 1) | 7748 | 320 | 0.42 × 0.27 × 0.25 |
| product.bread-round | products/loaf-round.glb | tools/blender/things.py (Seaside Originals 1) | 10596 | 476 | 0.41 × 0.2 × 0.41 |
| product.milk | products/carton.glb | tools/blender/things.py (Seaside Originals 1) | 6424 | 190 | 0.2 × 0.42 × 0.2 |
| product.peas | products/can-open.glb | tools/blender/things.py (Seaside Originals 1) | 12156 | 432 | 0.27 × 0.34 × 0.27 |
| product.icecream | products/ice-cream-cup.glb | tools/blender/things.py (Seaside Originals 1) | 17168 | 638 | 0.28 × 0.43 × 0.27 |
| product.fish | products/fish.glb | tools/blender/things.py (Seaside Originals 1) | 19176 | 592 | 0.49 × 0.28 × 0.25 |
| fixture.shelf | fixtures/shelf-boxes.glb | tools/blender/things.py (Seaside Originals 1) | 29248 | 832 | 1.8 × 1.68 × 2.8 |
| fixture.register | fixtures/cash-register.glb | tools/blender/things.py (Seaside Originals 1) | 32300 | 928 | 2.5 × 1.3 × 1.3 |
| fixture.freezer | fixtures/freezer.glb | tools/blender/things.py (Seaside Originals 1) | 33540 | 1596 | 2.4 × 0.84 × 0.9 |
| fixture.shells | fixtures/display-shells.glb | tools/blender/things.py (Seaside Originals 1) | 43132 | 1904 | 0.8 × 0.91 × 0.8 |
| fixture.basket | fixtures/shopping-basket.glb | tools/blender/things.py (Seaside Originals 1) | 13644 | 602 | 0.37 × 0.33 × 0.28 |
| fixture.fruit-display | fixtures/display-fruit.glb | tools/blender/things.py (Seaside Originals 1) | 43432 | 1914 | 0.46 × 0.72 × 0.46 |
| character.sundress | characters/sundress.glb | tools/blender/people.py (Seaside Originals 1) | 272452 | 4808 | 0.91 × 1.73 × 0.48 |
| character.twintails | characters/twintails.glb | tools/blender/people.py (Seaside Originals 1) | 306872 | 5804 | 0.91 × 1.73 × 0.43 |
| character.bob | characters/bob.glb | tools/blender/people.py (Seaside Originals 1) | 300164 | 5580 | 0.91 × 1.74 × 0.48 |
| character.spiky | characters/spiky.glb | tools/blender/people.py (Seaside Originals 1) | 337308 | 6640 | 0.91 × 1.83 × 0.55 |
| character.fluffy | characters/fluffy.glb | tools/blender/people.py (Seaside Originals 1) | 289532 | 5246 | 0.91 × 1.74 × 0.5 |
| character.grandpa | characters/grandpa.glb | tools/blender/people.py (Seaside Originals 1) | 331912 | 6508 | 0.91 × 1.76 × 0.46 |
| character.worker-female | characters/worker-female.glb | tools/blender/people.py (Seaside Originals 1) | 305692 | 5996 | 0.91 × 1.73 × 0.72 |
| character.worker-male | characters/worker-male.glb | tools/blender/people.py (Seaside Originals 1) | 321324 | 6496 | 0.91 × 1.78 × 0.58 |
| decor.crate-tomatoes | decor/crate-tomatoes.glb | tools/blender/things.py (Seaside Originals 1) | 40532 | 1742 | 0.54 × 0.27 × 0.54 |
| decor.crate-carrots | decor/crate-carrots.glb | tools/blender/things.py (Seaside Originals 1) | 28896 | 1220 | 0.54 × 0.27 × 0.55 |
| decor.crate-onions | decor/crate-onions.glb | tools/blender/things.py (Seaside Originals 1) | 43336 | 1418 | 0.54 × 0.3 × 0.54 |
| decor.crate-potatoes | decor/crate-potatoes.glb | tools/blender/things.py (Seaside Originals 1) | 22704 | 932 | 0.54 × 0.27 × 0.54 |
| decor.crate-lettuce | decor/crate-lettuce.glb | tools/blender/things.py (Seaside Originals 1) | 32880 | 1436 | 0.54 × 0.3 × 0.54 |
| decor.crate | decor/crate.glb | tools/blender/things.py (Seaside Originals 1) | 10588 | 284 | 0.54 × 0.22 × 0.54 |
| decor.jar-a-medium | decor/jar-a-medium.glb | tools/blender/things.py (Seaside Originals 1) | 7072 | 232 | 0.15 × 0.2 × 0.15 |
| decor.jar-b-small | decor/jar-b-small.glb | tools/blender/things.py (Seaside Originals 1) | 7072 | 232 | 0.17 × 0.17 × 0.17 |
| decor.cactus-small-a | decor/cactus-small-a.glb | tools/blender/things.py (Seaside Originals 1) | 19056 | 692 | 0.21 × 0.3 × 0.2 |
| decor.pictureframe-large-a | decor/pictureframe-large-a.glb | tools/blender/things.py (Seaside Originals 1) | 7832 | 332 | 0.81 × 0.96 × 0.08 |
| decor.pictureframe-medium | decor/pictureframe-medium.glb | tools/blender/things.py (Seaside Originals 1) | 7828 | 332 | 0.56 × 0.72 × 0.08 |
| decor.pictureframe-small-a | decor/pictureframe-small-a.glb | tools/blender/things.py (Seaside Originals 1) | 7832 | 332 | 0.4 × 0.48 × 0.08 |
| decor.shelf-a-small | decor/shelf-a-small.glb | tools/blender/things.py (Seaside Originals 1) | 6664 | 276 | 0.9 × 0.31 × 0.38 |
| decor.book-set | decor/book-set.glb | tools/blender/things.py (Seaside Originals 1) | 12104 | 340 | 0.27 × 0.21 × 0.15 |
| product.carrot | products/carrot.glb | tools/blender/things.py (Seaside Originals 1) | 13780 | 620 | 0.45 × 0.18 × 0.2 |
| product.tomato | products/tomato.glb | tools/blender/things.py (Seaside Originals 1) | 10200 | 448 | 0.32 × 0.27 × 0.3 |
| product.strawberry | products/strawberry.glb | tools/blender/things.py (Seaside Originals 1) | 19216 | 832 | 0.35 × 0.27 × 0.27 |
| product.lemon | products/lemon.glb | tools/blender/things.py (Seaside Originals 1) | 8660 | 344 | 0.42 × 0.22 × 0.3 |
| product.pineapple | products/pineapple.glb | tools/blender/things.py (Seaside Originals 1) | 13620 | 604 | 0.23 × 0.47 × 0.24 |
| product.watermelon | products/watermelon.glb | tools/blender/things.py (Seaside Originals 1) | 13740 | 552 | 0.4 × 0.32 × 0.41 |
| product.croissant | products/croissant.glb | tools/blender/things.py (Seaside Originals 1) | 12748 | 440 | 0.34 × 0.14 × 0.19 |
| product.donut | products/donut-sprinkles.glb | tools/blender/things.py (Seaside Originals 1) | 14060 | 584 | 0.36 × 0.28 × 0.34 |
| product.cupcake | products/cupcake.glb | tools/blender/things.py (Seaside Originals 1) | 14132 | 534 | 0.23 × 0.35 × 0.22 |
| product.cookie | products/cookie-chocolate.glb | tools/blender/things.py (Seaside Originals 1) | 15792 | 696 | 0.34 × 0.23 × 0.31 |
| product.cheese | products/cheese.glb | tools/blender/things.py (Seaside Originals 1) | 9916 | 332 | 0.39 × 0.17 × 0.29 |
| product.egg | products/egg.glb | tools/blender/things.py (Seaside Originals 1) | 16204 | 668 | 0.4 × 0.19 × 0.27 |
| product.soda | products/soda-can.glb | tools/blender/things.py (Seaside Originals 1) | 13068 | 448 | 0.21 × 0.34 × 0.21 |
| product.honey | products/honey.glb | tools/blender/things.py (Seaside Originals 1) | 16456 | 650 | 0.27 × 0.42 × 0.27 |
| product.coconut | products/coconut-half.glb | tools/blender/things.py (Seaside Originals 1) | 10648 | 428 | 0.34 × 0.26 × 0.37 |
| product.mussel | products/mussel-open.glb | tools/blender/things.py (Seaside Originals 1) | 22144 | 848 | 0.43 × 0.26 × 0.43 |
| decor.palm | decor/palm.glb | tools/blender/things.py (Seaside Originals 1) | 26316 | 840 | 3.87 × 4.82 × 3.92 |
