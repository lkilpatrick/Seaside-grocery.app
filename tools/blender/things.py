"""Builds the products, fixtures and decor: python things.py ASSETS_DIR [sheet | names | name ...]

Everything is coloured from one shared sheet (Textures/anime.png, painted here too), so the whole
shop can draw with one material. Axes: x right, y back, z up; a thing's front faces -y.
"""
import json
import math
import os
import random
import struct
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import TAU, Builder, smooth, spline, table

# ---- The colour sheet: 64 flat colours on top, painted labels and skins below ----
SHEET, CELL = 512, 32
COLORS = dict(
    white='#FFFDF6', cream='#FFF1D2', sand='#F6DCA6', straw='#EFC27A', wood='#DDA263', wood2='#C98850', bark='#9A5F3C', dark='#4A3344',
    teal='#2BB3A8', teal2='#1B7F86', aqua='#7FDDD6', sky='#8FD6F2', blue='#3E9BD6', navy='#33548C', ice='#DDF4FB', silver='#C9D3E3',
    red='#F2503F', red2='#C9343C', coral='#FF7F6B', pink='#FF9DBE', pink2='#F26D9B', berry='#C94277', orange='#FF9A3C', orange2='#F07A24',
    yellow='#FFD24A', yellow2='#F2B02E', lemon='#FFE45C', gold='#F5B83D', honey='#F2A02C', green='#62BE5A', green2='#3E9450', lime='#A8DB62',
    mint='#A9EBC8', leaf='#4FAE5B', crust='#D98C45', crust2='#B96B31', crumb='#FFE2A6', choc='#6E4230', cocoa='#8F5A3E', egg='#FBE3C8',
    egg2='#E8B78F', shell='#33456E', shell2='#566FA8', flesh='#FFB27A', lilac='#C9B2F0', plum='#7A4C82', grey='#8A93A8', black='#2E2838',
    potato='#D3A266', onion='#D98A4E', cheese='#FFCB4D', cheese2='#EFA92F', glass='#C7EEF5', rose='#FFC9D6', sea='#56C7E8', foam='#EAFBFF')
NAMES = list(COLORS)
SKINS = dict(milk=(0, 128, 128, 160), peas=(128, 128, 256, 96), soda=(128, 224, 256, 96), honey=(384, 128, 128, 96), melon=(0, 288, 128, 96),
             pine=(0, 384, 128, 128), berry=(128, 320, 96, 96), lemon=(224, 320, 96, 96), slice=(320, 320, 192, 96))


