# Curated art: sources and licences

All models here come from official Kenney, Quaternius and KayKit packs, released under **Creative Commons CC0 1.0** (public domain, https://creativecommons.org/publicdomain/zero/1.0/). Credit is optional; we credit Kenney (www.kenney.nl) Quaternius (quaternius.com) and Kay Lousberg (KayKit, kaylousberg.com) gladly. Each pack's own licence text is kept next to its files.

| Pack | Version | Official page | Downloaded | Licence text |
|---|---|---|---|---|
| Kenney Food Kit | 2.0 (26 June 2024) | https://kenney.nl/assets/food-kit | 4 December 2026, from Kenney's OpenGameArt upload (kenney_food-kit.zip) | products/Food-Kit-License.txt |
| Kenney Mini Market | 1.0 | https://kenney.nl/assets/mini-market | 5 December 2026, from Kenney's OpenGameArt upload (kenney_mini-market.zip) | fixtures/License.txt |
| Quaternius Ultimate Animated Character Pack | Nov 2019 | https://quaternius.com/packs/ultimatedanimatedcharacter.html | 5 December 2026, from Quaternius's OpenGameArt upload (ultimate_animated_character_pack_by_quaternius.zip, https://opengameart.org/content/animated-characters-pack) | characters/License.txt |
| KayKit Restaurant Bits | 1.0 | https://kaylousberg.itch.io/restaurant-bits | 6 December 2026, from KayKit's official GitHub (KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0) | decor/KayKit-Restaurant-License.txt |
| KayKit Furniture Bits | 1.0 | https://kaylousberg.itch.io/furniture-bits | 6 December 2026, from KayKit's official GitHub (KayKit-Game-Assets/KayKit-Furniture-Bits-1.0) | decor/KayKit-Furniture-License.txt |

kenney.nl itself was not reachable from the build machine, so the same zips were taken from Kenney's own OpenGameArt account (uploader: Kenney), which lists them as CC0.

## Modifications
- People (Quaternius): FBX/Casual_Female.fbx, FBX/Casual_Male.fbx, FBX/Casual2_Female.fbx, FBX/Casual2_Male.fbx, FBX/Casual3_Female.fbx, FBX/OldClassy_Male.fbx, FBX/Worker_Female.fbx and FBX/Worker_Male.fbx were converted to GLB with three.js. Kept clips: Idle, Walk, Walk_Carry, PickUp, Victory. Each body's material colours were baked into one 8 x 1 palette texture (one pixel per colour, in the order listed in `manifest.json`), so a person draws in one call; the game repaints the palette per person for skin, hair, shirt, trousers and staff vests. Meshes were welded, animations resampled and the files quantized with glTF-Transform.
- Products, the shopping basket and the fruit display are copied unchanged. Each pack keeps its own `Textures/colormap.png`.
- The shelf and seashell display omit the source props. The shelf has a third deck at the existing slot height. Shelf, register, freezer and display geometry are fitted to the shop dimensions.
- In the game, the glTF material is copied to a simple lit material (same texture) so it matches the shop's lighting. Size and turn are set in `manifest.json`, not in the files.

- Decor (KayKit): crates, jars, a cactus, picture frames, a wall shelf and books were converted from glTF to GLB with glTF-Transform (textures resized to 256 px, deduplicated, quantized). The game paints its own beach pictures into the frames.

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
| fixture.shelf | fixtures/shelf-boxes.glb | Models/GLB format/shelf-boxes.glb (Kenney Mini Market 1.0) | 30220 | 204 | 1.8 × 1.68 × 2.8 |
| fixture.register | fixtures/cash-register.glb | Models/GLB format/cash-register.glb (Kenney Mini Market 1.0) | 20284 | 203 | 2.5 × 1.93 × 1.3 |
| fixture.freezer | fixtures/freezer.glb | Models/GLB format/freezer.glb (Kenney Mini Market 1.0) | 16912 | 180 | 2.4 × 0.84 × 0.9 |
| fixture.shells | fixtures/display-bread.glb | Models/GLB format/display-bread.glb (Kenney Mini Market 1.0) | 11028 | 98 | 0.8 × 0.82 × 0.8 |
| fixture.basket | fixtures/shopping-basket.glb | Models/GLB format/shopping-basket.glb (Kenney Mini Market 1.0) | 25864 | 288 | 0.35 × 0.25 × 0.35 |
| fixture.fruit-display | fixtures/display-fruit.glb | Models/GLB format/display-fruit.glb (Kenney Mini Market 1.0) | 62976 | 650 | 0.43 × 0.37 × 0.43 |
| character.casual-female | characters/casual-female.glb | FBX/Casual_Female.fbx (Quaternius Ultimate Animated Character Pack Nov 2019) | 404832 | 6614 | about 0.75 × 1.85 × 0.65 (posed) |
| character.casual-male | characters/casual-male.glb | FBX/Casual_Male.fbx (Quaternius Ultimate Animated Character Pack Nov 2019) | 399676 | 6492 | about 0.75 × 1.85 × 0.65 (posed) |
| character.casual2-female | characters/casual2-female.glb | FBX/Casual2_Female.fbx (Quaternius Ultimate Animated Character Pack Nov 2019) | 409272 | 6748 | about 0.75 × 1.85 × 0.65 (posed) |
| character.casual2-male | characters/casual2-male.glb | FBX/Casual2_Male.fbx (Quaternius Ultimate Animated Character Pack Nov 2019) | 284340 | 3216 | about 0.75 × 1.85 × 0.65 (posed) |
| character.casual3-female | characters/casual3-female.glb | FBX/Casual3_Female.fbx (Quaternius Ultimate Animated Character Pack Nov 2019) | 466084 | 8430 | about 0.75 × 1.85 × 0.65 (posed) |
| character.oldclassy-male | characters/oldclassy-male.glb | FBX/OldClassy_Male.fbx (Quaternius Ultimate Animated Character Pack Nov 2019) | 368288 | 5432 | about 0.75 × 1.85 × 0.65 (posed) |
| character.worker-female | characters/worker-female.glb | FBX/Worker_Female.fbx (Quaternius Ultimate Animated Character Pack Nov 2019) | 383996 | 5852 | about 0.75 × 1.85 × 0.65 (posed) |
| character.worker-male | characters/worker-male.glb | FBX/Worker_Male.fbx (Quaternius Ultimate Animated Character Pack Nov 2019) | 258940 | 2524 | about 0.75 × 1.85 × 0.65 (posed) |

Products drawn by the game itself because no approved pack has them: **T-shirt** and **Sunscreen** (see `fallbacks` in `manifest.json`).
| decor.crate-tomatoes | decor/crate-tomatoes.glb | Assets/gltf/crate_tomatoes.gltf (KayKit Restaurant Bits 1.0) | 88348 | 2072 | 0.54 × 0.25 × 0.54 |
| decor.crate-carrots | decor/crate-carrots.glb | Assets/gltf/crate_carrots.gltf (KayKit Restaurant Bits 1.0) | 75932 | 1752 | 0.54 × 0.26 × 0.54 |
| decor.crate-onions | decor/crate-onions.glb | Assets/gltf/crate_onions.gltf (KayKit Restaurant Bits 1.0) | 74128 | 1652 | 0.54 × 0.25 × 0.54 |
| decor.crate-potatoes | decor/crate-potatoes.glb | Assets/gltf/crate_potatoes.gltf (KayKit Restaurant Bits 1.0) | 53624 | 1068 | 0.54 × 0.26 × 0.54 |
| decor.crate-lettuce | decor/crate-lettuce.glb | Assets/gltf/crate_lettuce.gltf (KayKit Restaurant Bits 1.0) | 80340 | 1980 | 0.54 × 0.27 × 0.54 |
| decor.crate | decor/crate.glb | Assets/gltf/crate.gltf (KayKit Restaurant Bits 1.0) | 38392 | 132 | 0.54 × 0.22 × 0.54 |
| decor.jar-a-medium | decor/jar-a-medium.glb | Assets/gltf/jar_A_medium.gltf (KayKit Restaurant Bits 1.0) | 37468 | 188 | 0.15 × 0.2 × 0.15 |
| decor.jar-b-small | decor/jar-b-small.glb | Assets/gltf/jar_B_small.gltf (KayKit Restaurant Bits 1.0) | 37348 | 192 | 0.17 × 0.17 × 0.17 |
| decor.cactus-small-a | decor/cactus-small-a.glb | Assets/gltf/cactus_small_A.gltf (KayKit Furniture Bits 1.0) | 29016 | 252 | 0.25 × 0.28 × 0.25 |
| decor.pictureframe-large-a | decor/pictureframe-large-a.glb | Assets/gltf/pictureframe_large_A.gltf (KayKit Furniture Bits 1.0) | 24708 | 60 | 0.81 × 0.96 × 0.16 |
| decor.pictureframe-medium | decor/pictureframe-medium.glb | Assets/gltf/pictureframe_medium.gltf (KayKit Furniture Bits 1.0) | 24688 | 60 | 0.56 × 0.72 × 0.16 |
| decor.pictureframe-small-a | decor/pictureframe-small-a.glb | Assets/gltf/pictureframe_small_A.gltf (KayKit Furniture Bits 1.0) | 24696 | 60 | 0.4 × 0.48 × 0.16 |
| decor.shelf-a-small | decor/shelf-a-small.glb | Assets/gltf/shelf_A_small.gltf (KayKit Furniture Bits 1.0) | 29332 | 212 | 0.9 × 0.36 × 0.45 |
| decor.book-set | decor/book-set.glb | Assets/gltf/book_set.gltf (KayKit Furniture Bits 1.0) | 30280 | 196 | 0.31 × 0.2 × 0.15 |
| product.carrot | products/carrot.glb | Models/GLB format/carrot.glb (Kenney Food Kit 2.0) | 16364 | 148 | 0.18 × 0.38 × 0.18 |
| product.tomato | products/tomato.glb | Models/GLB format/tomato.glb (Kenney Food Kit 2.0) | 14084 | 132 | 0.3 × 0.25 × 0.3 |
| product.strawberry | products/strawberry.glb | Models/GLB format/strawberry.glb (Kenney Food Kit 2.0) | 16620 | 156 | 0.17 × 0.26 × 0.17 |
| product.lemon | products/lemon.glb | Models/GLB format/lemon.glb (Kenney Food Kit 2.0) | 11924 | 104 | 0.22 × 0.29 × 0.26 |
| product.pineapple | products/pineapple.glb | Models/GLB format/pineapple.glb (Kenney Food Kit 2.0) | 20248 | 196 | 0.23 × 0.45 × 0.23 |
| product.watermelon | products/watermelon.glb | Models/GLB format/watermelon.glb (Kenney Food Kit 2.0) | 93884 | 1376 | 0.25 × 0.42 × 0.25 |
| product.croissant | products/croissant.glb | Models/GLB format/croissant.glb (Kenney Food Kit 2.0) | 14352 | 162 | 0.28 × 0.15 × 0.38 |
| product.donut | products/donut-sprinkles.glb | Models/GLB format/donut-sprinkles.glb (Kenney Food Kit 2.0) | 20008 | 180 | 0.26 × 0.11 × 0.31 |
| product.cupcake | products/cupcake.glb | Models/GLB format/cupcake.glb (Kenney Food Kit 2.0) | 22724 | 204 | 0.32 × 0.16 × 0.28 |
| product.cookie | products/cookie-chocolate.glb | Models/GLB format/cookie-chocolate.glb (Kenney Food Kit 2.0) | 12344 | 136 | 0.19 × 0.11 × 0.22 |
| product.cheese | products/cheese.glb | Models/GLB format/cheese.glb (Kenney Food Kit 2.0) | 60976 | 576 | 0.38 × 0.12 × 0.38 |
| product.egg | products/egg.glb | Models/GLB format/egg.glb (Kenney Food Kit 2.0) | 6044 | 44 | 0.14 × 0.2 × 0.16 |
| product.soda | products/soda-can.glb | Models/GLB format/soda-can.glb (Kenney Food Kit 2.0) | 16384 | 164 | 0.23 × 0.35 × 0.23 |
| product.honey | products/honey.glb | Models/GLB format/honey.glb (Kenney Food Kit 2.0) | 14888 | 140 | 0.33 × 0.32 × 0.33 |
| product.coconut | products/coconut-half.glb | Models/GLB format/coconut-half.glb (Kenney Food Kit 2.0) | 8308 | 92 | 0.33 × 0.16 × 0.33 |
| product.mussel | products/mussel-open.glb | Models/GLB format/mussel-open.glb (Kenney Food Kit 2.0) | 10216 | 90 | 0.17 × 0.19 × 0.26 |
