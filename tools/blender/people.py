"""Builds the eight people of Seaside Grocery: python people.py OUT_DIR [name ...]

Original designs made for this game. One rig and one set of clips; each person has their own
hair and outfit. Faces, hair shine and clothes are painted by the game (public/render/paint.js).
"""
import math
import os
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas as A
from shapes import TAU, Builder, smooth, spline, table

# ---- The rig: name, parent, head, tail ----
HEAD_Z = 1.27
ARM = math.radians(38)  # arms hang this far out from straight down in the model's own pose
SH = (0.135, 0.0, 1.135)
UP, LO = 0.215, 0.2
HIP, KNEE, ANKLE = 0.76, 0.42, 0.085


def along(side, d):
    return (side * (SH[0] + math.sin(ARM) * d), 0.0, SH[2] - math.cos(ARM) * d)


BONES = [('Hips', None, (0, 0, 0.8), (0, 0, 0.9)), ('Spine', 'Hips', (0, 0, 0.9), (0, 0, 1.02)),
         ('Chest', 'Spine', (0, 0, 1.02), (0, 0, 1.2)), ('Neck', 'Chest', (0, 0, 1.2), (0, 0.0, HEAD_Z)),
         ('Head', 'Neck', (0, 0, HEAD_Z), (0, 0, 1.66)),
         ('HairB', 'Head', (0, 0.145, 1.37), (0, 0.19, 1.0))]
for s, n in ((1, 'L'), (-1, 'R')):
    BONES += [('UpperArm.' + n, 'Chest', along(s, 0), along(s, UP)), ('LowerArm.' + n, 'UpperArm.' + n, along(s, UP), along(s, UP + LO)),
              ('Hand.' + n, 'LowerArm.' + n, along(s, UP + LO), along(s, UP + LO + 0.1)),
              ('UpperLeg.' + n, 'Hips', (s * 0.075, 0, HIP), (s * 0.075, 0, KNEE)), ('LowerLeg.' + n, 'UpperLeg.' + n, (s * 0.075, 0, KNEE), (s * 0.075, 0, ANKLE)),
              ('Foot.' + n, 'LowerLeg.' + n, (s * 0.075, 0, ANKLE), (s * 0.075, -0.12, 0.03)),
              ('Hair' + n, 'Head', (s * 0.19, 0.06, 1.61), (s * 0.27, 0.08, 1.1))]


def body_weights(p):
    z = p[2]
    if z > 1.18:
        t = smooth(1.18, 1.25, z)
        return {'Chest': 1 - t, 'Neck': t}
    if z > 0.96:
        t = smooth(0.96, 1.08, z)
        return {'Spine': 1 - t, 'Chest': t}
    t = smooth(0.84, 0.95, z)
    return {'Hips': 1 - t, 'Spine': t}


def skirt_weights(p):
    """A skirt follows the hips at the top and swings a little with the legs lower down."""
    x, _, z = p
    if z > 0.8:
        return body_weights(p)
    t, side = 0.62 * smooth(0.8, 0.5, z) if z < 0.8 else 0, smooth(-0.12, 0.12, x)
    return {'Hips': 1 - t, 'UpperLeg.L': t * side, 'UpperLeg.R': t * (1 - side)}


def apron_weights(p):
    """An apron rides on the thighs, so a big stride pushes it instead of poking through."""
    if p[2] > 0.84:
        return body_weights(p)
    t, side = .78 * smooth(.84, .66, p[2]), smooth(-.09, .09, p[0])
    return {'Hips': 1 - t, 'UpperLeg.L': t * side, 'UpperLeg.R': t * (1 - side)}


def arm_weights(n):
    s = 1 if n == 'L' else -1

    def f(p):
        d = (s * p[0] - SH[0]) * math.sin(ARM) - (p[2] - SH[2]) * math.cos(ARM)
        a, e, w = smooth(-0.05, 0.05, d), smooth(UP - 0.045, UP + 0.045, d), smooth(UP + LO - 0.03, UP + LO + 0.02, d)
        return {'Chest': 1 - a, 'UpperArm.' + n: a * (1 - e), 'LowerArm.' + n: a * e * (1 - w), 'Hand.' + n: a * e * w}
    return f


def leg_weights(n):
    def f(p):
        z = p[2]
        h, k, a = smooth(HIP + 0.07, HIP - 0.05, z) if z > HIP - 0.05 else 1, 0, 0
        if z < KNEE + 0.06:
            k = 1 - smooth(KNEE - 0.06, KNEE + 0.06, z)
        if z < ANKLE + 0.04:
            a = 1 - smooth(ANKLE - 0.01, ANKLE + 0.04, z)
        return {'Hips': 1 - h, 'UpperLeg.' + n: h * (1 - k), 'LowerLeg.' + n: h * k * (1 - a), 'Foot.' + n: h * k * a}
    return f


def only(bone):
    return lambda p: {bone: 1.0}


# ---- The head: width, front and back depth from chin (0) to crown (1) ----
CHIN, CROWN = 1.262, 1.665
WIDE = [(0, 0), (.03, .24), (.09, .45), (.18, .68), (.28, .86), (.4, .97), (.54, 1), (.7, .96), (.83, .8), (.93, .53), (1, 0)]
FRONT = [(0, .1), (.03, .6), (.09, .74), (.18, .83), (.3, .89), (.45, .92), (.6, .95), (.75, .9), (.86, .74), (.95, .44), (1, 0)]
BACK = [(0, -.1), (.03, -.05), (.09, .1), (.18, .36), (.3, .74), (.45, .97), (.6, 1.02), (.75, .96), (.86, .78), (.95, .46), (1, 0)]
RX, RY = 0.166, 0.176


def head_point(t, a, grow=1.0, lift=0.0):
    """Point on the head at height t and angle a (0 = straight ahead, + = its left)."""
    c, s = math.cos(a), math.sin(a)
    e = 2 / 2.25
    x = RX * table(WIDE, t) * math.copysign(abs(s) ** e, s)
    y = -RY * table(FRONT, t) * c ** e if c >= 0 else RY * table(BACK, t) * abs(c) ** e
    z = CHIN + (CROWN - CHIN) * t
    mid = np.array([0, 0.0, 1.48])
    p = np.array([x, y, z])
    return mid + (p - mid) * grow + np.array([0, 0, lift])


def head_normal(p, flat=0.0):
    """Soft, round normals so the face shades as one clean shape."""
    d = np.array([p[0] / RX, p[1] / RY, (p[2] - 1.47) / 0.21])
    d = d / (np.linalg.norm(d) or 1)
    d = d * (1 - flat) + np.array([0, -1, 0.35]) * flat
    return tuple(d / np.linalg.norm(d))


