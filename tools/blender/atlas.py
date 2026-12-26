"""Where each part of a person sits in their 512 x 256 texture. public/render/paint.js paints the
same layout in the game (keep the two in step). Pixels, measured from the top left."""
W, H = 512, 256
FACE = (0, 0, 232, 256)       # front of the head
SLOTS = (240, 0, 34, 34)      # eight flat colours in a row, in palette order
HAIR = (240, 40, 128, 216)    # hair, with the painted band of shine
CLOTH = (376, 40, 136, 216)   # shirt or dress, front view
FACE_BOX = (-0.19, 0.19, 1.25, 1.67)    # metres: x from, x to, z from, z to
CLOTH_BOX = (-0.27, 0.27, 0.50, 1.22)
HAIR_BOX = (0.95, 1.75)                 # z from, z to


def clamp(v, a=0.004, b=0.996):
    return min(b, max(a, v))


def region(r, u, v):
    """u, v in 0..1 with v up -> Blender UV (v up)."""
    return ((r[0] + clamp(u) * r[2]) / W, 1 - (r[1] + (1 - clamp(v)) * r[3]) / H)


def slot(i):
    return ((SLOTS[0] + (i + 0.5) * SLOTS[2]) / W, 1 - (SLOTS[1] + SLOTS[3] / 2) / H)


def box(r, b, x, z):
    return region(r, (x - b[0]) / (b[1] - b[0]), (z - b[2]) / (b[3] - b[2]))
