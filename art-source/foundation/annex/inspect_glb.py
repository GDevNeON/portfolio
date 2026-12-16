"""Read the actual GLB binary. No Blender import, no network, no glTF extensions.

This verifier also checks the green channel of the packed metallic-roughness
texture. Its file hash is not expected to equal a single-channel source file.
"""
from hashlib import sha256
import json
from pathlib import Path
import math
import struct
import zlib


KEYS = ('full', 'low', 'detail')
MAPS = ('stone', 'carved_stone', 'organic', 'crystal')
MAIN = {'annex_bedrock': 'stone', 'annex_arcade': 'carved_stone',
        'annex_dial': 'carved_stone', 'annex_bloom': 'crystal',
        'annex_channel': 'crystal', 'annex_roots': 'organic'}
DETAIL = {'annex_copper': 'aged_copper', 'annex_enamel': 'lagoon_enamel'}
LIMIT = {'full': 1700000, 'low': 900000, 'detail': 250000}
BOUNDS = {'min': [-3.9, 0., -.94], 'max': [3.9, 2.72, .94]}


def digest(data):
    return sha256(data).hexdigest()


def sha(path):
    return digest(Path(path).read_bytes())


def name_for(key):
    assert key in KEYS
    return 'study-annex-' + key + '.glb'


def png_green(data):
    """Return green samples in row order for the 8-bit baked maps."""
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    at = 8
    parts = []
    while at < len(data):
        size, kind = struct.unpack_from('>I4s',data,at)
        pixels = data[at+8:at+8+size]
        assert zlib.crc32(kind + pixels) == struct.unpack_from('>I',data,at+8+size)[0]
        if kind == b'IHDR':
            w,h,bits,format_,compression,filter_,interlace = struct.unpack('>2I5B',pixels)
            assert (w,h,bits,compression,filter_,interlace) == (256,256,8,0,0,0)
            n = {0:1,2:3,4:2,6:4}[format_]
        if kind == b'IDAT':
            parts.append(pixels)
        at += 12 + size
    raw = zlib.decompress(b''.join(parts))
    stride = w*n
    assert len(raw) == h*(stride+1)
    prior = bytearray(stride)
    samples = bytearray()
    for y in range(h):
        k = y*(stride+1)
        mode = raw[k]
        assert mode in range(5)
        row = bytearray(raw[k+1:k+1+stride])
        if mode:
            for j in range(stride):
                a = row[j-n] if j >= n else 0
                b = prior[j]
                if mode == 1:
                    v = a
                elif mode == 2:
                    v = b
                elif mode == 3:
                    v = (a+b)//2
                else:
                    c = prior[j-n] if j >= n else 0
                    pa,pb,pc = abs(b-c),abs(a-c),abs(a+b-2*c)
                    v = a if pa <= pb and pa <= pc else b if pb <= pc else c
                row[j] = (row[j]+v) & 255
        samples += row[(1 if n >= 3 else 0)::n]
        prior = row
    return samples


class Document:
    def __init__(self, path):
        buf = Path(path).read_bytes()
        self.size = len(buf)
        self.hash = digest(buf)
        magic, version, size, textsize, tag = struct.unpack_from('<4sIII4s',buf,0)
        assert (magic,version,size,tag) == (b'glTF',2,self.size,b'JSON')
        self.doc = json.loads(buf[20:20+textsize])
        n,bin_type = struct.unpack_from('<I4s',buf,20+textsize)
        self.bin = buf[28+textsize:]
        assert bin_type == b'BIN\x00' and len(self.bin) == n
        d = self.doc
        assert len(d['buffers']) == 1 and 'uri' not in d['buffers'][0]
        assert d['buffers'][0]['byteLength'] <= len(self.bin)
        assert not d.get('extensionsRequired') and not d.get('extensionsUsed'), d.get('extensionsUsed')
        assert not d.get('skins') and not d.get('animations') and not d.get('cameras')
        assert all(im.get('mimeType') == 'image/png' and 'uri' not in im and
                   'bufferView' in im for im in d.get('images',[]))

    def view(self,index):
        v = self.doc['bufferViews'][index]
        start = v.get('byteOffset',0)
        end = start+v['byteLength']
        assert v['buffer'] == 0 and start >= 0 and end <= len(self.bin)
        return self.bin[start:end]

    def rows(self,index):
        a = self.doc['accessors'][index]
        width = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        code = {5121:'B',5123:'H',5125:'I',5126:'f',5120:'b',5122:'h'}[a['componentType']]
        record = struct.Struct('<'+code*width)
        view = self.doc['bufferViews'][a['bufferView']]
        body = self.view(a['bufferView'])
        offset,step = a.get('byteOffset',0),view.get('byteStride',record.size)
        assert step >= record.size and a['count'] > 0 and 'sparse' not in a
        assert offset+(a['count']-1)*step+record.size <= len(body)
        return [record.unpack_from(body,offset+i*step) for i in range(a['count'])]

    def texture(self,slot):
        tex = self.doc['textures'][slot['index']]
        return self.view(self.doc['images'][tex['source']]['bufferView'])