class Person:
    def __init__(self, palette):
        self.b, self.palette = Builder(), palette

    def slot(self, name):
        uv = A.slot([n for n, _ in self.palette].index(name))
        return lambda p, i=0, j=0: uv

    def cloth(self, p, i=0, j=0):
        return A.box(A.CLOTH, A.CLOTH_BOX, p[0], p[2])

    def hair_uv(self, p, i=0, j=0):
        a = math.atan2(p[0], -p[1]) / TAU + 0.5
        return A.region(A.HAIR, a, (p[2] - A.HAIR_BOX[0]) / (A.HAIR_BOX[1] - A.HAIR_BOX[0]))

    # -- body parts --
    def head(self, ears=True):
        ts = [.01, .04, .1, .17, .23, .28, .34, .43, .55, .67, .78, .88, .96]
        seg, skin = 24, self.slot('Skin')
        rings = []
        for t in ts:
            ring = []
            for j in range(seg):
                a = TAU * j / seg - math.pi
                p = head_point(t, a)
                # A small nose: just enough for the outline and a hint in profile.
                p[1] -= 0.016 * math.exp(-((p[0] / 0.018) ** 2) - ((t - 0.27) / 0.045) ** 2) * (abs(a) < 0.6)
                ring.append(p)
            rings.append(ring)

        def uv(p, i, j):
            return A.box(A.FACE, A.FACE_BOX, p[0], p[2])
        n0 = len(self.b.f)
        self.b.grid(rings, uv, cap0=True, cap1=True, weights=only('Head'), normal=lambda p: head_normal(p, .35 if p[1] < -0.05 else 0))
        for k in range(n0, len(self.b.f)):  # the back of the head is plain skin
            if np.mean([self.b.v[i][1] for i in self.b.f[k]]) > 0.0:
                self.b.uv[k] = [skin(None)] * len(self.b.f[k])
        if ears:
            for s in (1, -1):
                self.b.ball((s * 0.166, 0.012, 1.425), (0.018, 0.028, 0.04), skin, 6, 5, only('Head'))
        self.b.tube([(0, 0.012, 1.17), (0, 0.012, 1.22), (0, 0.008, 1.3)], [(0.047, 0.045), (0.041, 0.04), (0.046, 0.045)], skin, 8, cap0=False, cap1=False,
                    weights=lambda p: {'Neck': 1 - smooth(1.24, 1.3, p[2]), 'Head': smooth(1.24, 1.3, p[2])} if p[2] > 1.2 else body_weights(p))

    def torso(self, rings, uv, seg=16, power=2.3, weights=body_weights, cap0=True, cap1=True, pleats=0, wave=0.0):
        """rings: (z, half width, half depth, y offset)."""
        out = []
        for z, rx, ry, oy in rings:
            ring = []
            for j in range(seg):
                a, e = TAU * j / seg, 2 / power
                c, s = math.cos(a), math.sin(a)
                k = 1 + (wave * smooth(rings[-1][0], rings[0][0], z) * math.cos(a * pleats) if pleats else 0)
                ring.append(np.array([rx * k * math.copysign(abs(c) ** e, c), oy + ry * k * math.copysign(abs(s) ** e, s), z]))
            out.append(ring)
        self.b.grid(out, uv, cap0=cap0, cap1=cap1, weights=weights)

    def arm(self, n, uv, r0=0.036, r1=0.03, start=0.0, end=UP + LO):
        s = 1 if n == 'L' else -1
        ds = [start + (end - start) * k / 5 for k in range(6)]
        self.b.tube([along(s, d) for d in ds], [(r0 + (r1 - r0) * smooth(0, UP + LO, d),) * 2 for d in ds], uv, 8, weights=arm_weights(n))

    def sleeve(self, n, uv, length, r0, r1, cuff=None):
        s = 1 if n == 'L' else -1
        ds = [-0.05, -0.036, 0.0] + [length * k / 3 for k in range(1, 4)]
        rr = [r0 * 0.3, r0 * 0.66, r0 * 0.93] + [r0 + (r1 - r0) * k / 3 for k in range(1, 4)]
        self.b.tube([along(s, d) for d in ds], [(r, r) for r in rr], uv, 9, weights=arm_weights(n), cap1=False)
        # Turn the hem inwards so it has thickness.
        self.b.tube([along(s, length), along(s, length - 0.03)], [(r1, r1), (r1 * 0.8, r1 * 0.8)], cuff or uv, 9, weights=arm_weights(n), cap0=False, cap1=True)
        if cuff:
            self.b.tube([along(s, length - 0.028), along(s, length + 0.004)], [(r1 * 1.05,) * 2] * 2, cuff, 9, weights=arm_weights(n))

    def hand(self, n):
        s, skin, w = (1 if n == 'L' else -1), self.slot('Skin'), only('Hand.' + n)
        o = np.array(along(s, UP + LO))
        d = np.array([s * math.sin(ARM), 0, -math.cos(ARM)])       # down the arm
        f = np.array([0, -1.0, 0])                                  # towards the thumb (front)
        self.b.tube([o - d * .012, o + d * .02, o + d * .05, o + d * .066], [(.02, .025), (.019, .034), (.018, .036), (.014, .03)], skin, 8, up=(0, 1, 0), weights=w)
        for k, ln in enumerate((.046, .054, .05, .04)):
            b0 = o + d * .056 + f * (.0255 - k * .017)
            self.b.tube([b0, b0 + d * ln * .6 - np.array([s * .003, 0, 0]), b0 + d * ln - np.array([s * .01, 0, 0])], [(.0098, .0094), (.0094, .009), (.005, .005)], skin, 4, weights=w, cap0=False)
        t0 = o + d * .018 + f * .024
        self.b.tube([t0, t0 + d * .024 + f * .022, t0 + d * .05 + f * .026], [(.012, .012), (.0115, .011), (.006, .006)], skin, 5, weights=w, cap0=False)

    def leg(self, n, uv=None, top=HIP + .05, r=1.0):
        x = 0.075 if n == 'L' else -0.075
        prof = [(0.1, .034), (.16, .036), (.28, .049), (.36, .047), (.42, .046), (.55, .058), (.7, .07), (.81, .074)]
        zs = [top] + [z for z in (.68, .56, .47, .41, .34, .25, .15, .07) if z < top - .03]
        self.b.tube([(x, .006 * math.sin((z - .1) * 5), z) for z in zs], [(table(prof, z) * r,) * 2 for z in zs], uv or self.slot('Skin'), 9, weights=leg_weights(n))

    def trouser(self, n, uv, end, r_top, r_end, cuff=None):
        x = 0.075 if n == 'L' else -0.075
        zs = [HIP + .06 - (HIP + .06 - end) * k / 6 for k in range(7)]
        rad = [(r_top + (r_end - r_top) * smooth(0, 1, k / 6)) for k in range(7)]
        w = leg_weights(n)
        self.b.tube([(x * (1 + .05 * k / 6), 0, z) for k, z in enumerate(zs)], [(r, r * 1.08) for r in rad], uv, 10, weights=w, cap1=False)
        self.b.tube([(x * 1.05, 0, end), (x * 1.05, 0, end + .03)], [(r_end, r_end * 1.08), (r_end * .75, r_end * .8)], cuff or uv, 10, weights=w, cap0=False)
        if cuff:
            self.b.tube([(x * 1.05, 0, end + .045), (x * 1.05, 0, end - .004)], [(r_end * 1.09, r_end * 1.17)] * 2, cuff, 10, weights=w)

    def shoe(self, n, upper, sole, high=False, sock=None):
        s = 1 if n == 'L' else -1
        x, w = s * 0.078, only('Foot.' + n)
        ys = [.062, .05, .02, -.02, -.06, -.1, -.135, -.152]
        wide = [.024, .037, .042, .044, .049, .049, .037, .016]
        tall = [.05, .078, .086, .08, .064, .052, .04, .022]

        def rings(z0, tops, k):
            out = []
            for y, wd, tp in list(zip(ys, wide, tops))[::1 if k == 1 else 2] + ([] if k == 1 else [(ys[-1], wide[-1], tops[-1])]):
                ring = []
                for j in range(10):
                    a = TAU * j / 10
                    c, d = math.cos(a), math.sin(a)
                    zz = z0 + (tp - z0) * max(0, d) ** .7 if d > 0 else z0 + d * 0.0
                    ring.append(np.array([x + s * .004 * (y < -.05) + wd * k * math.copysign(abs(c) ** .8, c), y * (1.03 if k > 1 else 1), zz]))
                out.append(ring)
            return out
        self.b.grid(rings(.02, tall, 1.0), upper, cap0=True, cap1=True, weights=w, flip=False)
        self.b.grid(rings(.0, [.026] * 8, 1.1), sole, cap0=True, cap1=True, weights=w, flip=False)
        if sock:
            lw = leg_weights(n)
            self.b.tube([(x * .97, .012, z) for z in (.06, .1, .15, .175)], [(.037,) * 2, (.038,) * 2, (.041,) * 2, (.042,) * 2], sock, 9, weights=lw)

    def shell(self, prof, gap, uv, thick=.93, seg=18, dy=0.0, weights=body_weights, power=2.3):
        """An open garment over the torso (shirt, waistcoat, apron): a wall with a gap at the front.
        gap(z) -> (from, to) angles, 0 straight ahead."""
        rings, e = [], 2 / power
        for k in (1.0, thick):
            for z, rx, ry in (prof if k == 1 else prof[::-1]):
                a0, a1 = gap(z)
                ring = []
                for j in range(seg + 1):
                    a = a0 + (a1 - a0) * j / seg
                    c, d = math.cos(a), math.sin(a)
                    ring.append(np.array([rx * k * math.copysign(abs(d) ** e, d), dy - ry * k * math.copysign(abs(c) ** e, c), z]))
                rings.append(ring)
        self.b.grid(rings, uv, closed=False, weights=weights)

    # -- hair --
    def cap(self, front=.8, side=.42, back=.1, grow=1.075, seg=26, rows=7, part=0.0):
        """The mass of hair on the skull. front/side/back: how low it comes (0 chin, 1 crown)."""
        rings = []
        lows = []
        for j in range(seg):
            a = TAU * j / seg - math.pi
            u = abs(a) / math.pi  # 0 front, 1 back
            low = front + (side - front) * smooth(.2, .42, u) + (back - side) * smooth(.5, .8, u)
            lows.append((a, low))
        for i in range(rows + 1):
            k = math.sin(i / rows * math.pi / 2)
            rings.append([head_point(min(.996, low + (.996 - low) * k), a, grow + .012 * math.sin(k * math.pi), .004) for a, low in lows])
        inner = [head_point(low + .01, a, grow - .07) for a, low in lows]
        self.b.grid([inner] + rings, self.hair_uv, cap1=True, weights=only('Head'), normal=self.hair_normal)

    def hair_normal(self, p):
        d = np.array([p[0], p[1] - .01, (p[2] - 1.45) * .9])
        return tuple(d / (np.linalg.norm(d) or 1))

    def lock(self, pts, wide, thick, n=6, seg=4, bone='Head', loose=None, point=1.0, blend=.45):
        """One shaped lock of hair: widest near its root, ending in a point."""
        n = min(n, 7)
        path = spline(pts, n)
        prof = [table([(0, .62), (.25, 1), (.6, .82), (.85, .45), (1, .04 if point else .5)], k / (n - 1)) for k in range(n)]
        b, start = self.b, len(self.b.v)
        mid = np.array([0, .01, 1.45])
        # Each ring lies flat against the head: thin outwards, wide across.
        rings = []
        for i, p in enumerate(path):
            t = path[min(i + 1, n - 1)] - path[max(i - 1, 0)]
            t = t / (np.linalg.norm(t) or 1)
            out = p - np.array([mid[0], mid[1], min(p[2], mid[2])])
            out = out - t * np.dot(out, t)
            out = out / (np.linalg.norm(out) or 1)
            s = np.cross(t, out)
            rings.append([p + s * wide * prof[i] * math.cos(TAU * j / seg) + out * thick * prof[i] * math.sin(TAU * j / seg) for j in range(seg)])
        w = loose or only(bone)
        ids = b.grid(rings, self.hair_uv, cap0=True, cap1=True, weights=w)
        for i, ring in enumerate(rings):  # shade halfway between the lock's own shape and the whole head
            for j, p in enumerate(ring):
                own = p - path[i]
                own = own / (np.linalg.norm(own) or 1)
                m = own * (1 - blend) + np.array(self.hair_normal(p)) * blend
                b.n[ids[i][j]] = tuple(m / (np.linalg.norm(m) or 1))

    def fringe(self, specs, t0=.93, wide=.034, thick=.013, grow=1.12):
        """specs: (angle at the root, angle at the tip, how low the tip comes, width factor)."""
        for a0, a1, low, k in specs:
            pts = []
            for q in range(5):
                u = q / 4
                pts.append(head_point(t0 + (low - t0) * u, a0 + (a1 - a0) * u ** 1.3, grow + .03 * math.sin(u * math.pi) - .015 * u))
            self.lock(pts, wide * k, thick, 8)


