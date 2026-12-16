"""Closed sweeps, masonry courses and carved profiles for the light channel.

All design coordinates below are metres and +Y up, looking at the facade
from +Z. Blender coordinates are applied only at the mesh boundary. Both
lods use the same profiles; fewer contour samples and less edge work are
chosen explicitly, not by decimating an already tessellated mesh.
"""
from math import cos, sin, tau, pi, sqrt, ceil, radians


def add(a, b):
    return tuple(p + q for p, q in zip(a, b))


def sub(a, b):
    return tuple(p - q for p, q in zip(a, b))


def scale(p, t):
    return tuple(x * t for x in p)


def length(p):
    return sqrt(sum(x * x for x in p))


def unit(p):
    return scale(p, 1 / max(1e-8, length(p)))


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return (y * w - z * v, z * u - x * w, x * v - y * u)


def bezier(points, steps):
    # Cubic Hermite interpolation through measured nodes; may include radius.
    out = []
    for i, (a, b) in enumerate(zip(points, points[1:])):
        m = scale(sub(b, points[max(i - 1, 0)]), .5)
        n = scale(sub(points[min(i + 2, len(points) - 1)], a), .5)
        for j in range(steps):
            t = j / steps
            out.append(tuple(p * (1 - 3*t*t + 2*t**3) + q * (3*t*t - 2*t**3)
                             + e * t * (1-t)**2 + h * (t**3 - t*t)
                             for p, q, e, h in zip(a, b, m, n)))
    return out + [points[-1]]


def polar(cx, cy, angle, radius, z):
    alpha = radians(angle)
    return (cx + cos(alpha) * radius, cy + sin(alpha) * radius, z)


