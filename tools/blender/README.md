# How the models are made

Every model in `public/assets` comes from these scripts. They run Blender without its window, so there are no `.blend` files to keep: change the numbers, run the script, look at the result.

| File | What it does |
|---|---|
| `things.py` | products, fixtures and decor, and the colour sheet they share |
| `people.py` | the eight people: body, hair, clothes, skeleton and animations |
| `atlas.py` | where the face, hair and clothes sit on a person's picture (must match `public/render/paint.js`) |
| `shapes.py` | the building blocks: tubes, balls, grids and smooth curves |
| `build.sh` | builds everything, four at a time |

## Setup
Python 3.13 with Blender as a module:

```
python3.13 -m venv ~/seaside-blender-venv
~/seaside-blender-venv/bin/pip install bpy==5.3.1 numpy Pillow
```

## Build
```
PYTHON=~/seaside-blender-venv/bin/python tools/blender/build.sh                       # everything
~/seaside-blender-venv/bin/python tools/blender/things.py public/assets apple carton   # just these (use file names)
~/seaside-blender-venv/bin/python tools/blender/things.py public/assets sheet         # only the colour sheet
~/seaside-blender-venv/bin/python tools/blender/people.py public/assets/characters bob
```

Then run `npm run assets:inventory`, `npm run check:assets` and `npm run sw`.

## Rules
- Blender's axes: x right, y back, z up, in metres. The front of a thing faces -y. Feet and bases sit at z = 0.
- Keep within the budgets in `docs/anime-look.md`. Shelves show many copies of a product, so few triangles matter most there.
- Fixtures must keep their floor size (`fit()`), and shelf decks their heights: the game puts the stock there.
- Our own designs only. Do not copy a character or a style from a show or studio.