def hang(bone, z0, z1, base='Head'):
    def f(p):
        t = smooth(z0, z1, p[2])
        return {base: 1 - t, bone: t}
    return f


FRINGE = [(-.75, -.92, .5, 1), (-.45, -.55, .57, 1.1), (-.15, -.22, .6, 1.1), (.15, .08, .59, 1.05), (.45, .42, .57, 1.1), (.75, .88, .5, 1)]


def side_locks(p, low=1.24, x=.176, wide=.03, y=-.06):
    for s in (1, -1):
        p.lock([(s * .1, -.12, 1.63), (s * .165, -.095, 1.53), (s * x, y, 1.4), (s * (x - .008), y - .01, low)], wide, .016, 9)


BASE = [('Skin', '#F1C7A3'), ('Shirt', '#FF8FB4'), ('Pants', '#3F6FA8'), ('Hair', '#7A4A38'), ('Face', '#4A2C36'), ('White', '#FFFDF6'), ('Shoes', '#FF7F6B')]


def limbs(p, top=HIP + .05, arm_uv=None):
    """top: where the legs start (just above the hem under a skirt, so a stride never pokes through)."""
    for n in 'LR':
        p.arm(n, arm_uv or p.slot('Skin'))
        p.hand(n)
        p.leg(n, top=top)


def tee(p, bottom=.8, flare=1.0, sleeve=.15, uv=None, cuff=None, r=(.056, .064), collar=None):
    uv = uv or p.cloth
    p.torso([(bottom, .128 * flare, .094 * flare, 0), (bottom + .012, .134 * flare, .1 * flare, 0), (.9, .124 * (1 + (flare - 1) * .6), .09 * (1 + (flare - 1) * .6), 0), (1.0, .125, .088, 0), (1.09, .134, .09, 0),
             (1.145, .13, .083, .002), (1.18, .098, .066, .005), (1.205, .055, .05, .01)], uv)
    for n in 'LR':
        p.sleeve(n, uv, sleeve, *r, cuff)
    if collar:
        p.torso([(1.188, .066, .06, .007), (1.2, .067, .061, .007), (1.216, .054, .052, .01)], collar, 16, cap0=False)