def read(path, key, maps):
    assert Path(path).name == name_for(key)
    g = Document(path)
    d = g.doc
    small = key == 'detail'
    wanted = DETAIL if small else MAIN
    root = 'annex_detail' if small else 'annex'
    assert len(d['scenes']) == 1
    scene = d['scenes'][d.get('scene',0)]
    assert len(scene['nodes']) == 1
    node = d['nodes'][scene['nodes'][0]]
    assert node['name'] == root and 'mesh' not in node
    assert set(d['nodes'][idx]['name'] for idx in node['children']) == set(wanted)
    assert len(d['meshes']) == len(wanted) and len(d['nodes']) == len(wanted)+1
    ids = sorted(o['name'] for o in d['nodes'])
    slots = sorted(m['name'] for m in d['materials'])
    assert slots == sorted(set(wanted.values()))
    checks = {}
    for mat in d['materials']:
        family = mat['name']
        assert mat.get('alphaMode','OPAQUE') == 'OPAQUE'
        pbr = mat['pbrMetallicRoughness']
        if small:
            assert not d.get('images') and not d.get('textures')
            assert 'baseColorFactor' in pbr and 0 < pbr.get('roughnessFactor',1) < 1
            continue
        rgb = g.texture(pbr['baseColorTexture'])
        normal = g.texture(mat['normalTexture'])
        packed = g.texture(pbr['metallicRoughnessTexture'])
        assert digest(rgb) == sha(maps/(family+'_color.png')), family+' base color'
        assert digest(normal) == sha(maps/(family+'_normal.png')), family+' normal'
        original = png_green((maps/(family+'_roughness.png')).read_bytes())
        encoded = png_green(packed)
        diff = [abs(x-y) for x,y in zip(original,encoded)]
        assert len(diff) == 65536 and max(diff) <= 1, (family,'roughness',max(diff))
        checks[family] = dict(colorSHA256=digest(rgb),normalSHA256=digest(normal),
                              roughnessSHA256=sha(maps/(family+'_roughness.png')),
                              packedSHA256=digest(packed),greenSamples=len(diff),
                              max8BitError=max(diff),changed=sum(v != 0 for v in diff))
    sizes = 0
    for image in d.get('images',[]):
        sizes += len(g.view(image['bufferView']))
    triangles = 0
    points = []
    bodies = {}
    for item in d['nodes']:
        assert 'matrix' not in item
        for k,v in [('translation',[0.,0.,0.]),('scale',[1.,1.,1.]),('rotation',[0.,0.,0.,1.])]:
            assert all(abs(a-b) < 1e-6 for a,b in zip(item.get(k,v),v))
        if 'mesh' not in item:
            continue
        mesh = d['meshes'][item['mesh']]
        assert len(mesh['primitives']) == 1
        p = mesh['primitives'][0]
        assert p.get('mode',4) == 4
        attrs = p['attributes']
        assert {'POSITION','NORMAL','TEXCOORD_0'} <= set(attrs), attrs
        if not small:
            assert 'COLOR_0' in attrs
        mat = d['materials'][p['material']]['name']
        assert mat == wanted[item['name']]
        xyz = g.rows(attrs['POSITION'])
        norm = g.rows(attrs['NORMAL'])
        uv = g.rows(attrs['TEXCOORD_0'])
        assert len(xyz) == len(norm) == len(uv)
        assert all(math.isfinite(t) for table in (xyz,uv,norm) for v in table for t in v)
        assert all(.997 < sum(t*t for t in n) < 1.003 for n in norm)
        assert all(max(c)-min(c) > .005 for c in zip(*uv))
        indices = [v for v, in g.rows(p['indices'])]
        assert len(indices) % 3 == 0 and min(indices) >= 0 and max(indices) < len(xyz)
        tris = len(indices)//3
        assert tris > 0
        triangles += tris
        points.extend(xyz)
        bodies[item['name']] = dict(material=mat,vertices=len(xyz),triangles=tris,
                                    attributes=sorted(attrs))
    bounds = {'min':[round(min(row),6) for row in zip(*points)],
              'max':[round(max(row),6) for row in zip(*points)]}
    assert all(a <= b+1e-6 for a,b in zip(BOUNDS['min'],bounds['min']))
    assert all(a <= b+1e-6 for a,b in zip(bounds['max'],BOUNDS['max']))
    if not small:
        assert bounds == BOUNDS,bounds
    variant = dict(path='/foundation/lab/'+name_for(key),bytes=g.size,sha256=g.hash,
                   rootName=root,objectIds=ids,meshes=len(bodies),triangles=triangles,bounds=bounds,
                   materialSlots=slots,textureBytes=sizes,extensions=d.get('extensionsUsed',[]))
    return variant,dict(embeddedTextures=checks,geometry=bodies,limitBytes=LIMIT[key],
                        meetsStudyTarget=g.size<=LIMIT[key],externalUris=0)


def inspect(folder, maps):
    variants, details = {}, {}
    for key in KEYS:
        variants[key], details[key] = read(folder/name_for(key),key,maps)
    assert len({v['sha256'] for v in variants.values()}) == len(KEYS)
    full,low = variants['full'],variants['low']
    assert low['objectIds'] == full['objectIds']
    assert low['materialSlots'] == full['materialSlots']
    assert low['triangles']*2 < full['triangles']
    assert low['bytes'] < full['bytes']
    return dict(version=1,status='study',variants=variants),details
