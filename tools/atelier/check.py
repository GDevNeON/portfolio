"""Reopen the nine saved survey files and compare their cameras to the originals."""
import bpy, json, hashlib, struct, sys
from pathlib import Path

root=Path(sys.argv[sys.argv.index('--')+1]).resolve()
app=Path(__file__).resolve().parents[2]
base=app/'art-source/revisions/source-fidelity-v2'
manifest=json.loads((app/'src/foundation/config/source-manifest.json').read_text())
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):
    bpy.ops.wm.open_mainfile(filepath=str(p),load_ui=False)
    return bpy.context.scene
def camera(sc):
    c=sc.camera
    return [*map(list,c.matrix_world),c.data.lens,c.data.sensor_width,c.data.sensor_height,c.data.sensor_fit,
            c.data.shift_x,c.data.shift_y,sc.render.resolution_x,sc.render.resolution_y]
rows=[]
for item in manifest['sources']:
    name=item['sourceId']
    meta=json.loads((root/(name+'.json')).read_text())
    origin=base/meta['input']
    survey=read(origin)
    pose=camera(survey)
    meshes={o.name for o in survey.objects if o.type=='MESH' and not o.hide_render}
    master=root/(name+'.blend')
    sc=read(master)
    assert camera(sc)==pose,name
    active=[o for o in sc.objects if o.type=='MESH' and not o.hide_render]
    assert meshes.issubset({o.name for o in active})
    assert not [n for m in bpy.data.materials if m.users and m.node_tree for n in m.node_tree.nodes if n.type=='TEX_IMAGE']
    other=next(o for o in sc.objects if o.type=='CAMERA' and o.name.startswith('Inspection |'))
    assert (sc.camera.location-other.location).length>.1
    assert sc.render.use_compositing and sc.compositing_node_group
    assert sc.render.resolution_percentage==100
    assert len([o for o in active if o.name.startswith('Atmosphere |')])==meta['weather'],name
    images={}
    for suffix,percent in [('',100),('-offset',62)]:
        path=root/(name+suffix+'.png')
        with path.open('rb') as f:
            assert f.read(8)==b'\x89PNG\r\n\x1a\n'
            f.seek(16)
            size=struct.unpack('>II',f.read(8))
        assert size==(item['width']*percent//100,item['height']*percent//100),(name,size)
        images[path.name]=dict(size=size,sha256=digest(path))
    assert len(set(v['sha256'] for v in images.values()))==2
    rows.append(dict(scene=name,source=meta['input'],originalSha256=digest(origin),blendSha256=digest(master),
        meshes=len(active),polygons=sum(len(o.data.polygons) for o in active),cuts=sum(meta['facets'].values()),
        atmosphericVolumes=meta['weather'],files=images,detailApproved=False))
(root/'validation.json').write_text(json.dumps(dict(blender=bpy.app.version_string,
    checks='Original cameras, mesh names, offset translation, output sizes, compositor, weather objects and image texture nodes',
    scenes=rows),indent=2),encoding='utf8')
print('Validated',len(rows),'scene files')