# ---- The eight people ----
def sundress():
    """Long straight hair with a blunt fringe, a sundress with straps, and sandals."""
    p = Person(BASE)
    p.head()
    limbs(p, .56)
    p.torso([(1.02, .112, .082, 0), (1.09, .121, .084, 0), (1.145, .122, .078, .002), (1.18, .09, .06, .005), (1.2, .052, .047, .01)], p.slot('Skin'))
    p.torso([(.5, .235, .205, 0), (.512, .238, .208, 0), (.6, .205, .175, 0), (.72, .16, .13, 0), (.84, .126, .096, 0), (.92, .113, .086, 0), (1.0, .12, .09, 0), (1.08, .13, .094, 0), (1.115, .127, .09, 0)],
            p.cloth, 32, weights=skirt_weights, pleats=8, wave=.045, cap0=True)
    p.torso([(.915, .117, .09, 0), (.945, .117, .09, 0)], p.slot('White'), 24)
    for s in (1, -1):
        p.b.tube(spline([(s * .062, -.084, 1.1), (s * .07, -.066, 1.165), (s * .072, .0, 1.192), (s * .066, .07, 1.15), (s * .06, .088, 1.09)], 8), [(.014, .006)] * 8, p.cloth, 6, up=(0, 0, 1), weights=body_weights)
    for n in 'LR':
        p.shoe(n, p.slot('Shoes'), p.slot('White'))
    p.cap(.86, .3, .05, 1.085)
    p.fringe([(-.95, -1.02, .5, 1), (-.62, -.68, .52, 1.15), (-.3, -.34, .54, 1.2), (.02, 0, .55, 1.2), (.32, .34, .54, 1.2), (.64, .68, .52, 1.15), (.95, 1.02, .5, 1)])
    side_locks(p, 1.14)
    w = hang('HairB', 1.36, 1.1)
    for a in (-1.15, -.72, -.36, 0, .36, .72, 1.15):
        x, y = math.sin(a), math.cos(a)
        p.lock([(x * .1, .1 * y + .03, 1.62), (x * .185, .168 * y + .02, 1.46), (x * .19, .175 * y + .03, 1.25), (x * .185, .165 * y + .04, 1.05), (x * .15, .15 * y + .04, .88 + .05 * abs(a))], .068, .03, 11, 8, loose=w)
    return p


def twintails():
    """Two high tails with ribbons, a short sailor-collar top and a pleated skirt."""
    p = Person(BASE + [('Accent', '#FFD24A')])
    p.head()
    limbs(p, .635)
    tee(p, .84, 1.0, .12, collar=None, cuff=p.slot('White'), r=(.056, .066))
    p.torso([(.575, .2, .172, 0), (.585, .203, .175, 0), (.7, .166, .138, 0), (.82, .127, .098, 0), (.87, .121, .092, 0)], p.slot('Pants'), 48, weights=skirt_weights, pleats=12, wave=.05)
    # Sailor collar and bow
    p.torso([(1.125, .136, .101, .002), (1.165, .118, .083, .004), (1.196, .07, .063, .008), (1.212, .054, .054, .01)], p.slot('White'), 20, cap0=False)
    for s in (1, -1):
        p.b.tube([(0, -.098, 1.115), (s * .035, -.105, 1.128), (s * .062, -.1, 1.118)], [(.008, .008), (.017, .02), (.012, .024)], p.slot('Accent'), 8, up=(0, 0, 1), weights=only('Chest'))
        p.b.tube([(0, -.098, 1.11), (s * .02, -.106, 1.07), (s * .03, -.104, 1.045)], [(.007, .007), (.012, .005), (.014, .004)], p.slot('Accent'), 6, up=(0, 1, 0), weights=only('Chest'))
    p.b.ball((0, -.105, 1.114), .014, p.slot('Accent'), 8, 6, only('Chest'))
    for n in 'LR':
        p.shoe(n, p.slot('Shoes'), p.slot('White'), sock=p.slot('White'))
    p.cap(.84, .36, .16)
    p.fringe(FRINGE)
    side_locks(p, 1.27)
    for s, n in ((1, 'L'), (-1, 'R')):
        w = hang('Hair' + n, 1.56, 1.4)
        root = np.array([s * .165, .055, 1.575])
        p.b.ball(root + [s * .012, 0, .004], (.036, .052, .052), p.slot('Accent'), 12, 8, only('Head'))
        for dx, dy, tip, k in ((0, 0, 1.02, 1.25), (.03, -.035, 1.1, .95), (.028, .045, 1.08, .95), (-.03, .01, 1.12, .9)):
            p.lock([root, (s * (.235 + dx * .6), .06 + dy * .6, 1.56), (s * (.265 + dx), .065 + dy, 1.38), (s * (.25 + dx), .07 + dy, 1.2), (s * (.215 + dx * .4), .075 + dy, tip)], .05 * k, .036, 11, 8, loose=w)
    return p


def bob():
    """A round bob, a big hoodie with a pocket, and shorts."""
    p = Person(BASE)
    p.head()
    limbs(p, arm_uv=p.cloth)
    p.torso([(.72, .146, .112, 0), (.735, .156, .121, 0), (.78, .162, .126, 0), (.88, .154, .119, 0), (1.0, .147, .11, 0), (1.09, .147, .104, 0), (1.15, .135, .09, .003), (1.185, .1, .072, .006), (1.21, .058, .054, .01)], p.cloth)
    p.torso([(.712, .15, .115, 0), (.742, .152, .117, 0)], p.slot('White'), 24)
    for n in 'LR':
        p.sleeve(n, p.cloth, .385, .062, .058, p.slot('White'))
        p.trouser(n, p.slot('Pants'), .55, .083, .088)
        p.shoe(n, p.slot('Shoes'), p.slot('White'), sock=p.slot('White'))
    # The hood lies in folds behind the neck; pocket and strings at the front.
    p.b.tube(spline([(.09, -.05, 1.19), (.125, .02, 1.205), (.085, .1, 1.2), (0, .125, 1.185), (-.085, .1, 1.2), (-.125, .02, 1.205), (-.09, -.05, 1.19)], 15), [(.034, .034)] * 15, p.cloth, 8, up=(0, 0, 1), weights=only('Chest'))
    p.torso([(.79, .092, .01, -.122), (.86, .082, .012, -.118), (.9, .06, .01, -.114)], p.slot('White'), 12, weights=body_weights)
    for s in (1, -1):
        p.b.tube([(s * .036, -.1, 1.165), (s * .038, -.113, 1.09), (s * .037, -.114, 1.05)], [(.005, .005)] * 3, p.slot('White'), 6, weights=only('Chest'))
    p.cap(.85, .16, .06, 1.1)
    p.fringe([(-.9, -1.05, .47, 1.05), (-.55, -.72, .53, 1.15), (-.2, -.38, .57, 1.2), (.12, -.05, .58, 1.1), (.45, .5, .54, 1.2), (.85, .98, .47, 1.05)])
    for a in (-2.75, -2.35, -1.95, -1.55, 1.55, 1.95, 2.35, 2.75, 3.14):  # the round lower edge, curling in
        p.lock([head_point(.8, a, 1.1), head_point(.5, a, 1.17), head_point(.22, a, 1.3 if abs(a) > 2 else 1.18), np.array(head_point(.42, a, 1.0)) * [1, 1, 0] + [0, 0, 1.262]], .058, .026, 9, 8, point=0)
    side_locks(p, 1.27, .182, .036)
    return p


