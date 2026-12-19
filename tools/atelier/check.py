"""Reopen the nine saved survey files and compare their cameras to the originals."""
import bpy, json, hashlib, struct, sys, numpy as np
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
    spatial='views' in meta
    if spatial:
        assert sc['Site formations']>0 and meta['boundariesAfter']==0
        assert sc['Open boundary edges repaired']==meta['boundariesBefore']
        assert any(o.type=='LIGHT' and o.data.type=='SUN' for o in sc.objects)
        for o in active:
            m=o.data
            loop=np.empty(len(m.loops),dtype=np.int32)
            m.loops.foreach_get('edge_index',loop)
            assert len(loop)>0 and np.all(np.bincount(loop,minlength=len(m.edges))==2),o.name
            assert not o.constraints,o.name
        for view in ['side','rear']:
            ob=sc.objects['Inspection | '+view]
            assert list(ob.location)==meta['views'][view]['position']
            dot=(sc.camera.matrix_world.col[2].xyz.normalized().dot(ob.matrix_world.col[2].xyz.normalized()))
            assert dot < (.91 if view=='side' else 0),(name,view,dot)
    files=[('',100),('-side',62),('-rear',62)] if spatial else [('',100),('-offset',62)]
    for suffix,percent in files:
        path=root/(name+suffix+'.png')
        assert path.stat().st_size>16000,('Suspected blank image',path)
        with path.open('rb') as f:
            assert f.read(8)==b'\x89PNG\r\n\x1a\n'
            f.seek(16)
            size=struct.unpack('>II',f.read(8))
        dimensions=(1600,1000) if spatial and suffix else (item['width'],item['height'])
        assert size==tuple(x*percent//100 for x in dimensions),(name,size)
        images[path.name]=dict(size=size,sha256=digest(path))
    assert len(set(v['sha256'] for v in images.values()))==len(files)
    rows.append(dict(scene=name,source=meta['input'],originalSha256=digest(origin),blendSha256=digest(master),
        meshes=len(active),polygons=sum(len(o.data.polygons) for o in active),cuts=sum(meta['facets'].values()),
        atmosphericVolumes=meta['weather'],files=images,detailApproved=False,
        boundariesAfter=meta.get('boundariesAfter'),siteFormations=meta.get('siteFormations')))
(root/'validation.json').write_text(json.dumps(dict(blender=bpy.app.version_string,
    checks='Original cameras, mesh names, translation, output sizes, compositor, weather and texture nodes. For spatial files also check edge incidence, camera angles, sun and mesh constraints.',
    scenes=rows),indent=2),encoding='utf8')
print('Validated',len(rows),'scene files')