class Body:
    """One material, several watertight volumes, one draw primitive."""

    def __init__(self, name, material, low=False):
        self.name = 'annex_' + name
        self.material = material
        self.low = low
        self.xyz, self.values, self.faces = [], [], []
        self.pieces = 0

    def vertex(self, xyz, value=1.):
        self.xyz.append(tuple(xyz))
        self.values.append(max(.07, min(1., value)))
        return len(self.xyz) - 1

    def loft(self, rings):
        n = len(rings[0])
        assert len(rings) > 1 and n >= 3 and all(len(r) == n for r in rings)
        self.faces.append(tuple(reversed(rings[0])))
        for a, b in zip(rings, rings[1:]):
            for j in range(n):
                k = (j + 1) % n
                self.faces.append((a[j], a[k], b[k], b[j]))
        self.faces.append(tuple(rings[-1]))
        self.pieces += 1

    def plaque(self, path, back, front, value=.88, lip=.012, skew=(0., 0.)):
        """Extrude a deliberately drawn convex polygon. Both faces turn in."""
        assert front > back
        cx, cy = (sum(p[i] for p in path) / len(path) for i in (0, 1))
        fac = min(front - back, lip * 3) / 3
        radius = min(length((x-cx, y-cy)) for x, y in path)
        f = max(.73, 1 - fac / max(.015, radius))
        levels = [(back, 1., .75), (front, 1., .94)]
        if not self.low and fac > .0001:
            levels = [(back, f, .78), (back+fac, 1., .85),
                      (front-fac, 1., 1), (front, f, .91)]
        rings = []
        for z, taper, tone in levels:
            row = []
            for x, y in path:
                k = (z-back)/(front-back) - .5
                p = (cx + (x-cx) * taper + skew[0]*k,
                     cy + (y-cy) * taper + skew[1]*k, z)
                row.append(self.vertex(p, value*tone*(1 + .058*(y-cy)/max(.01, radius))))
            rings.append(row)
        self.loft(rings)

    def slab(self, x0, x1, y0, y1, back, front, value=.91, cut=.025, lean=0., bevel=.011):
        w = min(cut, (x1-x0)*.21, (y1-y0)*.26)
        assert w > 0
        points = [(x0+w, y0), (x1-w*.73, y0), (x1, y0+w),
                  (x1+lean, y1-w*.67), (x1+lean-w, y1), (x0+lean+w*.56, y1),
                  (x0+lean, y1-w), (x0, y0+.72*w)]
        if self.low and w < .018:
            points = [(x0, y0), (x1, y0), (x1+lean, y1), (x0+lean, y1)]
        self.plaque(points, back, front, value, bevel)

    def course(self, center, angles, radii, depth, value=.91, edge=.013, steps=None):
        # Each curved block is a solid, including its ends and radial reveals.
        cx, cy = center
        start, end = angles
        inner, outer = radii
        near, far = depth
        assert outer > inner > 0 and far > near and end > start
        e = min(edge, (outer-inner)*.32, (far-near)*.32)
        if self.low or not e:
            section = [(inner, near, .69), (outer, near, .84),
                       (outer, far, 1.), (inner, far, .85)]
        else:
            section = [(inner+e, near, .7), (outer-e, near, .83),
                       (outer, near+e, .94), (outer, far-e, 1.),
                       (outer-e, far, 1.), (inner+e, far, .92),
                       (inner, far-e, .74), (inner, near+e, .61)]
        n = steps if steps else max(1, ceil(radians(end-start)*outer/(.21 if self.low else .089)))
        rows = []
        for i in range(n+1):
            alpha = start+(end-start)*i/n
            k = .968+.032*cos(radians(alpha-59))
            rows.append([self.vertex(polar(cx, cy, alpha, r, z), value*t*k)
                         for r,z,t in section])
        self.loft(rows)

    def shoot(self, path, value=.92, sides=None, steps=None, flatten=1.):
        """Transport a rounded profile along a path with per-knot diameter."""
        path = bezier(path, steps or (1 if self.low else 3))
        n = sides or (4 if self.low else 7)
        rows, axis = [], (0., 0., 1.)
        for i, knot in enumerate(path):
            t = unit(sub(path[min(i+1,len(path)-1)][:3], path[max(0,i-1)][:3]))
            plane = cross(t, axis)
            if length(plane) < .08:
                plane = cross(t, (1.,0.,0.))
            plane = unit(plane)
            axis = unit(cross(plane, t))
            radius = max(.001, knot[3])
            row = []
            for j in range(n):
                a = tau*j/n
                dp = add(scale(plane, cos(a)*radius), scale(axis, flatten*sin(a)*radius))
                row.append(self.vertex(add(knot[:3], dp), value*(.79+.18*sin(a)+.03*cos(a))))
            rows.append(row)
        self.loft(rows)

    def rock(self, path, y0, y1, inset=.79, lean=(0.,0.), value=.82, crown=.06):
        """Footprint in X/Z. Thin split strata, not a set of boulders."""
        cx, cz = (sum(p[i] for p in path) / len(path) for i in (0, 1))
        layers = [(0., .94, .53), (.56, 1., .81), (1., inset, 1.)]
        if not self.low:
            layers = [(0., .94, .45), (.17, .965, .56), (.56, 1., .87),
                      (.87, .93*inset+.07, .91), (1., inset, 1.)]
        rings = []
        for t, s, k in layers:
            row = []
            for i, (x,z) in enumerate(path):
                lifted = crown*(.79*sin(x*5.6-z*2.1)+.21*cos(i*3.1))
                h = y0 + (y1-y0)*t + t*lifted
                point = (cx+(x-cx)*s+lean[0]*t, h, cz+(z-cz)*s+lean[1]*t)
                row.append(self.vertex(point, value*k*(1+.11*cos(i*2.34+t*.91))))
            rings.append(row)
        self.loft(rings)

    def gem(self, path, sides=6, phase=.19, value=1.):
        """(x,y,z,radius,depth) profiles; cap is a short truncation."""
        rows=[]
        for i,(x,y,z,rx,rz) in enumerate(path):
            row=[]
            for j in range(sides):
                az=phase+tau*j/sides
                p=(x+rx*cos(az),y,z+rz*sin(az))
                t=.58+.37*i/(len(path)-1)+.12*cos(az-.72)
                row.append(self.vertex(p, value*t))
            rows.append(row)
        self.loft(rows)

    @property
    def triangles(self):
        return sum(len(f)-2 for f in self.faces)