def spiky():
    """Spiky hair, an open shirt over a white tee, and long shorts."""
    p = Person(BASE)
    p.head()
    limbs(p)
    tee(p, .82, 1.0, .1, uv=p.slot('White'), r=(.05, .054))
    # The open shirt: a shell with a gap at the front.
    prof = [(.77, .16, .124), (.782, .164, .128), (.88, .152, .116), (1.0, .148, .108), (1.09, .153, .106), (1.15, .144, .098), (1.185, .108, .08), (1.212, .068, .064)]

    def gap(z):
        g = .62 - .28 * smooth(.8, 1.15, z)
        return g, TAU - g
    p.shell(prof, gap, p.cloth, dy=.004)
    for s in (1, -1):  # collar points
        p.b.tube([(s * .03, .062, 1.222), (s * .066, .0, 1.222), (s * .06, -.062, 1.196), (s * .066, -.1, 1.15)], [(.02, .006), (.022, .006), (.024, .006), (.006, .004)], p.cloth, 8, up=(s * .6, -.4, .6), weights=only('Chest'))
    for n in 'LR':
        p.sleeve(n, p.cloth, .175, .064, .074)
        p.trouser(n, p.slot('Pants'), .43, .084, .084, None)
        p.shoe(n, p.slot('Shoes'), p.slot('White'), sock=p.slot('White'))
    p.torso([(.78, .13, .1, 0), (.84, .127, .096, 0)], p.slot('Pants'), 20)
    p.cap(.86, .5, .2)
    p.fringe([(-.95, -1.2, .52, .95), (-.6, -.85, .56, 1.1), (-.25, -.45, .55, 1.15), (.1, .2, .6, 1.05), (.45, .62, .55, 1.15), (.85, 1.1, .52, .95)], t0=.96, wide=.036)
    for a, t, out, up, k in ((0, .97, .1, .11, 1), (.7, .95, .12, .1, 1), (-.7, .95, .12, .1, 1), (1.4, .9, .13, .07, 1.05), (-1.4, .9, .13, .07, 1.05), (2.1, .9, .14, .07, 1.1), (-2.1, .9, .14, .07, 1.1),
                             (2.8, .92, .13, .08, 1.1), (-2.8, .92, .13, .08, 1.1), (1.75, .7, .12, .0, 1), (-1.75, .7, .12, .0, 1), (2.45, .68, .13, -.01, 1.1), (-2.45, .68, .13, -.01, 1.1), (3.14, .7, .13, 0, 1.1),
                             (2.1, .46, .09, -.05, .95), (-2.1, .46, .09, -.05, .95), (2.75, .4, .09, -.05, .95), (-2.75, .4, .09, -.05, .95)):
        root = head_point(t, a, .98)
        d = np.array([math.sin(a), -math.cos(a), 0])
        p.lock([root, root + d * out * .55 + [0, 0, up * .75], root + d * out + [0, 0, up]], .062 * k, .036, 7, 7)
    return p


def fluffy():
    """Soft, tousled hair, a striped long-sleeve top, rolled trousers and boat shoes."""
    p = Person(BASE)
    p.head()
    limbs(p, arm_uv=p.slot('Skin'))
    tee(p, .8, 1.03, .3, collar=p.slot('White'), r=(.056, .056))
    for n in 'LR':
        p.trouser(n, p.slot('Pants'), .22, .082, .062, p.slot('White'))
        p.shoe(n, p.slot('Shoes'), p.slot('White'))
    p.torso([(.76, .127, .097, 0), (.83, .125, .094, 0)], p.slot('Pants'), 20)
    p.cap(.86, .42, .14, 1.1)
    p.fringe([(-.95, -.7, .5, 1.1), (-.62, -.4, .54, 1.25), (-.28, -.08, .55, 1.3), (.08, .32, .57, 1.3), (.45, .72, .54, 1.25), (.85, 1.1, .49, 1.1)], t0=.95, wide=.038, thick=.02, grow=1.13)
    for a, t, low, k in ((1.35, .85, .38, 1), (-1.35, .85, .38, 1), (1.8, .82, .3, 1.1), (-1.8, .82, .3, 1.1), (2.3, .8, .16, 1.1), (-2.3, .8, .16, 1.1), (2.8, .8, .1, 1.1), (-2.8, .8, .1, 1.1),
                         (1.0, .97, .7, 1.1), (-1.0, .97, .7, 1.1), (2.0, .97, .62, 1.2), (-2.0, .97, .62, 1.2), (3.14, .97, .55, 1.25)):
        tw = .22 if a > 0 else -.22
        p.lock([head_point(t, a, 1.06), head_point((t * 2 + low) / 3, a + tw * .4, 1.2), head_point((t + low * 2) / 3, a + tw, 1.19), head_point(low, a + tw * .3, 1.2)], .06 * k, .033, 8, 7)
    return p


def grandpa():
    """A kind grandpa: swept-back hair, bushy brows and beard, a waistcoat and rolled sleeves."""
    p = Person([('Skin', '#F1C7A3'), ('Shirt', '#FFF6E3'), ('Pants', '#8A6B52'), ('Hair', '#E4E2E8'), ('Face', '#4A2C36'), ('White', '#FFFDF6'), ('Shoes', '#7A4A38'), ('Vest', '#3E8E8A')])
    p.head()
    limbs(p)
    p.torso([(.8, .14, .118, -.004), (.812, .146, .124, -.004), (.9, .146, .126, -.006), (1.0, .14, .112, -.003), (1.09, .138, .096, 0), (1.145, .132, .086, .002), (1.18, .1, .068, .005), (1.21, .057, .052, .01)], p.cloth)
    prof = [(.79, .157, .14), (.802, .162, .144), (.9, .161, .144), (1.0, .156, .129), (1.09, .152, .111), (1.145, .128, .1), (1.185, .098, .082), (1.2, .08, .07)]

    def gap(z):
        g = .05 + .5 * smooth(.95, 1.19, z)
        return g, TAU - g
    p.shell(prof, gap, p.slot('Vest'), dy=-.003)
    for z in (.84, .9, .96):
        p.b.ball((0.018, -.15 + (.01 if z > .93 else 0), z), .009, p.slot('White'), 8, 6, body_weights)
    for s in (1, -1):
        p.b.tube([(0, -.092, 1.17), (s * .025, -.101, 1.182), (s * .045, -.094, 1.176)], [(.006, .006), (.012, .015), (.008, .017)], p.slot('Shoes'), 8, up=(0, 0, 1), weights=only('Chest'))
    for n in 'LR':
        p.sleeve(n, p.cloth, .25, .058, .058)
        p.trouser(n, p.slot('Pants'), .1, .086, .06)
        p.shoe(n, p.slot('Shoes'), p.slot('Face'))
    p.torso([(.76, .136, .112, -.003), (.82, .138, .115, -.003)], p.slot('Pants'), 20)
    p.cap(.87, .5, .2, 1.07)
    for a in (-.75, -.45, -.15, .15, .45, .75):  # swept back from the forehead
        p.lock([head_point(.84, a, 1.04), head_point(.95, a * 1.25, 1.17), head_point(.95, math.copysign(2.0 + abs(a) * .3, a), 1.13), head_point(.75, math.copysign(2.6, a) - a * .4, 1.1)], .052, .026, 9, 7)
    for a, t, low in ((1.5, .72, .4), (-1.5, .72, .4), (2.0, .75, .26), (-2.0, .75, .26), (2.6, .75, .16), (-2.6, .75, .16), (3.14, .75, .14)):
        p.lock([head_point(t, a, 1.05), head_point((t + low) / 2, a, 1.15), head_point(low, a * .97, 1.12)], .056, .026, 7, 7)
    # Beard and moustache
    for a, t0, low, k in ((-1.15, .42, .06, 1), (-.8, .3, -.06, 1.1), (-.42, .17, -.14, 1.15), (0, .15, -.18, 1.2), (.42, .17, -.14, 1.15), (.8, .3, -.06, 1.1), (1.15, .42, .06, 1)):
        q = head_point(max(.06, (t0 + max(low, 0)) / 2), a, 1.1)
        tip = head_point(.1, a, 1.02)
        p.lock([head_point(t0, a, 1.0), q, np.array([tip[0] * .85, tip[1] * 1.02, CHIN + (CROWN - CHIN) * low])], .05 * k, .026, 8, 7, blend=.7)
    for s in (1, -1):
        p.lock([(s * .004, -.166, 1.352), (s * .04, -.168, 1.348), (s * .083, -.146, 1.325)], .017, .013, 7, 7, blend=.2)
    return p


