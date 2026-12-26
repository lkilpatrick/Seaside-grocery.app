# The anime look

Luke's request (26 December 2026): a more drawn, anime look for the game, with much better models made in Blender. This is the plan and the style guide. Everything here is **only looks**: nothing in `public/sim`, no slot position, footprint, price or save changes.

## Style rules
1. **Two tones, no gradients.** Every surface is either in light or in shade, with one crisp edge between them that follows the sun. No halftone dots.
2. **Shade has a colour.** Shade leans lavender-blue, never grey or black. Light leans warm.
3. **Soft coloured lines.** Outlines are a dark version of the colour next to them, not black ink. Bold around the outside, faint on folds.
4. **Rim light** on the lit edge of people and things, so they lift off the background.
5. **Faces come first.** Big eyes with a dark upper lash, a two-tone iris and two white highlights; small nose, simple mouth, a little blush. Eyes, brows and hair are painted per person.
6. **Hair is shaped locks**, not a helmet, with a painted band of shine.
7. **Rounded, slightly chunky shapes.** Bevel every edge you could touch. Exaggerate what makes a thing itself (the leaf on the apple, the cap on the milk).
8. **Our own designs.** No downloaded or copied characters, and no imitation of a named show or studio.

## Palette
| Use | Colours |
|---|---|
| Sea and sky | `#2F9FD8` `#56C7E8` `#A8E6F2` `#FFFFFF` |
| Sand and wood | `#FFE9BD` `#F3CF93` `#D99A5B` `#A8683C` |
| Shop teal | `#2BB3A8` `#1B7F86` |
| Accents | coral `#FF7F6B`, sunny yellow `#FFD24A`, leaf `#62BE5A`, berry pink `#FF8FB4` |
| Shade / line | shade tint `#C6BEEB`, line `#4A3353` |

## Models
All made by Python scripts in `tools/blender/` run with headless Blender (`bpy` 5.3.1), so anyone can rebuild them.

| Group | What |
|---|---|
| Shoppers (6) | sundress with long hair, twin tails with a pleated skirt, bob with a big hoodie, spiky hair with an open shirt, fluffy hair with rolled trousers, a grandpa with a beard and waistcoat |
| Staff (2) | cashier with a ponytail, visor and apron; stock clerk with short hair, cap and apron |
| Products (24 files for 23 products) | every product that has a model today, plus the spare round loaf |
| Fixtures (6) | shelf, checkout, freezer, seashell table, basket, fruit display |
| Decor (15) | crates, jars, cactus, picture frames, wall shelf, books, and the palms on the beach |

People: about 1.7 m tall and 4.5 heads, feet at the origin, facing +Z in the game, clips Idle, Walk, Walk_Carry, Carry, Serve and Wave. Shopper rigs also have Walk_Kid, with a longer stride to match the smaller model at the same walking cadence. The game paints each person's face, hair and clothes onto one small texture, so a person is still one draw call.

## Budgets
Product or decor 100 KB, fixture 500 KB, character 1 MB, everything 5 MB (unchanged, in `manifest.json`). A person stays under 7,000 triangles, a fixture under 2,500, and a product or decor piece under 1,800 (most products are under 700). Models are single-sided, so the game never draws their hidden insides; only the palm's thin leaves need both sides. `test/assets.test.mjs` checks all of this, because CI and older tablets draw without a fast graphics chip. The look adds no extra full-screen pass, so phones do no more work than before.

## Speed
The goal is a frame that takes at least 15% less time than the game before the anime look, on a computer with no graphics chip. What makes the difference, biggest first:
- **Lines** (`render/look.js`): depth and direction share one small picture, and a dot in the middle of a surface needs four looks around it, not eight. The canvas has no smooth edges of its own in the anime look, because the lines already cover them; Classic keeps them.
- **Colour sums** (`render/fast.js`): the shaders' powers are replaced by multiplications and square roots that give the same colour within one step in 255.
- **Ground** (`render/fast.js`, `outside.js`): floors and sand face straight up, so their light is worked out once a frame. No sand is drawn under the shop.
- **Textures** are read once per dot, not up to four times. Floor tiles far away in first person are a little softer because of it.
- **Small round things** (leaves, life rings) have fewer facets, and a plant's leaves are one mesh.
- **Slow devices only** (`render/quality.js`): if frames stay slower than 45 ms, the 3D picture is drawn at 85%, then 70% of its size. Text and buttons stay sharp. It never goes back and forth, and it is off in automated tests unless the address has `?quality`.

To measure, open the old and new games side by side, stop both render loops and draw frames in turn, with the same number of people in each.

## Order of work
1. Shading, lines, sky and sea (`render/look.js`, `sky.js`, `outside.js`, `shell.js`).
2. One shopper from start to finish in the running game, then the other seven people.
3. Products, then fixtures, then decor.
4. Asset registry: a "made for this game" pack, tests, licences, inventory.
5. Before and after pictures at `game.html?seed=123`: manager view, first person, close-ups, phone, sunset. The **Classic 3D look** setting must keep working with the new models.

## Before and after
Same shop, same seed, same camera. The hat that floated beside people's heads was a fault of the old models.

![The shop from above, before and after](anime-look/shop.jpg)
![A shopper up close, before and after](anime-look/face.jpg)
![At the checkout, before and after](anime-look/counter.jpg)
![The milk shelf, before and after](anime-look/shelf.jpg)
![Sunset, before and after](anime-look/sunset.jpg)
![On a phone, before and after](anime-look/phone.jpg)
