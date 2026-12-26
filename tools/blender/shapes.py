"""Small shape kit shared by the model scripts. Blender axes: x right, y back, z up (a model faces -y)."""
import math
import numpy as np

TAU = math.pi * 2


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a))) if a != b else float(x >= a)
    return t * t * (3 - 2 * t)


def table(points, x):
    """Smooth curve through (x, value) points."""
    xs = [p[0] for p in points]
    if x <= xs[0]:
        return points[0][1]
    if x >= xs[-1]:
        return points[-1][1]
    i = max(k for k in range(len(xs)) if xs[k] <= x)
    p = lambda k: points[max(0, min(len(points) - 1, k))]
    (x0, y0), (x1, y1) = p(i), p(i + 1)
    h, t = x1 - x0, (x - x0) / (x1 - x0)
    slope = lambda a, b: (b[1] - a[1]) / (b[0] - a[0]) if b[0] != a[0] else 0
    # Monotone tangents, so a curve never overshoots its points.
    def tangent(k):
        if k <= 0 or k >= len(points) - 1:
            return slope(p(k - 1), p(k + 1)) if 0 < k < len(points) - 1 else slope(p(k), p(k + 1)) if k <= 0 else slope(p(k - 1), p(k))
        a, b = slope(p(k - 1), p(k)), slope(p(k), p(k + 1))
        return 0 if a * b <= 0 else 2 * a * b / (a + b)
    m0, m1 = tangent(i), tangent(i + 1)
    return (2 * t**3 - 3 * t**2 + 1) * y0 + (t**3 - 2 * t**2 + t) * h * m0 + (-2 * t**3 + 3 * t**2) * y1 + (t**3 - t**2) * h * m1


def spline(points, n):
    """n points along a smooth curve through the given 3D points."""
    P = [np.array(p, float) for p in points]
    if len(P) == 2:
        return [P[0] + (P[1] - P[0]) * k / (n - 1) for k in range(n)]
    out = []
    for k in range(n):
        s = k / (n - 1) * (len(P) - 1)
        i = min(int(s), len(P) - 2)
        t = s - i
        p0 = P[i - 1] if i else 2 * P[0] - P[1]
        p3 = P[i + 2] if i + 2 < len(P) else 2 * P[-1] - P[-2]
        p1, p2 = P[i], P[i + 1]
        out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t**3))
    return out


class Builder:
    """Collects vertices, faces, per-corner UVs, bone weights and (optional) chosen normals."""

    def __init__(self):
        self.v, self.f, self.uv, self.w, self.n = [], [], [], [], {}

    def vert(self, p, weights=None, normal=None):
        self.v.append(tuple(float(c) for c in p))
        self.w.append(weights or {})
        if normal is not None:
            self.n[len(self.v) - 1] = normal
        return len(self.v) - 1

    def face(self, idx, uvs):
        self.f.append(tuple(idx))
        self.uv.append([tuple(u) for u in uvs])

    def grid(self, rings, uv, closed=True, cap0=False, cap1=False, weights=None, normal=None, flip=False):
        """Skin a list of rings (each a list of points). uv(point, i, j) -> (u, v)."""
        ids = [[self.vert(p, weights(p) if weights else None, normal(p) if normal else None) for p in r] for r in rings]
        n = len(rings[0])
        flat = getattr(uv, 'per_face', False)  # one colour per face, so painted stripes stay crisp
        put = lambda a, pts: self.face(a[::-1] if flip else a, pts[::-1] if flip else pts)
        for i in range(len(rings) - 1):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                corners = [(i, j, j), (i, k, j + 1), (i + 1, k, j + 1), (i + 1, j, j)]
                put([ids[a][b] for a, b, _ in corners], [uv(rings[i][j], i, j)] * 4 if flat else [uv(rings[a][b], a, c) for a, b, c in corners])
        for on, i, back in ((cap0, 0, True), (cap1, len(rings) - 1, False)):
            if not on:
                continue
            c = np.mean([np.array(p) for p in rings[i]], axis=0)
            ci = self.vert(c, weights(c) if weights else None, normal(c) if normal else None)
            for j in range(n):
                k = (j + 1) % n
                tri = [(ids[i][j], rings[i][j], j), (ids[i][k], rings[i][k], j + 1), (ci, c, j)]
                if back:
                    tri = tri[::-1]
                put([t[0] for t in tri], [uv(t[1], i, t[2]) for t in tri])
        return ids

    def tube(self, path, radii, uv, seg=10, up=(0, 1, 0), power=2.0, cap0=True, cap1=True, weights=None, normal=None):
        """A tube along `path`. radii: one (side, up) pair per path point."""
        path = [np.array(p, float) for p in path]
        rings, u0 = [], np.array(up, float)
        for i, p in enumerate(path):
            t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
            t = t / (np.linalg.norm(t) or 1)
            s = np.cross(t, u0)
            s = s / (np.linalg.norm(s) or 1)
            q = np.cross(s, t)
            r = radii[i]
            ring = []
            for j in range(seg):
                a = TAU * j / seg
                c, d = math.cos(a), math.sin(a)
                e = 2 / power
                ring.append(p + s * r[0] * math.copysign(abs(c) ** e, c) + q * r[1] * math.copysign(abs(d) ** e, d))
            rings.append(ring)
        return self.grid(rings, uv, cap0=cap0, cap1=cap1, weights=weights, normal=normal, flip=True)

    def outward(self, closed=False):
        """Turn every separate part so its faces look outwards. The game then skips the hidden
        insides (back faces), which costs a slow device as much as the outside does.
        closed: leave open parts, such as labels and cups, the way they were drawn."""
        root = list(range(len(self.v)))

        def find(i):
            while root[i] != i:
                root[i] = root[root[i]]
                i = root[i]
            return i
        for f in self.f:
            for i in f[1:]:
                root[find(i)] = find(f[0])
        parts = {}
        for k, f in enumerate(self.f):
            parts.setdefault(find(f[0]), []).append(k)
        v = np.array(self.v)
        for faces in parts.values():
            if closed:
                edges = {}
                for k in faces:
                    for a, b in zip(self.f[k], self.f[k][1:] + self.f[k][:1]):
                        edges[min(a, b), max(a, b)] = edges.get((min(a, b), max(a, b)), 0) + 1
                if min(edges.values()) < 2:
                    continue
            mid = np.mean([v[i] for k in faces for i in self.f[k]], axis=0)
            size = 0.0
            for k in faces:
                q = v[list(self.f[k])] - mid
                size += sum(np.dot(q[0], np.cross(q[i], q[i + 1])) for i in range(1, len(q) - 1))
            if size < 0:
                for k in faces:
                    self.f[k], self.uv[k] = self.f[k][::-1], self.uv[k][::-1]

    def ball(self, c, r, uv, seg=12, rows=8, weights=None, normal=None):
        c, r = np.array(c, float), np.array(r if hasattr(r, '__len__') else (r, r, r), float)
        rings = []
        for i in range(1, rows):
            a = math.pi * i / rows
            rings.append([c + r * np.array([math.sin(a) * math.cos(TAU * j / seg), math.sin(a) * math.sin(TAU * j / seg), -math.cos(a)]) for j in range(seg)])
        # Close the poles with a centre point pushed out to the pole.
        before = len(self.v)
        self.grid(rings, uv, cap0=True, cap1=True, weights=weights, normal=normal)
        self.v[len(self.v) - 2] = tuple(c - r * np.array([0, 0, 1]))
        self.v[len(self.v) - 1] = tuple(c + r * np.array([0, 0, 1]))
        return before