STAFF = [('Skin', '#F1C7A3'), ('Shirt', '#FFF6E3'), ('Pants', '#3F5E8C'), ('Hair', '#7A4A38'), ('Face', '#4A2C36'), ('White', '#FFFDF6'), ('Vest', '#2BB3A8'), ('Hat', '#2BB3A8')]


def apron(p, low=.56):
    """A bib apron with a pocket and a little wave badge."""
    prof = [(low, .184, .166), (low + .012, .186, .168), (.72, .17, .15), (.8, .16, .134), (.86, .152, .122), (.93, .146, .113), (1.0, .146, .112), (1.1, .152, .108)]

    def gap(z):
        half = 1.35 if z < .93 else 1.35 - .72 * smooth(.92, 1.0, z)
        return -half, half
    p.shell(prof, gap, p.slot('Vest'), .955, 16, weights=apron_weights)
    p.torso([(.9, .15, .118, 0), (.935, .148, .115, 0)], p.slot('Vest'), 24)
    p.torso([(.76, .072, .009, -.146), (.845, .075, .012, -.129), (.853, .075, .009, -.127)], p.slot('White'), 12, weights=apron_weights)
    for s in (1, -1):
        p.b.tube(spline([(s * .078, -.092, 1.09), (s * .074, -.074, 1.165), (s * .07, .01, 1.2), (s * .05, .075, 1.16)], 8), [(.013, .006)] * 8, p.slot('Vest'), 6, up=(0, 0, 1), weights=body_weights)
        p.b.tube([(0, .112, .92), (s * .04, .125, .935), (s * .075, .12, .915)], [(.007, .007), (.014, .02), (.008, .018)], p.slot('Vest'), 8, up=(0, 0, 1), weights=body_weights)
    p.b.ball((.045, -.115, 1.045), (.017, .006, .017), p.slot('White'), 10, 6, only('Chest'))


def worker_female():
    """The cashier: a high ponytail, sun visor, rolled sleeves and a long apron."""
    p = Person(STAFF)
    p.head()
    limbs(p)
    tee(p, .8, 1.0, .19, collar=p.slot('White'), r=(.056, .058))
    apron(p, .54)
    for n in 'LR':
        p.trouser(n, p.slot('Pants'), .2, .078, .056)
        p.shoe(n, p.slot('White'), p.slot('Vest'))
    p.torso([(.76, .125, .095, 0), (.83, .125, .094, 0)], p.slot('Pants'), 20)
    p.cap(.84, .4, .2, 1.075)
    p.fringe([(-.9, -1.1, .49, 1), (-.58, -.82, .54, 1.15), (-.25, -.5, .58, 1.15), (.12, .3, .58, 1.15), (.5, .72, .54, 1.15), (.88, 1.05, .49, 1)])
    side_locks(p, 1.26)
    # Visor: a band round the head and a curved peak.
    band = [[head_point(t, TAU * j / 28 - math.pi, g) for j in range(28)] for t, g in ((.735, 1.13), (.74, 1.235), (.82, 1.235), (.825, 1.13))]
    p.b.grid(band, p.slot('Hat'), weights=only('Head'))
    peak(p, .775, 1.235)
    root = np.array([0, .175, 1.6])
    p.b.ball(root, (.036, .032, .036), p.slot('Hat'), 10, 6, only('Head'))
    w = hang('HairB', 1.56, 1.36)
    for dx, dy, tip, k in ((0, 0, 1.0, 1.35), (.045, -.01, 1.08, 1), (-.045, -.01, 1.1, 1), (0, .04, 1.09, 1.05)):
        p.lock([root, (dx * .6, .255 + dy, 1.61), (dx, .285 + dy, 1.42), (dx * 1.1, .255 + dy, 1.22), (dx * .5, .235 + dy, tip)], .052 * k, .04, 11, 8, loose=w)
    return p


def peak(p, t, grow, reach=.1, drop=.028):
    rows = []
    for lift, order in ((.007, range(5)), (-.007, range(4, -1, -1))):
        for i in order:
            u, row = i / 4, []
            for j in range(13):
                a = -1.0 + 2.0 * j / 12
                b0 = head_point(t, a, grow - .03)
                out = np.array([math.sin(a) * .35, -1, 0]) * reach * u * math.cos(a * 1.25) ** .6
                row.append(b0 + out + [0, 0, lift - drop * u * u - .02 * u * (a ** 2)])
            rows.append(row)
    p.b.grid(rows + [rows[0]], p.slot('Hat'), closed=False, weights=only('Head'))


def worker_male():
    """The stock clerk: a cap over short hair, tee and a short apron."""
    p = Person(STAFF)
    p.head()
    limbs(p)
    tee(p, .8, 1.03, .155, collar=p.slot('White'), r=(.06, .07))
    apron(p, .64)
    for n in 'LR':
        p.trouser(n, p.slot('Pants'), .11, .084, .064, None)
        p.shoe(n, p.slot('White'), p.slot('Vest'))
    p.torso([(.76, .128, .097, 0), (.83, .127, .095, 0)], p.slot('Pants'), 20)
    p.cap(.82, .46, .2, 1.06)
    p.fringe([(-1.0, -1.15, .5, .95), (-.68, -.95, .55, 1.05), (-.36, -.6, .59, 1.1), (-.02, -.2, .62, 1.05), (.32, .45, .59, 1.1), (.72, .9, .54, 1.05)], t0=.72, thick=.014, grow=1.09)
    for a, low in ((1.45, .36), (-1.45, .36), (1.9, .24), (-1.9, .24), (2.35, .12), (-2.35, .12), (2.8, .08), (-2.8, .08)):
        p.lock([head_point(.64, a, 1.05), head_point(.45, a, 1.15), head_point(low, a * 1.03, 1.17 if abs(a) < 2 else 1.3)], .055, .026, 7, 7)
    rings = [[head_point(t, TAU * j / 28 - math.pi, g, l) for j in range(28)] for t, g, l in ((.665, 1.1, 0), (.67, 1.19, 0), (.76, 1.21, 0), (.85, 1.21, .004), (.92, 1.2, .008), (.965, 1.19, .01), (.99, 1.185, .01))]
    p.b.grid(rings, p.slot('Hat'), cap1=True, weights=only('Head'))
    p.b.ball((0, .0, 1.712), (.016, .016, .01), p.slot('White'), 8, 6, only('Head'))
    peak(p, .69, 1.19)
    p.b.ball((0, -.198, 1.612), (.028, .009, .026), p.slot('White'), 10, 6, only('Head'))
    return p


