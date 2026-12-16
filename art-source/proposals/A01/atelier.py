"""Shared Blender atelier for the five independent Phase 1 proposal scenes.

Run from the application repository, substituting A01 through A05:
  blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
    --python art-source/proposals/A01/scene.py

Z up. Scenic depth is +Y. Pigment ramps are painted directly into mesh colors,
then a world-space anisotropic dry-brush shader breaks the broad masses.
Not a production asset exporter or an art-approval mechanism.
"""
import datetime
import hashlib
import json
import os
import random
import struct
import sys
from math import atan2, cos, floor, pi, radians, sin, sqrt, tau
from pathlib import Path
from functools import lru_cache

import bpy
from mathutils import Vector
import numpy as np


def clamp(x):
    return max(0, min(x, 1))


@lru_cache(maxsize=1024)
def rgb(code):
    return tuple(int(code[i:i + 2], 16) / 255 for i in (0, 2, 4))


def col(c):
    return rgb(c) if isinstance(c, str) else c


def mix(a, b, t):
    a, b, t = col(a), col(b), clamp(t)
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def ramp(palette, t):
    if isinstance(palette, str):
        return col(palette)
    if isinstance(palette[0], (int, float)):
        return palette
    t = clamp(t) * (len(palette) - 1)
    j = min(len(palette) - 2, int(t))
    return mix(palette[j], palette[j + 1], t - j)


def tint(c, amount):
    return tuple(clamp(x * amount) for x in col(c))


def catmull(points, steps=4):
    """Interpolating cubic controls, including radius for tapered brush lines."""
    pts = [Vector(q) for q in points]
    out = []
    for i in range(len(pts) - 1):
        a, b = pts[max(0, i - 1)], pts[i]
        c, d = pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(steps):
            t = k / steps
            out.append(tuple(.5 * ((b * 2) + (c - a) * t +
                         (a * 2 - b * 5 + c * 4 - d) * t**2 +
                         (b * 3 - a - c * 3 + d) * t**3)))
    return out + [tuple(pts[-1])]


class Batch:
    """One inspectable Blender mesh per named layer, not an object per leaf."""
    def __init__(self, name, grain=1, extra=False):
        self.name, self.grain, self.extra = name, grain, extra
        self.v, self.c, self.f = [], [], []

    def vtx(self, p, c):
        self.v.append(tuple(p))
        self.c.append(col(c))
        return len(self.v) - 1

    def close(self, rings, caps=True):
        for a, b in zip(rings, rings[1:]):
            for i in range(len(a)):
                self.f.append((a[i - 1], a[i], b[i], b[i - 1]))
        if caps:
            self.f.extend([tuple(reversed(rings[0])), tuple(rings[-1])])

    def flush(self, material):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.v, [], self.f)
        data.update()
        ink = data.color_attributes.new(name='Gouache', type='FLOAT_COLOR', domain='POINT')
        arr = np.ones((len(self.c), 4), dtype=np.float32)
        s = np.clip(np.asarray(self.c, dtype=np.float32), 0, 1)
        arr[:, :3] = np.where(s < .04045, s / 12.92, ((s + .055) / 1.055)**2.4)
        ink.data.foreach_set('color', arr.ravel())
        data.materials.append(material)
        obj = bpy.data.objects.new(self.name, data)
        bpy.context.collection.objects.link(obj)
        obj['role'] = 'proposed addition' if self.extra else 'study'
        self.v, self.c, self.f = [], [], []
        return obj