def color(name):
    i = NAMES.index(name)
    uv = ((i % 16 + .5) * CELL / SHEET, 1 - (i // 16 + .5) * CELL / SHEET)
    return lambda p, a=0, b=0: uv


def skin(name, fu, fv):
    """Part of a painted skin; fu, fv turn (point, ring, step) into 0..1 across and up."""
    x, y, w, h = SKINS[name]
    c = lambda v: min(.985, max(.015, v))
    return lambda p, a=0, b=0: ((x + c(fu(p, a, b)) * w) / SHEET, 1 - (y + (1 - c(fv(p, a, b))) * h) / SHEET)


def paint_sheet(path):
    from PIL import Image, ImageDraw, ImageFont
    S = 4  # paint large, shrink for smooth edges
    im = Image.new('RGB', (SHEET * S, SHEET * S), COLORS['cream'])
    d, C = ImageDraw.Draw(im), COLORS
    for i, n in enumerate(NAMES):
        d.rectangle([i % 16 * CELL * S, i // 16 * CELL * S, (i % 16 + 1) * CELL * S - 1, (i // 16 + 1) * CELL * S - 1], fill=C[n])

    tiles = []

    def area(n):
        """A blank tile to paint on; it is pasted onto the sheet at the end, so nothing spills over."""
        nonlocal d
        x, y, w, h = SKINS[n]
        tiles.append(((x * S, y * S), Image.new('RGB', (w * S, h * S))))
        d = ImageDraw.Draw(tiles[-1][1])
        P = lambda u, v: (u * w * S, v * h * S)
        return x, y, w, h, P, lambda u0, v0, u1, v1, c: d.rectangle([*P(u0, v0), *P(u1, v1)], fill=C[c]), lambda u, v, ru, rv, c: d.ellipse([*P(u - ru, v - rv), *P(u + ru, v + rv)], fill=C[c])

    def words(P, u, v, text, size, c, edge=None):
        d.text(P(u, v), text, font=ImageFont.load_default(size * S), fill=C[c], anchor='mm', stroke_width=S * 2 if edge else S // 2, stroke_fill=C[edge] if edge else C[c])

    def swell(P, v, amp, c, waves=2, low=1.0):
        d.polygon([P(k / 48, v + amp * math.sin(k / 48 * TAU * waves)) for k in range(49)] + [P(1, low), P(0, low)], fill=C[c])
    _, _, _, _, P, R, O = area('milk')
    R(0, 0, 1, 1, 'white'); swell(P, .66, .035, 'sky', 1); swell(P, .76, .035, 'blue', 1)
    for u, v, a, b in ((.2, .1, .13, .07), (.8, .2, .15, .09), (.12, .52, .1, .06)):
        O(u, v, a, b, 'navy')
    words(P, .5, .38, 'MILK', 36, 'blue', 'white')
    _, _, _, _, P, R, O = area('peas')
    R(0, 0, 1, 1, 'green'); R(0, 0, 1, .1, 'lemon'); R(0, .9, 1, 1, 'lemon')
    for u in (0, .5, 1):
        O(u, .5, .19, .34, 'cream'); words(P, u, .3, 'PEAS', 22, 'green2')
        for j in range(3):
            O(u - .07 + j * .07, .62, .034, .09, 'green2'); O(u - .072 + j * .07, .6, .026, .07, 'lime')
    _, _, _, _, P, R, O = area('soda')
    R(0, 0, 1, 1, 'coral'); swell(P, .6, .09, 'white', 2); swell(P, .7, .09, 'yellow', 2)
    for u in (0, .5, 1):
        words(P, u, .3, 'FIZZ', 32, 'white', 'red2')
        for a, b in ((-.15, .82), (-.05, .9), (.11, .85)):
            O(u + a, b, .014, .037, 'white')
    _, _, _, _, P, R, O = area('honey')
    R(0, 0, 1, 1, 'cream'); R(0, 0, 1, .09, 'honey'); R(0, .91, 1, 1, 'honey'); words(P, .5, .73, 'HONEY', 25, 'crust2')
    O(.41, .26, .1, .1, 'ice'); O(.55, .24, .1, .1, 'ice'); O(.5, .4, .17, .15, 'yellow'); R(.43, .27, .48, .53, 'dark'); R(.54, .27, .59, .53, 'dark'); O(.35, .38, .02, .03, 'dark')
    _, _, _, _, P, R, O = area('melon')
    R(0, 0, 1, 1, 'green')
    for k in range(6):
        pts = [((k + .5) / 6 + .028 * math.sin(j * 1.7 + k) + s * (.03 + .012 * math.sin(j * 2.3 + k * 2)), j / 16) for s in (1, -1) for j in (range(17) if s == 1 else range(16, -1, -1))]
        d.polygon([P(*q) for q in pts], fill=C['green2'])
    _, _, _, _, P, R, O = area('pine')
    R(0, 0, 1, 1, 'gold')
    for k in range(-8, 9):
        for s in (1, -1):
            d.line([P(k / 8, 0), P(k / 8 + s, 1)], fill=C['crust2'], width=3 * S)
    for a in range(9):
        for b in range(8):
            O(a / 8, b / 8, .016, .016, 'cream')
    _, _, _, _, P, R, O = area('berry')
    R(0, 0, 1, 1, 'red')
    for a in range(8):
        for b in range(7):
            O((a + .5 * (b % 2) + .25) / 8, (b + .6) / 7, .016, .026, 'lemon')
    _, _, _, _, P, R, O = area('lemon')
    R(0, 0, 1, 1, 'lemon'); O(.5, .5, .46, .46, 'cream')
    for k in range(8):
        a = (k + .5) * TAU / 8
        d.polygon([P(.5 + .06 * math.cos(a), .5 + .06 * math.sin(a))] + [P(.5 + .4 * math.cos(a + o), .5 + .4 * math.sin(a + o)) for o in (-.31, -.15, 0, .15, .31)], fill=C['yellow'])
    _, _, _, _, P, R, O = area('slice')  # a half-round watermelon slice, flat edge on top
    R(0, 0, 1, 1, 'green2'); O(.5, 0, .5, 1, 'green2'); O(.5, 0, .47, .94, 'foam'); O(.5, 0, .44, .88, 'red')
    for a in (.35, .85, 1.35, 1.8, 2.3, 2.8):
        O(.5 + .29 * math.cos(a), .58 * math.sin(a), .012, .045, 'black')
    for at, tile in tiles:
        im.paste(tile, at)
    im = im.resize((SHEET, SHEET), Image.LANCZOS).quantize(256, dither=Image.Dither.NONE)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, optimize=True)


# ---- More shapes ----
class Thing(Builder):
    def move(self, start, scale=1, turn=0, tilt=0, lean=0, at=(0, 0, 0)):
        """Move everything added since `start`: scale, tilt (x), lean (y), turn (z), then place."""
        def R(ax, a):
            c, s = math.cos(a), math.sin(a)
            return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
        M = R('z', turn) @ R('y', lean) @ R('x', tilt)
        k = np.array(scale if hasattr(scale, '__len__') else (scale,) * 3, float)
        for i in range(start, len(self.v)):
            self.v[i] = tuple(M @ (np.array(self.v[i]) * k) + np.array(at))
            if i in self.n:
                self.n[i] = tuple(M @ np.array(self.n[i]))

    def lathe(self, prof, uv, seg=18, at=(0, 0, 0), lobes=0, depth=0.0, sharp=38):
        """Spin (radius, height) points. Corners sharper than `sharp` degrees stay crisp."""
        P = [np.array(p, float) for p in prof]
        runs, run = [], [P[0]]
        for i in range(1, len(P)):
            run.append(P[i])
            if i < len(P) - 1:
                a, b = P[i] - P[i - 1], P[i + 1] - P[i]
                ang = math.degrees(math.acos(max(-1, min(1, np.dot(a, b) / ((np.linalg.norm(a) * np.linalg.norm(b)) or 1)))))
                if ang > sharp:
                    runs.append(run)
                    run = [P[i]]
        runs.append(run)
        for run in runs:
            rings = []
            for r, z in run:
                ring = []
                for j in range(seg):
                    a = TAU * j / seg + math.pi / 2  # the seam sits at the back
                    k = max(r, 1e-4) * (1 + depth * math.cos(a * lobes)) if lobes else max(r, 1e-4)
                    ring.append(np.array([at[0] + k * math.cos(a), at[1] + k * math.sin(a), at[2] + z]))
                rings.append(ring)
            self.grid(rings, uv)

    def rbox(self, c, size, uv, r=.02, s=2, front=None):
        """A box with rounded edges. front: a different uv for the -y face."""
        h = np.array(size, float) / 2
        r = min(r, *(h * .98))
        if s == 2:
            return self.chamfer(np.array(c, float), h, r * .7, uv, front)
        inner = h - r
        if s == 1:  # a plain box
            line, inner, r = [(0, -1), (0, 1)], h, 0
        else:
            t = [-math.pi / 4 * (1 - k / (s - 1)) for k in range(s)]
            line = [(math.tan(a), -1) for a in t] + [(-math.tan(a), 1) for a in t[::-1]]
        for ax in range(3):
            for sg in (1, -1):
                u, v = (ax + 1) % 3, (ax + 2) % 3
                rings = []
                for a, sa in line:
                    ring = []
                    for b, sb in line:
                        n = np.zeros(3)
                        n[ax], n[u], n[v] = sg, a, b
                        n /= np.linalg.norm(n)
                        q = np.zeros(3)
                        q[ax], q[u], q[v] = sg * inner[ax], sa * inner[u], sb * inner[v]
                        ring.append((np.array(c) + q + r * n, n))
                    rings.append(ring)
                face = front if front and ax == 1 and sg == -1 else uv
                ids = [[self.vert(p, None, tuple(n)) for p, n in ring] for ring in rings]
                for i in range(len(line) - 1):
                    for j in range(len(line) - 1):
                        quad = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                        if sg < 0:
                            quad = quad[::-1]
                        self.face([ids[a][b] for a, b in quad], [face(rings[a][b][0], a, b) for a, b in quad])

    def chamfer(self, c, h, r, uv, front=None):
        """A box with its edges cut once (44 triangles); the normals make the cut look round."""
        ids, at = {}, {}
        signs = [(a, b, d) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
        for sg in signs:
            for ax in range(3):
                q = c + np.array(sg) * (h - r)
                q[ax] = c[ax] + sg[ax] * h[ax]
                n = np.zeros(3)
                n[ax] = sg[ax]
                ids[sg, ax], at[sg, ax] = self.vert(q, None, tuple(n)), q

        def put(keys, out, paint):
            a, b, d = (at[k] for k in keys[:3])
            if np.dot(np.cross(b - a, d - a), out) < 0:
                keys = keys[::-1]
            self.face([ids[k] for k in keys], [paint(at[k], 0, 0) for k in keys])
        for ax in range(3):
            u, v = (ax + 1) % 3, (ax + 2) % 3
            for sg in (-1, 1):
                loop = []
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    k = [0, 0, 0]
                    k[ax], k[u], k[v] = sg, a, b
                    loop.append((tuple(k), ax))
                out = np.zeros(3)
                out[ax] = sg
                put(loop, out, front if front and ax == 1 and sg == -1 else uv)
            for a in (-1, 1):  # the four edges that run along this axis
                for b in (-1, 1):
                    lo, hi = [0, 0, 0], [0, 0, 0]
                    lo[ax], hi[ax] = -1, 1
                    lo[u] = hi[u] = a
                    lo[v] = hi[v] = b
                    out = np.zeros(3)
                    out[u], out[v] = a, b
                    put([(tuple(lo), u), (tuple(hi), u), (tuple(hi), v), (tuple(lo), v)], out, uv)
        for sg in signs:
            put([(sg, 0), (sg, 1), (sg, 2)], np.array(sg), uv)

    def poly(self, pts, z0, z1, uv, side=None):
        """A flat shape (counter-clockwise in x, y) pushed up from z0 to z1."""
        n = len(pts)
        for z, up in ((z1, True), (z0, False)):
            ids = [self.vert((x, y, z), None, (0, 0, 1 if up else -1)) for x, y in pts]
            order = list(range(n)) if up else list(range(n))[::-1]
            self.face([ids[k] for k in order], [uv((*pts[k], z)) for k in order])
        for k in range(n):
            a, b = np.array(pts[k]), np.array(pts[(k + 1) % n])
            e = b - a
            nn = (e[1], -e[0], 0) / (np.linalg.norm(e) or 1)
            q = [(a, z0), (b, z0), (b, z1), (a, z1)]
            self.face([self.vert((*p, z), None, tuple(nn)) for p, z in q], [(side or uv)((*p, z)) for p, z in q])

    def leaf(self, pts, wide, uv, up=(0, 0, 1), n=3, thick=.006, sides=4):
        path = spline(pts, n)
        self.tube(path, [(wide * w, thick) for w in [table([(0, .35), (.35, 1), (.7, .75), (1, .06)], k / (n - 1)) for k in range(n)]], uv, sides, up=up)

    def shine(self, p, size=.03, lean=0.0, turn=0.0):
        """A painted highlight: a flat white spot sitting on a glossy surface that faces (p - middle)."""
        s = len(self.v)
        self.ball((0, 0, 0), (size * .55, size * .12, size), color('white'), 8, 2)
        self.move(s, 1, turn, 0, lean, p)


def bands(pick):
    """Whole faces in one colour each: pick(point, ring, step) -> colour name."""
    f = lambda p, a=0, b=0: color(pick(p, a, b))(p)
    f.per_face = True
    return f


def ring_uv(name):
    """Wrap a skin once round a lathe; v by height is set with z0, z1."""
    return lambda z0, z1, turns=1: skin(name, lambda p, a, b: ((b / 24) * turns) % 1.0001, lambda p, a, b: (p[2] - z0) / (z1 - z0))


THINGS = {}


def thing(folder, file=None):
    def keep(f):
        THINGS[(file or f.__name__).replace('_', '-')] = (folder, f)
        return f
    return keep


# ---- Products ----
def fruit(t, r, uv, squash=.92, lobes=5, depth=.03, dip=.16, seg=16):
    t.lathe([(r * a, r * squash * (1 + b)) for a, b in ((.0, -.86), (.36, -.96), (.78, -.7), (.96, -.3), (1, .08), (.93, .45), (.74, .76), (.42, .95), (.1, .95 - dip), (0, .92 - dip))], uv, seg, lobes=lobes, depth=depth, sharp=80)


@thing('products')
def apple(t):
    fruit(t, .165, color('red'), .95, 5, .025, .2)
    t.tube([(0, 0, .25), (.008, 0, .31), (.03, 0, .355)], [(.012, .012), (.01, .01), (.014, .014)], color('bark'), 5)
    t.leaf([(.012, 0, .305), (.07, -.01, .345), (.14, -.02, .325)], .042, color('leaf'))
    t.shine((-.085, -.125, .215), .036, -.5, -.6)


@thing('products')
def tomato(t):
    fruit(t, .155, color('red'), .82, 6, .045, .14)
    for k in range(5):
        a = k * TAU / 5 + .3
        t.leaf([(0, 0, .232), (math.cos(a) * .05, math.sin(a) * .05, .252), (math.cos(a) * .1, math.sin(a) * .1, .228)], .024, color('leaf'))
    t.tube([(0, 0, .23), (.008, 0, .275)], [(.012, .012), (.009, .009)], color('green2'), 6)
    t.shine((-.08, -.118, .175), .033, -.5, -.6)


@thing('products')
def banana(t):
    for k in (-1, 0, 1):
        s = len(t.v)
        path = spline([(-.2, 0, .13), (-.13, 0, .045), (0, 0, .01), (.13, 0, .045), (.21, 0, .16)], 8)
        r = [table([(0, .018), (.1, .034), (.3, .046), (.6, .047), (.86, .034), (1, .016)], i / 7) for i in range(8)]
        t.tube(path, [(a, a) for a in r], color('yellow'), 7, up=(0, 1, 0), power=1.8)
        t.ball(path[0], (.018, .018, .016), color('bark'), 5, 3)
        t.move(s, 1, k * .1, k * -.42, 0, (0, k * .055, .046 + abs(k) * .012))
    t.tube([(.2, 0, .19), (.225, 0, .235), (.23, 0, .27)], [(.03, .05), (.024, .034), (.024, .03)], color('yellow2'), 6, up=(0, 1, 0))
    t.ball((.231, 0, .275), (.024, .03, .012), color('bark'), 6, 3)


def bun(t, L, w, h, uv, z=0, seg=14, n=11):
    q = [-math.cos(math.pi * k / (n - 1)) for k in range(n)]
    path = [(L / 2 * x, 0, z + h * .5) for x in q]
    f = lambda x: max(.03, (1 - abs(x) ** 2.8) ** .5)
    t.tube(path, [(w / 2 * f(x), h / 2 * f(x)) for x in q], uv, seg, up=(0, 0, 1), power=2.5)


@thing('products', 'loaf')
def loaf(t):
    bun(t, .42, .25, .27, bands(lambda p, a, b: 'crust' if p[2] > .035 else 'crumb'), 0, 14, 8)
    for x in (-.12, 0, .12):
        t.tube(spline([(x - .03, -.095, .222), (x, -.03, .268), (x + .03, .06, .258)], 4), [(.006, .004), (.02, .009), (.018, .009), (.004, .004)], color('crumb'), 4, up=(0, 0, 1))


@thing('products', 'loaf-round')
def loaf_round(t):
    t.lathe([(0, 0), (.15, 0), (.19, .02), (.205, .06), (.195, .11), (.155, .155), (.09, .182), (0, .19)], color('crust'), 22, sharp=80)
    for a in (.4, .4 + math.pi / 2):
        c, s = math.cos(a), math.sin(a)
        t.tube(spline([(-c * .145, -s * .145, .163), (-c * .08, -s * .08, .187), (0, 0, .192), (c * .08, s * .08, .187), (c * .145, s * .145, .163)], 7), [(.005, .004)] + [(.017, .009)] * 5 + [(.005, .004)], color('crumb'), 6, up=(0, 0, 1))


@thing('products')
def carton(t):
    W, H = .2, .28
    front = skin('milk', lambda p, a, b: p[0] / W + .5, lambda p, a, b: p[2] / H)
    side = skin('milk', lambda p, a, b: p[1] / W + .5, lambda p, a, b: p[2] / H * .4)
    t.rbox((0, 0, H / 2), (W, W, H), side, .012, 2, front)
    h = W / 2 - .004
    for s in (1, -1):  # the folded roof
        q = [(-h, -h * s, H - .006), (h, -h * s, H - .006), (h, -.006 * s, H + .1), (-h, -.006 * s, H + .1)]
        t.face([t.vert(p) for p in (q if s == 1 else q[::-1])], [color('blue')(p) for p in q])
        g = [(h * s, -h, H - .006), (h * s, h, H - .006), (h * s, 0, H + .1)]
        t.face([t.vert(p) for p in (g if s == 1 else g[::-1])], [color('sky')(p) for p in g])
    t.rbox((0, 0, H + .12), (W, .02, .05), color('white'), .006)
    s = len(t.v)
    t.lathe([(0, 0), (.03, 0), (.03, .024), (.024, .03), (0, .03)], color('coral'), 12)
    t.move(s, 1, 0, .76, 0, (.035, -.056, H + .045))


def can(t, name, r, H, seg=24):
    uv = ring_uv(name)(.03, H - .03)
    t.lathe([(r * .9, .0), (r * .97, .012), (r, .03)], color('silver'), seg, sharp=80)
    t.lathe([(r, .03), (r, H - .03)], uv, seg)
    t.lathe([(r, H - .03), (r * .97, H - .014), (r * .9, H), (r * .84, H), (r * .8, H - .014)], color('silver'), seg, sharp=60)
    t.lathe([(r * .8, H - .014), (0, H - .014)], color('white'), seg)


@thing('products', 'can-open')
def peas_can(t):
    can(t, 'peas', .135, .33)
    t.tube([(-.02, 0, .322), (.03, 0, .334), (.075, 0, .326)], [(.012, .006), (.02, .006), (.014, .006)], color('grey'), 8, up=(0, 0, 1))


@thing('products', 'soda-can')
def soda(t):
    can(t, 'soda', .105, .33)
    t.tube([(-.03, 0, .32), (.0, 0, .33), (.035, 0, .324)], [(.012, .005), (.02, .005), (.01, .005)], color('grey'), 8, up=(0, 0, 1))
    t.shine((-.062, -.084, .25), .03, 0, -.63)


@thing('products', 'ice-cream-cup')
def icecream(t):
    n = 16
    stripes = bands(lambda p, a, b: 'pink2' if b % 4 < 2 else 'white')
    t.lathe([(0, 0), (.085, 0), (.125, .13)], color('white'), n)
    t.lathe([(.086, .002), (.1262, .13)], stripes, n)
    t.lathe([(.1262, .13), (.135, .134), (.135, .146), (.12, .146), (0, .135)], color('white'), n)
    for x, y, z, r, c in ((-.055, .012, .18, .08, 'rose'), (.06, .02, .18, .078, 'mint'), (.0, -.015, .262, .078, 'cream')):
        t.ball((x, y, z), (r, r, r * .93), color(c), 9, 5)
        t.lathe([(r * .7, -r * .7), (r * 1.08, -r * .5), (r * .9, -r * .2)], color(c), 9, (x, y, z), lobes=5, depth=.06)
    t.tube([(.055, .03, .27), (.1, .04, .37), (.125, .045, .43)], [(.013, .013)] * 3, color('crust'), 5)
    t.ball((0, -.015, .345), .027, color('red'), 7, 4)
    t.tube([(0, -.015, .365), (-.012, -.012, .4), (-.03, -.008, .415)], [(.004, .004)] * 3, color('green2'), 3)


@thing('products')
def fish(t):
    t.rbox((0, 0, .022), (.48, .25, .044), color('white'), .018)
    rnd = random.Random(4)
    for k in range(14):
        t.rbox((-.195 + (k % 7) * .065, -.075 + (k // 7) * .15 + rnd.uniform(-.015, .015), .052), (.05, .05, .035), color('sky' if k % 3 else 'glass'), 0, 1)
    xs = [-.2, -.185, -.15, -.09, -.02, .05, .11, .155, .175]
    hh = [.004, .034, .06, .08, .083, .068, .045, .026, .022]
    z = .135
    belly = bands(lambda p, a, b: 'foam' if p[2] < z - .012 else 'blue')
    t.tube([(x, -.01, z) for x in xs], [(h, h * .62) for h in hh], belly, 10, up=(0, 1, 0))
    for s in (1, -1):
        t.leaf([(.165, -.01, z), (.215, -.01, z + s * .045), (.25, -.01, z + s * .085)], .034, color('navy'), (0, 1, 0))
        t.ball((-.13, -.01 - s * .036, z + .018), (.021, .008, .021), color('white'), 8, 2)
        t.ball((-.133, -.01 - s * .0425, z + .018), (.012, .005, .013), color('black'), 6, 2)
        t.leaf([(-.06, -.01 - s * .045, z - .012), (-.02, -.01 - s * .066, z - .03), (.02, -.01 - s * .066, z - .035)], .024, color('sky'), (0, 1, 0))
    t.leaf([(-.08, -.01, z + .07), (-.01, -.01, z + .115), (.07, -.01, z + .085)], .03, color('navy'), (0, 1, 0))
    t.leaf([(-.11, -.055, z + .05), (-.095, -.063, z), (-.11, -.055, z - .045)], .007, color('navy'), (0, 1, 0))


def one_carrot(t, L=.32, r=.042, seg=9, marks=4, leaves=5):
    path = [(-L / 2 + L * k / 4, 0, 0) for k in range(5)]
    rr = [table([(0, .12), (.15, .42), (.5, .75), (.85, 1), (1, .72)], k / 4) * r for k in range(5)]
    t.tube(path, [(a, a) for a in rr], color('orange2'), seg, up=(0, 0, 1))
    for x, a in ((-.03, .5), (.05, 2.4), (.09, 1.2), (.0, 1.9))[:min(marks, 2)]:
        q = table([(-.16, .3), (0, .75), (.1, .97)], x) * r
        t.tube([(x, math.cos(a + o) * q * -1.0, math.sin(a + o) * q) for o in (-.4, .4)], [(.004, .004)] * 2, color('crust2'), 3, cap0=False, cap1=False)
    for k in range(leaves):
        a = (k - (leaves - 1) / 2) * 1.7 / leaves
        t.leaf([(L / 2 - .01, 0, 0), (L / 2 + .06, math.sin(a) * .04, .02 + (k % 2) * .02), (L / 2 + .13, math.sin(a) * .1, .015 + (k % 2) * .045)], .02, color('leaf' if k % 2 else 'green'))


@thing('products')
def carrot(t):
    for y, z, a in ((-.05, .042, .05), (.05, .042, -.05), (0, .112, .0)):
        s = len(t.v)
        one_carrot(t, seg=8, leaves=4)
        t.move(s, 1, a, 0, 0, (-.05, y, z))
    t.tube(spline([(.09, -.085, .03), (.09, -.06, .125), (.09, 0, .16), (.09, .06, .125), (.09, .085, .03)], 7), [(.013, .004)] * 7, color('blue'), 4, up=(1, 0, 0))


def one_berry(t, r=.062):
    uv = skin('berry', lambda p, a, b: b / 7, lambda p, a, b: (p[2] + .08) / .14)
    t.lathe([(0, -.078), (.022, -.07), (.045, -.04), (r, .01), (.034, .052), (0, .055)], uv, 7, sharp=80)
    for k in range(3):
        a = k * TAU / 3
        t.leaf([(0, 0, .055), (math.cos(a) * .028, math.sin(a) * .028, .064), (math.cos(a) * .054, math.sin(a) * .054, .05)], .02, color('leaf'), n=3, sides=3)


@thing('products')
def strawberry(t):
    t.rbox((0, 0, .05), (.32, .24, .1), color('aqua'), .02)
    t.rbox((0, 0, .098), (.345, .265, .024), color('teal'), .01)
    for x, y, z, tilt, turn in ((-.1, -.05, .13, 1.1, .3), (.0, -.06, .135, 1.2, -.2), (.1, -.05, .13, 1.1, -.6), (-.06, .06, .14, .8, .8), (.06, .06, .14, .8, -.9), (0, 0, .2, .95, .2)):
        s = len(t.v)
        one_berry(t)
        t.move(s, 1, turn, -tilt, 0, (x, y, z))


@thing('products')
def lemon(t):
    s = len(t.v)
    prof = [(0, -.14), (.026, -.125), (.07, -.09), (.098, -.04), (.103, 0), (.098, .04), (.07, .09), (.026, .125), (0, .14)]
    t.lathe(prof, color('lemon'), 12, sharp=80)
    t.move(s, 1, .25, 0, math.pi / 2, (.03, .05, .1))
    t.leaf([(.165, .09, .11), (.2, .08, .16), (.18, .05, .215)], .034, color('leaf'), (0, 1, 0))
    t.shine((-.02, -.04, .148), .026, .9, .2)
    s = len(t.v)
    t.lathe([(0, .0), (.045, .012), (.08, .045), (.095, .092)], color('lemon'), 14, sharp=80)
    t.lathe([(.095, .092), (0, .0925)], skin('lemon', lambda p, a, b: .5 + p[0] / .19, lambda p, a, b: .5 + p[1] / .19), 14)
    t.move(s, 1, -.3, 1.05, 0, (-.07, -.02, .082))


@thing('products')
def pineapple(t):
    uv = skin('pine', lambda p, a, b: (b / 14), lambda p, a, b: p[2] / .28)
    t.lathe([(0, 0), (.07, .004), (.1, .035), (.119, .11), (.112, .2), (.09, .25), (.05, .278), (0, .28)], uv, 14, sharp=80)
    for ring, (n, out, up, w) in enumerate(((7, .1, .075, .03), (6, .075, .13, .029), (4, .035, .19, .027))):
        for k in range(n):
            a = k * TAU / n + ring * .5
            c, s = math.cos(a), math.sin(a)
            t.leaf([(c * .018, s * .018, .265), (c * out * .55, s * out * .55, .275 + up * .6), (c * out, s * out, .275 + up)], w, color('leaf' if (ring + k) % 2 else 'green2'), (c, s, .3), n=3)


@thing('products')
def watermelon(t):
    s = len(t.v)
    uv = skin('melon', lambda p, a, b: b / 24, lambda p, a, b: a / 10)
    t.lathe([(0.16 * math.sin(math.pi * k / 10), -.185 * math.cos(math.pi * k / 10)) for k in range(11)], uv, 24, sharp=80)
    t.move(s, 1, .15, 0, math.pi / 2, (.02, .06, .158))
    t.shine((-.06, -.045, .268), .034, 1.1, .1)
    s = len(t.v)  # a slice leaning on the front
    n, R = 14, .15
    arc = [(R * math.cos(math.pi * (1 + k / n)), R * math.sin(math.pi * (1 + k / n))) for k in range(n + 1)]
    f = skin('slice', lambda p, a=0, b=0: .5 + p[0] / (2 * R), lambda p, a=0, b=0: 1 + p[1] / R)
    t.poly(arc, -.018, .018, f, lambda p, a=0, b=0: color('red' if abs(p[1]) < 1e-6 else 'green2')(p))
    t.move(s, 1, 0, math.pi / 2 - .3, 0, (-.05, -.125, .15))


@thing('products')
def croissant(t):
    n = 22
    path, rr = [], []
    for k in range(n):
        u = k / (n - 1)
        a = math.pi * (1.0 + u)
        path.append((.155 * math.cos(a), -.115 * math.sin(a) - .07, .062))
        body = table([(0, .14), (.15, .45), (.35, .85), (.5, 1), (.65, .85), (.85, .45), (1, .14)], u)
        rr.append(.068 * body * (1 + .13 * math.sin(u * 7 * math.pi) ** 2))
    t.tube([(x, y, .01 + r) for (x, y, _), r in zip(path, rr)], [(r, r) for r in rr], bands(lambda p, a, b: 'crust2' if a % 3 == 1 else 'crust'), 10, up=(0, 0, 1))


def one_donut(t, icing='pink'):
    def ring(R, r, uv, lo, hi, n=14, m=8):
        t.grid([[np.array([(R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)]) for a in [TAU * j / n for j in range(n)]]
                for b in [lo + (hi - lo) * i / m for i in range(m + 1)]], uv)
    ring(.092, .052, color('crust'), -math.pi, .3, m=3)
    ring(.092, .057, color(icing), -.12, math.pi + .12, m=4)
    rnd = random.Random(2)
    for k in range(8):
        a, b = k * TAU / 8 + rnd.uniform(-.1, .1), rnd.uniform(.7, 2.4)
        p = np.array([(.092 + .058 * math.cos(b)) * math.cos(a), (.092 + .058 * math.cos(b)) * math.sin(a), .058 * math.sin(b)])
        q = rnd.uniform(0, TAU)
        e = np.array([math.cos(q), math.sin(q), 0]) * .011
        t.tube([p - e, p + e], [(.0065, .0065)] * 2, color(('white', 'lemon', 'sea', 'mint')[k % 4]), 3, up=(0, 0, 1))


@thing('products', 'donut-sprinkles')
def donut(t):
    s = len(t.v)
    one_donut(t, 'choc')
    t.move(s, 1, .4, 0, 0, (.03, .04, .052))
    s = len(t.v)
    one_donut(t)
    t.move(s, 1, -.1, .95, 0, (-.03, -.045, .15))


@thing('products')
def cupcake(t):
    n = 20
    t.lathe([(0, 0), (.075, 0), (.108, .1), (.1, .105)], bands(lambda p, a, b: 'teal' if b % 4 < 2 else 'aqua'), n, lobes=10, depth=.035)
    path, rr = [], []
    for k in range(22):
        u = k / 21
        a = u * TAU * 3.1
        r = .078 * (1 - u) ** .8
        path.append((r * math.cos(a), r * math.sin(a), .115 + .135 * u))
        rr.append((.046 * (1 - u * .62),) * 2)
    t.tube(path, rr, color('pink'), 6, up=(0, 0, 1))
    t.ball((0, 0, .122), (.1, .1, .035), color('rose'), 10, 4)
    t.ball((0, 0, .275), .031, color('red'), 7, 5)
    t.tube([(0, 0, .3), (.012, 0, .33), (.035, 0, .345)], [(.004, .004)] * 3, color('green2'), 3)
    t.shine((-.014, -.027, .284), .009)


def one_cookie(t, seed, chips=9):
    t.lathe([(0, -.02), (.105, -.02), (.122, -.006), (.12, .01), (.1, .021), (0, .026)], color('crust'), 12 if chips else 10, sharp=70, lobes=5, depth=.02)
    rnd = random.Random(seed)
    for k in range(9)[-chips:] if chips else ():
        a, r = k * 2.4, .1 * math.sqrt((k + .5) / 9)
        t.ball((math.cos(a) * r, math.sin(a) * r, .022), (.017, .015, .011), color('choc'), 4, 3)


@thing('products', 'cookie-chocolate')
def cookie(t):
    for k, (x, y) in enumerate(((.03, .03), (.045, .02), (.025, .035))):
        s = len(t.v)
        one_cookie(t, k, 7 if k == 2 else 0)
        t.move(s, 1, k, 0, 0, (x, y, .021 + k * .043))
    s = len(t.v)
    one_cookie(t, 5)
    t.move(s, 1, .15, 1.12, 0, (-.05, -.085, .115))


@thing('products')
def cheese(t):
    pts = [(-.19, -.06)] + [(-.19 + .37 * math.cos(a), -.06 + .37 * math.sin(a)) for a in [k / 6 * .85 for k in range(7)]]
    t.poly(pts, 0, .17, color('cheese'), color('cheese'))
    arc = [(-.19 + r * math.cos(a), -.06 + r * math.sin(a)) for r, seq in ((.385, range(7)), (.362, range(6, -1, -1))) for a in [k / 6 * .85 for k in seq]]
    t.poly(arc, -.0, .174, color('orange2'))
    for x, z, r in ((-.03, .11, .03), (.055, .05, .036), (.1, .125, .021), (-.085, .045, .018)):
        t.ball((x, -.06, z), (r, .004, r), color('cheese2'), 9, 3)
    for x, y, r in ((.03, .02, .032), (.1, .06, .024), (-.05, -.02, .017)):
        t.ball((x, y, .17), (r, r, .005), color('cheese2'), 9, 3)


@thing('products')
def egg(t):
    t.rbox((0, 0, .035), (.4, .27, .07), color('lilac'), .025)
    for i in range(3):
        for j in range(2):
            x, y = -.125 + i * .125, -.062 + j * .124
            t.lathe([(.062, .06), (.066, .088)], color('lilac'), 8, (x, y, 0))
            t.lathe([(.046, .072), (.056, .105), (.047, .15), (.027, .178), (0, .187)], color('egg' if (i + j) % 2 else 'egg2'), 9, (x, y, 0), sharp=80)
            t.shine((x - .025, y - .04, .14), .014, -.3, -.5)


@thing('products')
def honey(t):
    n = 16
    uv = skin('honey', lambda p, a, b: ((b / n) * 2.4 + .5) % 1.0001 if True else 0, lambda p, a, b: (p[2] - .055) / .12)
    t.lathe([(0, 0), (.1, 0), (.13, .02), (.137, .055)], color('honey'), n, sharp=60)
    front = lambda p, a, b: skin('honey', lambda q, i, j: q[0] / .24 + .5, lambda q, i, j: (q[2] - .055) / .12)(p) if p[1] < -.055 else color('honey')(p)
    t.lathe([(.137, .055), (.137, .175)], front, n)
    t.lathe([(.137, .175), (.125, .205), (.1, .222)], color('honey'), n, sharp=80)
    t.lathe([(.1, .222), (.116, .224), (.116, .262), (.105, .272), (0, .278)], color('yellow'), n)
    t.lathe([(.1185, .236), (.1185, .256)], color('white'), n)
    t.shine((-.1, -.098, .19), .02, -.2, -.75)
    t.tube([(.02, 0, .27), (.06, 0, .33), (.085, 0, .37)], [(.009, .009)] * 3, color('wood'), 7)
    for k in range(4):
        t.ball((.088 + k * .008, 0, .372 + k * .013), (.021, .021, .008), color('wood2'), 10, 4)


@thing('products', 'coconut-half')
def coconut(t):
    t.ball((.06, .07, .128), (.122, .122, .128), color('cocoa'), 12, 7)
    for a, z in ((.35, .2), (.75, .2), (.55, .165)):
        t.ball((.06 + math.sin(a) * .1, .07 - math.cos(a) * .1, z), (.017, .015, .017), color('dark'), 5, 3)
    s = len(t.v)
    t.lathe([(0, -.115), (.06, -.1), (.1, -.055), (.118, 0), (.106, .0)], color('cocoa'), 14, sharp=80)
    t.lathe([(.106, 0), (.085, 0)], color('white'), 14)
    t.lathe([(.085, 0), (.07, -.04), (.035, -.065), (0, -.072)], color('foam'), 14, sharp=80)
    t.move(s, .92, -.25, .95, 0, (-.06, -.11, .105))


@thing('products', 'mussel-open')
def mussel(t):
    def half(flip):
        s = len(t.v)
        prof = [(.0, .002), (.05, .016), (.075, .045), (.082, .075)]
        rings = []
        for i, (r, h) in enumerate(prof):
            rings.append([np.array([r * 1.45 * math.cos(a) + .02 * r / .08, r * math.sin(a) * (1 - .32 * math.cos(a)), h * .62]) for a in [TAU * j / 9 for j in range(9)]])
        t.grid(rings, bands(lambda p, a, b: 'shell' if a % 2 == 0 else 'shell2'), cap0=True)
        inner = [[q * [.94, .94, 1] + [0, 0, .004 - k * .012] for q in rings[-1]] if k == 0 else [q * [.55, .55, 1] + [0, 0, -.022] for q in rings[-1]] for k in range(2)]
        t.grid([rings[-1]] + inner, color('lilac'), cap1=True)
        return s
    for x, y, turn, k in ((-.09, -.05, .3, 1), (.09, -.04, -.5, .95), (.0, .08, 1.2, .95)):
        s0 = half(0)
        t.ball((.01, 0, .046), (.07, .045, .024), color('flesh'), 6, 3)
        s1 = half(1)
        t.move(s1, 1, 0, math.pi, -1.0, (-.085, 0, .155))  # hinged at the narrow end
        t.move(s0, k, turn, 0, 0, (x, y, .012))
    t.lathe([(0, 0), (.2, 0), (.215, .012), (.2, .016), (0, .012)], color('ice'), 16)


# ---- Fixtures ----
@thing('fixtures', 'shelf-boxes')
def shelf(t):
    t.rbox((0, 0, .075), (1.7, 2.7, .15), color('teal2'), .03)
    t.rbox((0, 0, .9), (.09, 2.66, 1.52), color('cream'), .02)
    for z in (.52, 1.0, 1.48):
        t.rbox((0, 0, z - .035), (1.72, 2.72, .07), color('wood'), 0, 1)
        for s in (1, -1):  # a striped rail along each edge
            t.rbox((s * .868, 0, z - .04), (.036, 2.7, .1), color('white'), 0, 1)
            for k in range(8):
                y, x0, x1 = -1.19 + k * .34, s * .848, s * .894
                for a, b in (((x1, z - .092), (x1, z + .012)), ((x1, z + .012), (x0, z + .012))):  # front and top only
                    q = [(a[0], y - .085, a[1]), (a[0], y + .085, a[1]), (b[0], y + .085, b[1]), (b[0], y - .085, b[1])]
                    t.face([t.vert(p) for p in (q if s > 0 else q[::-1])], [color('coral')(p) for p in q])
        for s in (1, -1):
            for y in (1, -1):
                t.tube([(s * .06, y * 1.3, z - .27), (s * .5, y * 1.3, z - .07)], [(.024, .03)] * 2, color('teal'), 4, up=(0, 1, 0), cap0=False, cap1=False)
    for sx in (1, -1):
        for sy in (1, -1):
            t.tube([(sx * .87, sy * 1.37, 0), (sx * .87, sy * 1.37, 1.6)], [(.03, .03)] * 2, color('teal'), 6, cap0=False, cap1=False)
            t.ball((sx * .85, sy * 1.35, 1.62), .05, color('yellow'), 8, 5)
    t.rbox((0, 0, 1.65), (.26, 2.72, .06), color('teal'), .02)
    fit(t, 1.8, 2.8)


@thing('fixtures', 'cash-register')
def checkout(t):
    """Belt on the left, till on the right; the game turns it round, lowers it to 78% and adds the screen."""
    t.rbox((0, 0, .06), (2.38, 1.18, .12), color('teal2'), .03)
    t.rbox((0, 0, .55), (2.4, 1.2, .94), color('teal'), .07)
    for y in (1, -1):  # painted waves along both long sides
        n, z0, z1 = 25, .16, .52
        for name, off, top in (('white', .004, .5), ('sea', .008, .43), ('navy', .012, .29)):
            ids = [[t.vert((-1.12 + 2.24 * k / n, y * (.6 + off), z), None, (0, y, 0)) for k in range(n + 1) for z in ((z0,) if e == 0 else (top + .035 * math.sin(k / n * TAU * 5 + (0 if name != 'navy' else 2)),))] for e in (0, 1)]
            for k in range(n):
                q = [ids[0][k], ids[0][k + 1], ids[1][k + 1], ids[1][k]]
                t.face(q if y < 0 else q[::-1], [color(name)(None)] * 4)
    t.rbox((0, 0, 1.05), (2.5, 1.3, .1), color('wood'), .035)
    t.rbox((-.35, 0, 1.105), (1.72, .92, .07), color('silver'), .02)
    t.rbox((-.35, 0, 1.115), (1.64, .8, .07), color('dark'), .025)
    for k in range(9):
        t.rbox((-1.05 + k * .175, 0, 1.151), (.014, .78, .004), color('grey'), 0, 1)
    t.rbox((.68, .16, 1.115), (.3, .6, .05), color('white'), .02)       # scanner
    t.rbox((.68, .16, 1.14), (.2, .42, .012), color('red2'), 0, 1)
    t.rbox((.68, .16, 1.146), (.16, .014, .006), color('pink'), 0, 1)
    t.rbox((.86, -.34, 1.16), (.54, .42, .13), color('cream'), .04)   # till
    s = len(t.v)
    t.rbox((0, 0, 0), (.44, .2, .04), color('white'), .012)
    for i in range(4):
        for j in range(3):
            t.rbox((-.15 + i * .1, -.058 + j * .058, .026), (.076, .042, .022), color(('sea', 'yellow', 'coral', 'mint')[i]), 0, 1)
    t.move(s, 1, math.pi, .3, 0, (.86, -.2, 1.245))
    fit(t, 2.5, 1.3)


@thing('fixtures')
def freezer(t):
    t.rbox((0, 0, .05), (2.24, .76, .1), color('navy'), .03)
    t.rbox((0, 0, .44), (2.4, .9, .74), color('ice'), .1, 3)
    t.rbox((0, 0, .5), (2.39, .912, .1), color('pink2'), .03)
    t.rbox((0, 0, .62), (2.39, .908, .04), color('white'), .015)
    for x in (-.8, -.27, .27, .8):  # little scoops along the front and back
        for y in (1, -1):
            t.ball((x, y * .447, .31), (.075, .02, .07), color('rose' if x in (-.8, .27) else 'mint'), 10, 4)
            t.tube([(x, y * .45, .27), (x, y * .452, .16)], [(.055, .012), (.006, .008)], color('crust'), 4, up=(0, 1, 0))
    for y in (1, -1):
        t.rbox((0, y * .42, .81), (2.38, .06, .06), color('white'), .02)
    for x in (1, -1):
        t.rbox((x * 1.165, 0, .81), (.07, .88, .06), color('white'), .02)
    t.rbox((0, 0, .8), (2.28, .8, .05), color('foam'), .01)
    rnd = random.Random(9)
    for k in range(14):
        t.ball((rnd.uniform(-1.08, 1.08), rnd.uniform(-.36, .36), .823), (rnd.uniform(.03, .07), rnd.uniform(.03, .06), .014), color('white'), 6, 3)
    fit(t, 2.4, .9)


def fit(t, w, d):
    """Make the outside exactly w by d: fixtures must match the floor space the game gives them."""
    v = np.array(t.v)
    a, b = v.min(0), v.max(0)
    t.move(0, (w / (b[0] - a[0]), d / (b[1] - a[1]), 1))


def scallop(t, c, r=.08, uv='pink', uv2='rose', turn=0, tilt=-.5):
    s, n = len(t.v), 9
    for k in range(n):
        a = (k / (n - 1) - .5) * 2.2
        e = np.array([math.sin(a) * r, -math.cos(a) * r, 0])
        t.tube([(0, 0, .0), e * .55 + [0, 0, .022], e + [0, 0, .006]], [(.006, .006), (r * .13, .012), (r * .17, .009)], color(uv if k % 2 else uv2), 4, up=(0, 0, 1))
    t.rbox((0, .004, .004), (r * .55, r * .25, .016), color(uv), .006)
    t.move(s, 1, turn, tilt, 0, c)


@thing('fixtures', 'display-shells')
def shells(t):
    n = 20
    t.lathe([(0, 0), (.3, 0), (.33, .03), (.25, .1), (.2, .3), (.24, .56), (.34, .7)], color('wood'), n, sharp=70)
    t.lathe([(.215, .3), (.225, .33), (.215, .36)], color('coral'), n)
    t.lathe([(.34, .68), (.39, .69), (.4, .72), (.4, .77), (.385, .785), (.36, .785), (.355, .76), (0, .76)], color('teal'), n, sharp=50)
    t.lathe([(.356, .77), (.2, .785), (0, .79)], color('sand'), n, sharp=80)
    scallop(t, (-.16, -.12, .805), .11, 'coral', 'pink', -.2)
    scallop(t, (.15, -.16, .805), .095, 'white', 'cream', .3)
    scallop(t, (.02, .17, .805), .1, 'lilac', 'foam', .1)
    for k in range(5):  # starfish
        a = k * TAU / 5 + .3
        t.tube([(.2, .08, .805), (.2 + math.cos(a) * .045, .08 + math.sin(a) * .045, .803), (.2 + math.cos(a) * .09, .08 + math.sin(a) * .09, .796)], [(.024, .02), (.02, .015), (.007, .006)], color('orange'), 4, up=(0, 0, 1))
    path, rr = [], []  # a spiral sea snail
    for k in range(27):
        u = k / 26
        a = u * TAU * 3
        path.append((-.19 + (1 - u) * .055 * math.cos(a), .1 + (1 - u) * .055 * math.sin(a), .825 + u * .085))
        rr.append((.036 * (1 - u * .85),) * 2)
    t.tube(path, rr, bands(lambda p, a, b: 'sky' if a % 4 < 2 else 'white'), 6, up=(0, 0, 1))
    fit(t, .8, .8)


@thing('fixtures', 'shopping-basket')
def basket(t):
    t.rbox((0, 0, .012), (.29, .21, .024), color('coral'), .01)
    for k, z in enumerate((.07, .125)):
        g = 1 + z * .9
        loop = [(math.copysign(abs(math.cos(a)) ** .5, math.cos(a)) * .145 * g, math.copysign(abs(math.sin(a)) ** .5, math.sin(a)) * .105 * g, z) for a in [TAU * j / 16 for j in range(17)]]
        t.tube(loop, [(.008, .014)] * 17, color('coral'), 4, up=(0, 0, 1), cap0=False, cap1=False)
    loop = [(math.copysign(abs(math.cos(a)) ** .5, math.cos(a)) * .172, math.copysign(abs(math.sin(a)) ** .5, math.sin(a)) * .127, .175) for a in [TAU * j / 16 for j in range(17)]]
    t.tube(loop, [(.012, .016)] * 17, color('red2'), 4, up=(0, 0, 1), cap0=False, cap1=False)
    for j in range(14):
        a = TAU * j / 14
        c, s = math.copysign(abs(math.cos(a)) ** .5, math.cos(a)), math.copysign(abs(math.sin(a)) ** .5, math.sin(a))
        t.tube([(c * .143, s * .103, .02), (c * .17, s * .125, .17)], [(.008, .008)] * 2, color('coral'), 3, cap0=False, cap1=False)
    t.tube(spline([(-.165, 0, .17), (-.13, 0, .28), (0, 0, .32), (.13, 0, .28), (.165, 0, .17)], 9), [(.009, .012)] * 9, color('white'), 5, up=(0, 1, 0))


def crate(t, w=.54, h=.2, z=0.0):
    r = .012
    t.rbox((0, 0, z + .015), (w - .03, w - .03, .03), color('wood2'), 0, 1)
    for k in range(2):
        zz = z + .055 + k * .1
        for s in (1, -1):
            t.rbox((0, s * (w / 2 - .014), zz), (w, .028, .078), color('wood'), r)
            t.rbox((s * (w / 2 - .014), 0, zz), (.028, w - .05, .078), color('straw'), 0, 1)
    for sx in (1, -1):
        for sy in (1, -1):
            t.rbox((sx * (w / 2 - .045), sy * (w / 2 - .045), z + h / 2), (.05, .05, h), color('wood2'), 0, 1)


def heap(t, n, r, z, f, w=.4, seed=1):
    rnd = random.Random(seed)
    for k in range(n):
        side = int(math.ceil(math.sqrt(n)))
        i, j = k % side, k // side
        x, y = ((i + .5) / side - .5) * w, ((j + .5) / side - .5) * w
        s = len(t.v)
        f(t, k, rnd)
        t.move(s, 1, rnd.uniform(0, 6), rnd.uniform(-.35, .35), rnd.uniform(-.35, .35), (x + rnd.uniform(-.012, .012), y + rnd.uniform(-.012, .012), z + rnd.uniform(-.01, .015) + .03 * math.cos(x / w * 3) * math.cos(y / w * 3)))


@thing('fixtures', 'display-fruit')
def fruit_display(t):
    n = 16
    t.lathe([(0, 0), (.19, 0), (.2, .02), (.225, .2), (.22, .4), (.205, .5), (.18, .5), (0, .44)], bands(lambda p, a, b: 'wood' if b % 4 < 2 else 'straw'), n, sharp=50)
    for z in (.1, .4):
        t.lathe([(.212, z - .02), (.232, z - .015), (.232, z + .015), (.212, z + .02)], color('teal'), n)
    for k in range(7):
        a = k * TAU / 6
        x, y, z = (math.cos(a) * .118, math.sin(a) * .118, .5) if k < 6 else (0, 0, .585)
        s = len(t.v)
        fruit(t, .072, color(('red', 'orange', 'lime')[k % 3]), .95, 5, .02, .18, 9)
        t.tube([(0, 0, .11), (.005, 0, .15)], [(.006, .006)] * 2, color('bark'), 5)
        t.leaf([(.004, 0, .135), (.03, 0, .15), (.055, 0, .14)], .017, color('leaf'), n=4)
        t.move(s, 1, a, 0, .25 if k < 6 else 0, (x, y, z - .02))


# ---- Decor ----
@thing('decor', 'crate')
def crate_empty(t):
    crate(t, .54, .22)


@thing('decor')
def crate_tomatoes(t):
    crate(t)

    def f(t, k, rnd):
        t.lathe([(0, .001), (.044, .006), (.061, .034), (.058, .068), (.032, .092), (0, .09)], color('red'), 9, sharp=80)
        for q in range(4):
            a = q * TAU / 4
            t.leaf([(0, 0, .092), (math.cos(a) * .02, math.sin(a) * .02, .1), (math.cos(a) * .042, math.sin(a) * .042, .09)], .014, color('leaf'), n=3, sides=3)
    heap(t, 9, .06, .13, f)


@thing('decor')
def crate_carrots(t):
    crate(t)
    for k in range(6):
        s = len(t.v)
        one_carrot(t, .3, .04, 6, 0, 4)
        t.move(s, 1, math.pi / 2 + (k % 2) * .08 - .04, 0, .0, (-.19 + k * .075, .0, .17 + (k % 2) * .035))


@thing('decor')
def crate_onions(t):
    crate(t)

    def f(t, k, rnd):
        t.lathe([(0, .0), (.03, .004), (.062, .035), (.068, .062), (.055, .095), (.022, .118), (.01, .15), (0, .152)], bands(lambda p, a, b: 'onion' if b % 3 else 'crust2'), 9, sharp=80)
    heap(t, 9, .06, .12, f, seed=3)


@thing('decor')
def crate_potatoes(t):
    crate(t)

    def f(t, k, rnd):
        t.ball((0, 0, .06), (.082, .06, .055), color('potato'), 9, 5)
        for q in range(0):
            a = q * 2.1
            t.ball((math.cos(a) * .045, math.sin(a) * .03, .102), (.007, .006, .004), color('bark'), 5, 3)
    heap(t, 9, .06, .13, f, seed=5)


@thing('decor')
def crate_lettuce(t):
    crate(t)

    def f(t, k, rnd):
        t.ball((0, 0, .07), (.07, .07, .068), color('lime'), 8, 5)
        for q in range(7):
            a = q * TAU / 7
            c, s = math.cos(a), math.sin(a)
            t.leaf([(c * .02, s * .02, .01), (c * .098, s * .098, .055), (c * .1, s * .1, .125)], .052, color('green' if q % 2 else 'lime'), (c, s, 0), 4)
    heap(t, 4, .1, .12, f, .42, 2)


def jar(t, r, h, fill, lid):
    t.lathe([(0, 0), (r * .85, 0), (r, .012), (r, h * .72), (r * .8, h * .82)], color(fill), 12, sharp=60)
    t.lathe([(r * 1.01, h * .24), (r * 1.01, h * .55)], color('cream'), 12)
    t.lathe([(r * .78, h * .82), (r * .92, h * .83), (r * .92, h * .97), (r * .8, h), (0, h)], color(lid), 12)
    t.shine((-r * .6, -r * .84, h * .66), r * .18, 0, -.6)


@thing('decor')
def jar_a_medium(t):
    jar(t, .075, .2, 'berry', 'sky')


@thing('decor')
def jar_b_small(t):
    jar(t, .085, .165, 'orange', 'coral')


@thing('decor')
def cactus_small_a(t):
    t.lathe([(0, 0), (.07, 0), (.088, .085), (.1, .087), (.1, .115), (.085, .115), (0, .1)], color('coral'), 18)
    t.lathe([(0, .1), (.055, .1), (.075, .15), (.07, .22), (.045, .262), (0, .275)], bands(lambda p, a, b: 'green' if b % 2 else 'leaf'), 16, lobes=8, depth=.09, sharp=80)
    t.ball((.082, 0, .205), (.03, .028, .038), color('green'), 10, 7)
    for k in range(5):
        a = k * TAU / 5
        t.leaf([(.0, 0, .272), (math.cos(a) * .02, math.sin(a) * .02, .29), (math.cos(a) * .038, math.sin(a) * .038, .286)], .013, color('pink2'), n=4)
    t.ball((0, 0, .284), .01, color('yellow'), 6, 4)


def frame(t, w, h):
    b = w * .115
    t.rbox((0, -.02, 0), (w - .02, .04, h - .02), color('cream'), .008)
    for s in (1, -1):
        t.rbox((0, -.037, s * (h / 2 - b / 2)), (w, .074, b), color('wood'), .018)
        t.rbox((s * (w / 2 - b / 2), -.037, 0), (b, .07, h - b * 1.6), color('wood'), .018)
        for q in (1, -1):
            t.ball((s * (w / 2 - b * .55), -.07, q * (h / 2 - b * .55)), (b * .36, .012, b * .36), color('yellow'), 7, 3)


@thing('decor')
def pictureframe_large_a(t):
    frame(t, .81, .96)


@thing('decor')
def pictureframe_medium(t):
    frame(t, .56, .72)


@thing('decor')
def pictureframe_small_a(t):
    frame(t, .4, .48)


@thing('decor')
def shelf_a_small(t):
    t.rbox((0, -.19, .08), (.9, .38, .04), color('wood'), .014)
    t.rbox((0, -.012, .0), (.8, .024, .1), color('wood2'), .008)
    for s in (1, -1):
        t.tube(spline([(s * .3, -.02, -.2), (s * .3, -.09, -.08), (s * .3, -.3, .055)], 5), [(.018, .016)] * 5, color('teal'), 5, up=(1, 0, 0))
        t.rbox((s * .3, -.015, -.07), (.045, .03, .28), color('teal'), .01)


@thing('decor')
def book_set(t):
    x = -.15
    for c, w, h, lean in (('coral', .05, .2, 0), ('navy', .042, .18, 0), ('yellow', .055, .195, 0), ('mint', .04, .17, 0), ('lilac', .046, .185, .22)):
        s = len(t.v)
        t.rbox((0, 0, h / 2), (w, .14, h), color(c), .008)
        t.rbox((0, .006, h / 2), (w * .74, .136, h + .002), color('white'), 0, 1)
        t.rbox((0, -.0712, h * .74), (w * .8, .003, .02), color('cream'), 0, 1)
        t.move(s, 1, 0, 0, -lean, (x + w / 2 + (.03 if lean else 0), 0, 0))
        x += w + .003
    t.move(0, 1, at=(0, 0, -.1))  # hangs from its middle, like the frames


@thing('decor')
def palm(t):
    H, n = 4.6, 10
    trunk = [(.55 * (k / (n - 1)) ** 1.8, 0, H * k / (n - 1)) for k in range(n)]
    # Each ring of the trunk flares a little, so the outline steps like real palm bark.
    path, rr = [], []
    for k in range(n - 1):
        a, b = np.array(trunk[k]), np.array(trunk[k + 1])
        r = .17 - .07 * k / (n - 2) + (.05 if k == 0 else 0)
        path += [a, a * .06 + b * .94]
        rr += [(r * .86, r * .86), (r * 1.1, r * 1.1)]
    t.tube(path, rr, bands(lambda p, a, b: 'wood2' if a % 2 == 0 else 'bark'), 7, up=(0, 1, 0))
    top = np.array([.55, 0, H - .05])
    for k in range(10):
        a, high = k * TAU / 10 + (k % 2) * .12, k % 2
        out, side = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        L, m = 2.15 - .25 * high, 13
        rings = []
        for i in range(m):
            u = i / (m - 1)
            rib = top + out * (L * (u * .95 + .05 * math.sin(u * 3))) + [0, 0, (.75 + .5 * high) * u - (1.75 + .1 * high) * u * u + .05]
            w = .44 * table([(0, .2), (.2, .75), (.5, 1), (.8, .7), (1, .02)], u) * (1 if i % 2 else .55)
            back = -out * w * .35
            rings.append([rib - side * w + back * -1 - [0, 0, w * .5], rib, rib + side * w + back * -1 - [0, 0, w * .5]])
        t.grid(rings, bands(lambda p, i, j, h=high: ('lime' if h else 'green') if j else ('green' if h else 'leaf')), closed=False)
    for k in range(3):
        a = k * TAU / 3 + .4
        t.ball(top + [math.cos(a) * .17, math.sin(a) * .17, -.08], (.13, .13, .14), color('cocoa'), 6, 4)


# ---- Blender: mesh and GLB ----
def slim(path, uri):
    """Point the material at the shared colour sheet beside the file instead of a packed copy, and
    store normals and texture coordinates as 16-bit numbers (a quarter smaller, looks the same)."""
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    j, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    drop = {im.pop('bufferView') for im in j['images'] if 'bufferView' in im}
    for im in j['images']:
        im.pop('mimeType', None)
        im['uri'] = uri
    short = {}
    for mesh in j['meshes']:
        for part in mesh['primitives']:
            for key, kind, comp, top in (('NORMAL', '<i2', 5122, 32767), ('TEXCOORD_0', '<u2', 5123, 65535)):
                a = j['accessors'][part['attributes'][key]]
                v, n = j['bufferViews'][a['bufferView']], 3 if key == 'NORMAL' else 2
                at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
                data = np.frombuffer(blob, '<f4', a['count'] * n, at).reshape(-1, n)
                q = np.zeros((len(data), n + n % 2), kind)  # padded to 4 bytes a step
                q[:, :n] = np.round(np.clip(data, -1 if n == 3 else 0, 1) * top)
                short[a['bufferView']] = q.tobytes()
                a.update(componentType=comp, normalized=True)
                a.pop('min', None), a.pop('max', None)
                if n % 2:
                    v['byteStride'] = 8
    for key in ('extensionsUsed', 'extensionsRequired'):
        j[key] = sorted({*j.get(key, []), 'KHR_mesh_quantization'})
    out, views, new = b'', [], {}
    for i, v in enumerate(j['bufferViews']):
        if i in drop:
            continue
        part = short.get(i) or blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        out += b'\0' * (-len(out) % 4)
        new[i] = len(views)
        views.append({**v, 'byteOffset': len(out), 'byteLength': len(part)})
        out += part
    out += b'\0' * (-len(out) % 4)
    for a in j['accessors']:
        a['bufferView'] = new[a['bufferView']]
    j['bufferViews'], j['buffers'] = views, [{'byteLength': len(out)}]
    text = json.dumps(j, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(out)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(out), 0x004E4942) + out)


def build(name, out):
    folder, f = THINGS[name]
    t = Thing()
    f(t)
    t.outward(closed=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new(name)
    me.from_pydata(t.v, [], t.f)
    layer, k = me.uv_layers.new(name='UVMap'), 0
    for uvs in t.uv:
        for uv in uvs:
            layer.data[k].uv = uv
            k += 1
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    normals = [tuple(v.normal) for v in me.vertices]
    for i, n in t.n.items():
        normals[i] = n
    me.normals_split_custom_set_from_vertices(normals)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    mat = bpy.data.materials.new('anime')
    mat.use_nodes = True
    img = mat.node_tree.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(os.path.join(out, folder, 'Textures', 'anime.png'))
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Metallic'].default_value = 0
    bsdf.inputs['Roughness'].default_value = 1
    mat.node_tree.links.new(img.outputs['Color'], bsdf.inputs['Base Color'])
    mat.use_backface_culling = name != 'palm'  # its leaves are thin sheets; elsewhere hidden insides cost time
    me.materials.append(mat)
    path = os.path.join(out, folder, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_animations=False, export_normals=True, export_tangents=False)
    slim(path, 'Textures/anime.png')
    v = np.array(t.v)
    size = v.max(0) - v.min(0)
    print(f'{name}: {sum(len(p.vertices) - 2 for p in me.polygons)} triangles, {size[0]:.2f} x {size[1]:.2f} x {size[2]:.2f} m, from z {v[:, 2].min():.3f}, {os.path.getsize(path) // 1024} KB')


if __name__ == '__main__':
    out, names = os.path.abspath(sys.argv[1]), sys.argv[2:]
    if names == ['sheet'] or not names:
        for folder in ('products', 'fixtures', 'decor'):
            paint_sheet(os.path.join(out, folder, 'Textures', 'anime.png'))
    if names == ['names']:
        print('\n'.join(THINGS))
    elif names != ['sheet']:
        for name in names or THINGS:
            build(name, out)