PEOPLE = {'sundress': sundress, 'twintails': twintails, 'bob': bob, 'spiky': spiky, 'fluffy': fluffy, 'grandpa': grandpa, 'worker-female': worker_female, 'worker-male': worker_male}


# ---- Clips. Turns are about the shop's axes: x tips forward (-) or back (+), y leans, z twists ----
FPS = 30


def rot(x=0, y=0, z=0):
    return Matrix.Rotation(z, 3, 'Z') @ Matrix.Rotation(y, 3, 'Y') @ Matrix.Rotation(x, 3, 'X')


def arm_pose(pose, n, swing=0, out=.13, elbow=.18, twist=0, hand=0, lift=0):
    """swing: forward (-) or back (+); out: angle away from the body; elbow: bend."""
    s = 1 if n == 'L' else -1
    pose['UpperArm.' + n] = rot(x=swing) @ rot(z=twist * s) @ rot(y=s * (ARM - out))
    # The elbow bends about the axis across the arm's own rest direction.
    pose['LowerArm.' + n] = rot(x=-elbow)
    pose['Hand.' + n] = rot(x=hand, y=lift * s)


def leg_pose(pose, n, fy, fz, pitch, hip_z, tilt=0):
    """Two-bone leg: put the ankle at fy (forward is -) and height fz."""
    a, b = HIP - KNEE, KNEE - ANKLE
    dy, dz = fy, fz - hip_z
    d = min(math.hypot(dy, dz), a + b - .0015)
    aim = math.atan2(dy, -dz)
    k = math.pi - math.acos(max(-1, min(1, (a * a + b * b - d * d) / (2 * a * b))))
    h = math.acos(max(-1, min(1, (a * a + d * d - b * b) / (2 * a * d))))
    th = aim - h
    pose['UpperLeg.' + n] = rot(x=th - tilt)
    pose['LowerLeg.' + n] = rot(x=k)
    pose['Foot.' + n] = rot(x=pitch - th - k)


WALK_S, CYCLE = 1.2, 1.55 * 1.2 / 1.8  # seconds per loop and metres it covers at the game's walking pace
STANCE = .56
KID_SCALE = .6  # same as render/people.js


def walk_foot(ph):
    ph %= 1
    half = CYCLE * STANCE / 2
    if ph < STANCE:
        u = ph / STANCE
        y = -half + 2 * half * u
        heel = smooth(.62, 1, u)
        return y, ANKLE + .055 * heel + .012 * smooth(.12, 0, u) if u < .12 else ANKLE + .055 * heel, .62 * heel - .28 * (1 - smooth(0, .14, u))
    u = (ph - STANCE) / (1 - STANCE)
    e = u * u * (3 - 2 * u)
    return half - 2 * half * e, ANKLE + .055 * (1 - u) + .085 * math.sin(u * math.pi) + .012 * u, .62 * (1 - smooth(0, .55, u)) - .28 * smooth(.5, 1, u)


def kid_foot(ph):
    """Travel a whole adult step at child scale. Roll from heel to toe to keep the sole planted."""
    u = (ph % 1) * 2
    if u <= 1:
        progress = u
        pitch = -.30 * (1 - smooth(0, .16, u)) + .68 * smooth(.58, 1, u)
        lift = 0
    else:
        progress = 1 - smooth(1, 2, u)
        pitch = .68 * (1 - smooth(1.12, 1.68, u)) - .30 * smooth(1.65, 2, u)
        lift = .105 * math.sin(math.pi * u) ** 2
    # The points at the ends of the sole in shoe(), relative to the ankle.
    pivot = .063 if pitch < 0 else -.156
    co, si = math.cos(pitch), math.sin(pitch)
    y = (progress - .5) * CYCLE / (2 * KID_SCALE) + .03
    return y + pivot * (1 - co) - ANKLE * si, ANKLE * co - pivot * si + lift, pitch


def walk(t, carry=False, kid=False):
    ph = t / WALK_S
    c = TAU * ph
    pose = {}
    bob_z = .016 * math.cos(2 * c - 1.9) - .028
    if kid:
        # Bend the knees as the feet reach apart. The child uses the same tempo as the adult.
        bob_z = -.064 - .043 * math.cos(2 * c)
    sway, twist = .035 * math.sin(c), .09 * math.cos(c)
    pose['Hips'] = rot(z=twist, y=sway * .5)
    for n, o in (('L', 0), ('R', .5)):
        y, z, pt = kid_foot(ph + o) if kid else walk_foot(ph + o)
        leg_pose(pose, n, y, z, pt, HIP + bob_z)
    pose['Spine'] = rot(x=-.03, z=-twist * .8, y=-sway * .4)
    pose['Chest'] = rot(z=-twist * (.3 if carry else .8), x=.05 if carry else 0)
    pose['Head'] = rot(z=twist * .6, x=.02 * math.sin(2 * c), y=-sway * .4)
    swing = .5 * math.cos(c)
    if carry:
        hold(pose, .02 * math.sin(2 * c))
    else:
        arm_pose(pose, 'L', swing * .95, .16, .38 - .28 * math.cos(c))
        arm_pose(pose, 'R', -swing * .95, .16, .38 + .28 * math.cos(c))
    lag = .11 * math.sin(2 * c - 1.2)
    pose['HairB'] = rot(x=.12 + lag, y=.08 * math.sin(c - .8))
    pose['HairL'] = rot(x=.1 + lag, y=-.12 - .1 * math.sin(2 * c - .6))
    pose['HairR'] = rot(x=.1 + lag, y=.12 + .1 * math.sin(2 * c - .6))
    return pose, (0, 0, bob_z)


def hold(pose, lift=0):
    """Both hands under a box in front of the chest."""
    for n in 'LR':
        arm_pose(pose, n, -.42 + lift, .2, 1.22, hand=-.1)


def stand(t, T, carry=False):
    c = TAU * t / T
    pose, dz = {}, -.006 + .004 * math.sin(c)
    for n in 'LR':
        leg_pose(pose, n, 0, ANKLE, 0, HIP + dz)
    br = math.sin(c)
    pose['Spine'] = rot(x=.012 * br)
    pose['Chest'] = rot(x=-.018 * br, z=.02 * math.sin(c + 1))
    pose['Head'] = rot(x=.02 * math.sin(c + .6), y=.05 * math.sin(c + .4), z=.05 * math.sin(c))
    if carry:
        hold(pose, .012 * br)
    else:
        arm_pose(pose, 'L', .03 * br - .04, .15 + .015 * br, .24)
        arm_pose(pose, 'R', -.03 * br - .04, .15 + .015 * br, .24)
    pose['HairB'] = rot(x=.03 * math.sin(c - .8), y=.03 * math.sin(c))
    pose['HairL'] = rot(y=-.04 - .03 * math.sin(c - .5))
    pose['HairR'] = rot(y=.04 + .03 * math.sin(c - .5))
    return pose, (0, 0, dz)