def paint(grain, contact=0):
    """No JPG textures, no camera-projected matte paintings."""
    mat = bpy.data.materials.new('Mineral wash / %.2f' % grain)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()

    def node(kind, x, y):
        item = tree.nodes.new('ShaderNode' + kind)
        item.location = x, y
        return item

    link = tree.links.new
    colors = node('VertexColor', -780, 350)
    colors.layer_name = 'Gouache'
    pigment = colors.outputs['Color']
    pos = node('NewGeometry', -1350, 90).outputs['Position']
    for i, (scale, strength) in enumerate([((2.1, 3.3, 7.4), .72), ((21, 23, 51), .42)]):
        if not grain:
            break
        y = 0 - 465 * i
        stretch = node('VectorMath', -1150, y)
        stretch.operation = 'MULTIPLY'
        stretch.inputs[1].default_value = scale
        link(pos, stretch.inputs[0])
        noise = node('TexNoise', -945, y)
        noise.inputs['Scale'].default_value = 1.0
        noise.inputs['Detail'].default_value = 2.5
        noise.inputs['Roughness'].default_value = .65
        noise.inputs['Distortion'].default_value = .23
        link(stretch.outputs[0], noise.inputs['Vector'])
        levels = node('ValToRGB', -705, y)
        settings = levels.color_ramp
        settings.interpolation = 'EASE'
        settings.elements.new(.46)
        settings.elements.new(.57)
        for e, (at, c) in zip(settings.elements,
                            [(.28, .56), (.46, .89), (.57, 1.08), (.72, 1.45)]):
            e.position = at
            e.color = (c, c, c, 1)
        link(noise.outputs['Fac'], levels.inputs[0])
        blend = node('MixRGB', -390 + 220 * i, 320)
        blend.blend_type = 'MULTIPLY'
        blend.inputs[0].default_value = min(1, grain * strength)
        link(pigment, blend.inputs[1])
        link(levels.outputs['Color'], blend.inputs[2])
        pigment = blend.outputs[0]
    if contact and grain > .43:
        # Local pigment cooling, not a global mist. AO has a short reach so the
        # distant silhouette and the lit edges of the silhouette stay open.
        ao = node('AmbientOcclusion', -138, -150)
        ao.samples = 4
        ao.inputs['Distance'].default_value = contact
        recesses = node('MixRGB', 86, -85)
        link(ao.outputs['AO'], recesses.inputs[0])
        recesses.inputs[1].default_value = (.21, .28, .46, 1)
        recesses.inputs[2].default_value = (1, 1, 1, 1)
        shade = node('MixRGB', 296, 300)
        shade.blend_type = 'MULTIPLY'
        shade.inputs[0].default_value = .78
        link(pigment, shade.inputs[1])
        link(recesses.outputs[0], shade.inputs[2])
        pigment = shade.outputs[0]
    shader = node('Emission', 550, 300)
    link(pigment, shader.inputs['Color'])
    link(shader.outputs[0], node('OutputMaterial', 750, 300).inputs['Surface'])
    return mat


class Atelier:
    def __init__(self, path, tilt, seed, feature):
        self.folder = Path(path).resolve().parent
        self.id = self.folder.name
        self.app = self.folder.parents[2]
        assert self.id in ('A01', 'A02', 'A03', 'A04', 'A05')
        self.out = self.app / 'public/foundation/review/proposals' / self.id
        manifest = json.loads((self.app / 'src/foundation/config/source-manifest.json').read_text())
        self.art = next(s for s in manifest['sources'] if s['sourceId'] == self.id)
        source = self.app.parent / 'portfolio-planning/sketches/resources' / self.art['filename']
        assert hashlib.sha256(source.read_bytes()).hexdigest() == self.art['sha256'], 'Wrong source'
        self.seed, self.feature = seed, feature
        self.tilt = radians(tilt)
        self.R = random.Random(seed)
        self.r, self.pick = self.R.uniform, self.R.choice
        self.layers = []
        self.cams = {}

    def p(self, x, d, h):
        """World point at projected height h in the wide camera's native units."""
        return x, d, (h - d * sin(self.tilt)) / cos(self.tilt)

    def layer(self, name, grain=1, extra=False):
        self.b = Batch(name, grain, extra)
        self.layers.append(self.b)

    def camera(self, name, target, width, yaw=0, tilt=None, size=(1440, 810)):
        self.cams[name] = dict(target=target, width=width, yaw=yaw,
                               tilt=self.tilt * 180 / pi if tilt is None else tilt, size=size)

    def stone(self, center, size, palette, rough=.13, slope=0, n=12, m=7,
              skew=0, light=(-.67, -.22, .71), power=1, seed=0):
        """Irregular, closed superellipsoid. A creased rim and a shaped light side."""
        x, y, z = center
        sx, sy, sz = size
        ph = self.r(-pi, pi) + seed
        rings = []
        for j in range(m + 1):
            v = pi * (j / m - .5) * .998
            dz = sin(v)
            rim = cos(v)**power
            row = []
            for i in range(n):
                a = tau * i / n
                dx, dy = rim * cos(a), rim * sin(a)
                displacement = (sin(3 * a + ph + dz) * .62 + sin(5 * a - ph * 2 + dz) * .42 +
                                .4 * sin(7 * v + 3 * a) + self.r(-.32, .32))
                k = 1 + displacement * rough
                u = (abs(dz)**power) * (1 if dz > 0 else -1)
                co = (x + sx * (dx * k + u * skew), y + sy * dy * k,
                      z + sz * (u * (1 + .45 * rough * displacement * rim) + dx * k * slope))
                ndotl = dx * light[0] + dy * light[1] + dz * light[2]
                lum = .43 + ndotl * .53 + rough * (.24 * displacement + self.r(-.25, .25))
                color = ramp(palette, lum)
                row.append(self.b.vtx(co, color))
            rings.append(row)
        self.b.close(rings)

    def sweep(self, points, palette, n=7, smooth=1, flat=1, along=False):
        """Closed variable-width 3D brush or structural molding."""
        points = catmull(points, smooth) if smooth > 1 else points
        rings = []
        prior = None
        for j, (*xyz, radius) in enumerate(points):
            tangent = Vector(points[min(j + 1, len(points) - 1)][:3]) - Vector(points[max(0, j - 1)][:3])
            tangent.normalize()
            if prior is None:
                prior = Vector((0, -1, 0)) if abs(tangent.y) < .98 else Vector((1, 0, 0))
            up = tangent.cross(prior).normalized()
            side = up.cross(tangent).normalized()
            prior = side
            r = max(.00035, radius)
            ring = []
            for i in range(n):
                a = tau * i / n
                normal = side * cos(a) + up * sin(a)
                co = Vector(xyz) + side * (r * cos(a) * flat) + up * (r * sin(a))
                t = j / (len(points) - 1) if along else .48 + .42 * normal.z - .18 * normal.x - .16 * normal.y
                ring.append(self.b.vtx(co, ramp(palette, t)))
            rings.append(ring)
        self.b.close(rings)

    def leaf(self, a, tip, width, c, lit=None, lean=0):
        """Folded, solid leaf / fleck with a raised central vein."""
        d = Vector(tip) - Vector(a)
        side = Vector((d.z, lean * max(abs(d.x), abs(d.z)), -d.x))
        side.normalize()
        side *= width
        mid = Vector(a) + d * .43
        ridge = Vector((0, -width * .45, width * .22))
        lit = lit or tint(c, 1.16)
        b = self.b
        start = b.vtx(a, tint(c, .85))
        end = b.vtx(tip, lit)
        v = [b.vtx(mid - side, c), b.vtx(mid + ridge, lit), b.vtx(mid + side, c),
             b.vtx(mid - ridge, tint(c, .82))]
        for i in range(4):
            b.f += [(start, v[i-1], v[i]), (end, v[i], v[i-1])]

    def vase(self, center, profile, palette, count=32, angle=0, irregular=0):
        """Turn a solid around Z, using the supplied height/radius profile."""
        x, y, z = center
        rings = []
        for j, (h, r) in enumerate(profile):
            row = []
            for i in range(count):
                a = angle + tau * i / count
                dr = 1 + irregular * (sin(5*a + .5*h) + .36*cos(9*a + .6*h))
                lum = .48 - .44*cos(a) - .13*sin(a) + .06*j / len(profile)
                row.append(self.b.vtx((x + r * dr * cos(a), y + r * dr * sin(a), z + h),
                                      ramp(palette, lum)))
            rings.append(row)
        self.b.close(rings)

    def solid(self, contour, y, thickness, palette, slope=0):
        """Closed shaped extrusion, with a sunlit face and cooler return."""
        rings = []
        lo, hi = min(q[1] for q in contour), max(q[1] for q in contour)
        for d in (y - thickness / 2, y + thickness / 2):
            rings.append([self.b.vtx((x, d + x * slope, z),
                          ramp(palette, .17 + .69*(z-lo)/max(.0001, hi-lo) + (.105 if d < y else -.1)))
                          for x, z in contour])
        self.b.close(rings)

    def sky(self, width, palette, height=9, focus=.52, warmth='fff7dd', strength=.36):
        """Continuous sky dome; fill side views without a projected backdrop."""
        self.layer('Distant air | dome', .16)
        rows = []
        for j in range(46):
            v = -20 + j*1.05
            row = []
            for i in range(96):
                a = tau*(i / 96 - .5)
                x = width/2 + 45*sin(a)
                depth = 45*cos(a)
                t = clamp((v+1)/(height+2))
                glow = strength * max(0, 1 - abs(x/width-focus)**1.4*3.0) * (1-clamp(abs(t-.6)))
                color = mix(ramp(palette,t),warmth,glow)
                row.append(self.b.vtx(self.p(x, depth, v), color))
            rows.append(row)
        self.b.close(rows, caps=False)

    def cloud(self, x, y, h, sx, sz, palette, count=26, lean=.24):
        """Stacks of scalloped cloud cells with wind-scoured tails."""
        r = self.r
        for j in range(count):
            k = r(0, 1)
            a = r(-1, 1) * (1-.8*k)
            size = (r(.16, .35) if j < count * .75 else r(.055, .19))
            xx = x + (a + lean*k)*sx
            yy = y + r(-.65, .65)
            hh = h + k*sz
            p = [mix(c, palette[-1], k*.35) for c in palette]
            self.stone(self.p(xx, yy, hh), (size*sx, size*sx*.7, size*sz*.97), p,
                       rough=.19, slope=r(-.2, .36), skew=r(-.1, .39), n=12, m=7)
        for j in range(int(count*.7)):
            a, b = r(-1.4, 1), r(-.05, .65)
            xx, yy, zz = self.p(x+a*sx,y-.85,h+b*sz)
            length = sx*r(.11, .52)
            self.leaf((xx, yy, zz), (xx+length, yy+.05, zz+length*r(.01, .22)),
                      r(.006,.027)*sz, ramp(palette,r(.36,.94)))

    def birds(self, x, y, h, count, spread, size, color):
        for j in range(count):
            t = self.r(-1, 1)
            o, d, z = self.p(x + t*spread, y+self.r(-.7,.7), h + self.r(-.28,.28) +
                             abs(t)*.29 + sin(3*t)*.12)
            k = size*self.r(.4, 1.28)
            slant = self.r(-.42, .42)
            for s in (-1, 1):
                v = self.r(.12, .56) + s*slant
                self.sweep([(o,d,z,.035*k),(o+s*k*.42,d-.02,z+k*(v+.15)*.83,.09*k),
                            (o+s*k,d+.02,z+k*v,.001)], color, n=4, smooth=2)

    def foliage(self, x, y, z, size, p, count=170, tall=1, lean=.24):
        """Branched canopy with shadow masses, clustered glints and leaf silhouettes."""
        r = self.r
        for j in range(8):
            a = tau * j / 8
            k = r(.2,.66)
            c = (x+size*k*cos(a), y+size*k*sin(a), z+size*tall*r(-.35,.33))
            self.stone(c, (size*.54,size*.45,size*tall*r(.4,.7)), p,
                       rough=.3, slope=.13, n=9, m=5, skew=lean)
        for j in range(count):
            a = r(0, tau)
            k = sqrt(r(.03, 1))
            u, w = k*cos(a), k*sin(a)
            xx = x + (u+lean*w)*size
            yy = y - size*(.87*sqrt(1-k*k) + r(-.12,.14))
            zz = z + w*tall*size
            point = (xx, yy, zz)
            dx = (r(-.29,.33) + u*.19 + lean*.28)*size
            dz = (r(.01, .3) + w*.13)*size*tall
            c = ramp(p, .43+.28*w-.18*u+r(-.26,.3))
            self.leaf(point,(xx+dx,yy+r(-.11,.11)*size,zz+dz),size*r(.018,.07),c,lean=r(-1,1))

    def grasses(self, x, y, z, width, height, p, count, wind=.33, slope=0):
        r = self.r
        for j in range(count):
            a = r(-width, width)
            xx, yy, zz = x+a, y+r(-.22,.22), z+r(-.05,.06)+slope*a
            h = r(.16,1.08)*height
            t = r(.04,.93)
            self.leaf((xx,yy,zz), (xx+h*r(-.64+wind,.64+wind), yy+r(-.18,.18), zz+h),
                      h*r(.029,.115),ramp(p,t),ramp(p,t+.21),r(-1,1))

    def sea(self, x, y, z, width, depth, p, glints, count=520, ripple=.01):
        r = self.r
        rows = []
        for j in range(70):
            row = []
            t = j/69
            for i in range(45):
                q = (i/44-.5)*width
                h = ripple * (sin(q*2.7+t*123) + sin(q*1.3+t*350)*.48)
                c = ramp(p, clamp(t + .027*sin(2.5*q+32*t) + r(-.018,.018)))
                row.append(self.b.vtx((x+q, y+depth*t,z+h),c))
            rows.append(row)
        for a,b in zip(rows, rows[1:]):
            for i in range(1,len(a)):
                self.b.f.append((a[i-1],a[i],b[i],b[i-1]))
        for _ in range(count):
            u, v = r(-.5,.5)*width, r(0,1)
            co = (x+u, y+depth*v, z+ripple*1.6)
            c = mix(ramp(p,v),self.pick(glints),r(.19,.94))
            self.leaf(co,(co[0]+r(.01,.64),co[1]+r(-.12,.12),co[2]+r(-.012,.009)),
                      r(.002,.014),c,lean=r(-.7,.7))

    def finish(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        scene.name = self.id + ' | Extension studies'
        scene['status'] = 'proposal only / pending Long review / not runtime geometry'
        scene['sourceSHA256'] = self.art['sha256']
        scene['feature'] = self.feature
        mats, extras, cameras = {}, [], {}
        for b in self.layers:
            if not b.v:
                continue
            if b.grain not in mats:
                mats[b.grain] = paint(b.grain, getattr(self, 'contact', 0))
            obj = b.flush(mats[b.grain])
            if b.extra:
                extras.append(obj)
        assert extras and set(self.cams) == {'wide', 'side', 'addition'}
        for name, c in self.cams.items():
            data = bpy.data.cameras.new(name)
            cam = bpy.data.objects.new(name, data)
            bpy.context.collection.objects.link(cam)
            angle, tilt = radians(c['yaw']), radians(c['tilt'])
            axis = Vector((sin(angle)*cos(tilt), cos(angle)*cos(tilt), -sin(tilt)))
            cam.location = Vector(c['target']) - axis * 37
            cam.rotation_euler = axis.to_track_quat('-Z', 'Y').to_euler()
            data.type = 'ORTHO'
            data.ortho_scale = c['width']
            data.clip_end = 150
            cameras[name] = cam
            c['position'] = tuple(cam.location)
            c['projection'] = 'orthographic'
        scene.render.engine = 'CYCLES'
        scene.cycles.device = 'CPU'
        scene.cycles.samples = 4
        scene.cycles.use_denoising = False
        scene.cycles.use_adaptive_sampling = False
        scene.cycles.max_bounces = 0
        scene.cycles.seed = 117
        scene.render.threads_mode = 'FIXED'
        scene.render.threads = max(1, min(6, (os.cpu_count() or 4)//3))
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = 'PNG'
        scene.render.image_settings.color_mode = 'RGB'
        scene.render.image_settings.color_depth = '8'
        scene.render.image_settings.compression = 60
        scene.render.use_persistent_data = True
        scene.render.dither_intensity = .47
        scene.view_settings.view_transform = 'Standard'
        scene.view_settings.look = 'None'
        scene.view_settings.exposure = 0
        scene.camera = cameras['wide']
        scene.render.resolution_x, scene.render.resolution_y = self.cams['wide']['size']
        scene.render.filepath = '//wide.png'
        bpy.context.preferences.filepaths.save_version = 0
        args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
        draft = '--draft' in args
        dest = self.folder if draft else self.out
        dest.mkdir(parents=True, exist_ok=True)
        if not draft:
            bpy.ops.wm.save_as_mainfile(filepath=str(self.folder / (self.id+'.blend')), compress=True)
        files = {}
        for key in ('wide', 'side', 'addition-on', 'addition-off'):
            if draft and key not in args and key != 'wide':
                continue
            name = key.split('-')[0]
            scene.camera = cameras[name]
            for extra in extras:
                extra.hide_render = key == 'addition-off'
            width, height = self.cams[name]['size']
            if draft:
                scene.cycles.samples = 2
                width, height = width//2, height//2
            scene.render.resolution_x, scene.render.resolution_y = width, height
            target = dest / (('draft-' if draft else '')+key+'.png')
            scene.render.filepath = str(target)
            result = bpy.ops.render.render(write_still=True)
            assert result == {'FINISHED'}
            buf = target.read_bytes()
            assert struct.unpack('>II',buf[16:24]) == (width,height)
            files[key] = dict(path='/foundation/review/proposals/'+self.id+'/'+key+'.png',
                              width=width, height=height, bytes=len(buf),
                              sha256=hashlib.sha256(buf).hexdigest())
        if draft:
            return
        assert len(set(i['sha256'] for i in files.values())) == 4
        # Photon-independent QA: the toggle must be visible and localized.
        # OpenImageIO is bundled in the supplied Blender 5.3 distribution.
        import OpenImageIO as oiio
        compared = {}
        for key in files:
            source_file = oiio.ImageInput.open(str(dest / (key+'.png')))
            pixels = source_file.read_image(format=oiio.UINT8)
            source_file.close()
            assert pixels.shape == (files[key]['height'], files[key]['width'], 3)
            luma = pixels @ np.array([.2126,.7152,.0722], dtype=np.float32)
            files[key]['luma'] = dict(stdDev=round(float(luma.std()),3),
                                     p05_p50_p95=np.percentile(luma, [5,50,95]).round(3).tolist())
            if key.startswith('addition'):
                compared[key] = pixels.astype(np.int16)
        changed = np.abs(compared['addition-on'] - compared['addition-off']).max(axis=2) > 8
        i, j = np.nonzero(changed)
        assert j.size > 120, 'Addition is occluded or imperceptible'
        height, width = changed.shape
        bounds = dict(x=float(j.min()/width),y=float(i.min()/height),
                      width=float((j.max()+1-j.min())/width),height=float((i.max()+1-i.min())/height))
        difference = dict(bbox=bounds, changedPixelRatio=float(changed.mean()),
                          changedPixels=int(j.size),threshold='max(abs(RGB on - RGB off)) > 8/255')
        meta = dict(featureDifference=difference,sceneId=self.id, sourceHash=self.art['sha256'], tool='Blender '+bpy.app.version_string,
                    method='Art-directed 3D relief and sculpted volumes; vertex pigments with directional baked colors and procedural dry brush. No source texture.',
                    settings=dict(engine='Cycles CPU', samples=scene.cycles.samples, seed=self.seed,
                                  sampleSeed=scene.cycles.seed, colorManagement='Standard sRGB', units='m',
                                  lighting='Hand-directed pigment ramps; no physical GI', up='Z',
                                  localOcclusionRadius=getattr(self, 'contact', 0),
                                  source='art-source/proposals/'+self.id+'/'+self.id+'.blend',
                                  generator='art-source/proposals/'+self.id+'/scene.py',
                                  library='art-source/proposals/A01/atelier.py'),
                    generatedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
                    camera=self.cams, feature=self.feature, images=files,
                    status='proposed', approval='pending', runtime='pending Phase 2')
        (self.folder / 'metadata.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2)+'\n',encoding='utf-8')
        print(self.id, 'Complete:', {key: data['bytes'] for key,data in files.items()})