def serve(t):
    """Pass things over the scanner: right hand sweeps across, left hand steadies."""
    T = 1.6
    pose, hip = stand(t, T)
    c = TAU * t / T
    u = .5 - .5 * math.cos(c)
    pose['Spine'] = rot(x=-.08, z=.16 * math.cos(c))
    pose['Head'] = rot(x=-.12, z=-.12 * math.cos(c))
    arm_pose(pose, 'R', -.85 - .12 * u, .22 + .1 * math.cos(c), .85 - .25 * u, twist=.35 * math.cos(c), hand=.1)
    arm_pose(pose, 'L', -.62 + .08 * u, .2, 1.05 + .1 * u, twist=.15)
    return pose, hip


def wave(t):
    T = 1.2
    pose, hip = stand(t, T)
    c = TAU * t / T
    arm_pose(pose, 'L', .02, .2, .3)
    # Right arm up beside the head, forearm swinging from the elbow.
    pose['UpperArm.R'] = rot(x=-.25) @ rot(y=-(ARM - 2.05))
    pose['LowerArm.R'] = rot(y=.62 + .34 * math.sin(2 * c))
    pose['Hand.R'] = rot(y=.18 * math.sin(2 * c - .7))
    pose['Chest'] = rot(y=.05)
    pose['Head'] = rot(y=-.1 + .03 * math.sin(c), x=.03)
    pose['HairL'] = rot(y=-.05 + .08 * math.sin(2 * c - 1))
    pose['HairR'] = rot(y=.05 + .08 * math.sin(2 * c - 1))
    return pose, hip


CLIPS = {'Idle': (3.2, lambda t: stand(t, 3.2)), 'Walk': (WALK_S, walk), 'Walk_Carry': (WALK_S, lambda t: walk(t, True)), 'Carry': (3.2, lambda t: stand(t, 3.2, True)), 'Serve': (1.6, serve), 'Wave': (1.2, wave)}
STEP = {'Idle': 8, 'Carry': 8, 'Walk': 2, 'Walk_Carry': 2, 'Walk_Kid': 2, 'Serve': 4, 'Wave': 2}


# ---- Blender: mesh, rig, clips, GLB ----
def base_texture(palette, path):
    """A plain version of the painted texture, so the file looks right on its own too."""
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (A.W, A.H), palette[0][1])
    d, col = ImageDraw.Draw(im), dict(palette)
    for i, (_, hexa) in enumerate(palette):
        d.rectangle([A.SLOTS[0] + i * A.SLOTS[2], 0, A.SLOTS[0] + (i + 1) * A.SLOTS[2] - 1, A.SLOTS[3]], fill=hexa)
    for r, name in ((A.HAIR, 'Hair'), (A.CLOTH, 'Shirt')):
        d.rectangle([r[0], r[1], r[0] + r[2], r[1] + r[3]], fill=col[name])
    for x in (70, 162):
        d.ellipse([x - 24, 118, x + 24, 184], fill=col['Face'])
        d.ellipse([x - 14, 126, x + 2, 146], fill='#FFFFFF')
    d.arc([100, 196, 132, 216], 20, 160, fill=col['Face'], width=4)
    im.save(path, optimize=True)


HEAD_SCALE = 1.12  # a little larger than life, so faces read from the manager's view


def grow_heads(b):
    o = np.array([0, 0, HEAD_Z])
    for i, w in enumerate(b.w):
        k = sum(w.get(n, 0) for n in ('Head', 'HairB', 'HairL', 'HairR'))
        if k > 0:
            v = np.array(b.v[i])
            b.v[i] = tuple(o + (v - o) * (1 + (HEAD_SCALE - 1) * k))


def build(name, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    person = PEOPLE[name]()
    b = person.b
    grow_heads(b)
    b.outward()
    me = bpy.data.meshes.new(name)
    me.from_pydata(b.v, [], b.f)
    layer = me.uv_layers.new(name='UVMap')
    k = 0
    for uvs in b.uv:
        for uv in uvs:
            layer.data[k].uv = uv
            k += 1
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    normals = [tuple(v.normal) for v in me.vertices]
    for i, n in b.n.items():
        normals[i] = n
    me.normals_split_custom_set_from_vertices(normals)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)

    tex = os.path.join(tempfile.mkdtemp(), 'person.png')
    base_texture(person.palette, tex)
    mat = bpy.data.materials.new('person')
    mat.use_nodes = True
    img = mat.node_tree.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(tex)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Metallic'].default_value = 0
    bsdf.inputs['Roughness'].default_value = 1
    mat.node_tree.links.new(img.outputs['Color'], bsdf.inputs['Base Color'])
    mat.use_backface_culling = True  # hidden insides cost time
    me.materials.append(mat)

    arm = bpy.data.armatures.new('Rig')
    rig = bpy.data.objects.new('Rig', arm)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for bn, parent, h, t in BONES:
        e = arm.edit_bones.new(bn)
        e.head, e.tail = h, t
        if parent:
            e.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    groups = {bn: ob.vertex_groups.new(name=bn) for bn, *_ in BONES}
    for i, w in enumerate(b.w):
        total = sum(w.values()) or 1
        for bn, x in w.items():
            if x > .004:
                groups[bn].add([i], x / total, 'REPLACE')
    ob.parent = rig
    ob.modifiers.new('Rig', 'ARMATURE').object = rig

    rest = {bn: rig.data.bones[bn].matrix_local.to_3x3() for bn, *_ in BONES}
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    rig.animation_data_create()
    clips = CLIPS.copy()
    if not name.startswith('worker-'):
        clips['Walk_Kid'] = (WALK_S, lambda t: walk(t, kid=True))
    for clip, (T, f) in clips.items():
        act = bpy.data.actions.new(clip)
        rig.animation_data.action = act
        frames, last = round(T * FPS), {}
        for fr in list(range(0, frames, STEP[clip])) + [frames]:
            pose, hip = f((fr % frames) / FPS)
            for pb in rig.pose.bones:
                D = pose.get(pb.name, Matrix.Identity(3))
                q = (rest[pb.name].inverted() @ D @ rest[pb.name]).to_quaternion()
                if pb.name in last and last[pb.name].dot(q) < 0:
                    q.negate()
                last[pb.name] = q
                pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=fr)
            pb = rig.pose.bones['Hips']
            pb.location = rest['Hips'].inverted() @ Vector(hip)
            pb.keyframe_insert('location', frame=fr)
        tr = rig.animation_data.nla_tracks.new()
        tr.name = clip
        tr.strips.new(clip, 0, act)
        rig.animation_data.action = None
    path = os.path.join(out, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_animations=True, export_animation_mode='NLA_TRACKS',
                              export_frame_step=2, export_force_sampling=True, export_optimize_animation_size=True, export_skins=True, export_normals=True,
                              export_tangents=False, export_morph=False, export_all_influences=False)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    zs = [v[2] for v in b.v]
    print(f'{name}: {tris} triangles, {min(zs):.3f} to {max(zs):.3f} m, {os.path.getsize(path) // 1024} KB, slots {[n for n, _ in person.palette]}')


if __name__ == '__main__':
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:] or PEOPLE:
        build(name, out)
