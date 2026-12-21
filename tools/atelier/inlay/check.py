"""Re-open the edition, assert object provenance, verify topology and export."""
import bpy, sys, json, hashlib, math
from pathlib import Path
from mathutils import Vector
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent)]
import export_space
args=sys.argv[sys.argv.index('--')+1:]
root=Path(args[0]).resolve()
src=Path(args[1]).resolve()
def digest(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
sources={
    'A01':'7f89da4d8d8cf4c91f3026cd41471eeada304d53f60857e5a2e7248d5558ae6d',
    'A02':'ab6bae9a43ef2bea990a26037eabeedf77931b991892aba671571a4eb3506606',
}
edition=src.stem
assert digest(src)==sources[edition]
is_salt=edition=='A02'
def state():
    sc=bpy.context.scene
    return {o.name:dict(kind=o.type,transform=[list(i) for i in o.matrix_world],
            data=o.data.name,
            lens=o.data.lens if o.type=='CAMERA' else None,
            materials=[m.name for m in o.data.materials] if o.type=='MESH' else [],
            hidden=o.hide_render) for o in sc.objects if o.type!='LIGHT'}
def geometry():
    out={}
    for o in bpy.context.scene.objects:
        if o.type!='MESH':continue
        m=o.data
        co=export_space.column(m.vertices,'co',3)
        out[o.name]=dict(vertices=len(co),faces=len(m.polygons),hash=hashlib.sha256(co.tobytes()).hexdigest())
    return out

bpy.ops.wm.open_mainfile(filepath=str(src),load_ui=False,use_scripts=False)
original=state()
base=geometry()
export_space.write(root,edition,('front','offset'))
from survey import record
import numpy as np
assert state()==original, [name for name in original if state().get(name)!=original[name]]
sc=bpy.context.scene
assert not any(n.type=='TEX_IMAGE' for m in bpy.data.materials if m.node_tree for n in m.node_tree.nodes)
assert not any(n.type=='IMAGE' for n in sc.compositing_node_group.nodes)
assert not any(o.constraints for o in sc.objects)
rows=record()
manifest=json.loads((root/f'{edition}.mesh.json').read_text())
assert len(manifest['objects'])==len(rows)==(27 if is_salt else 42)
assert len(manifest['fog'])==(1 if is_salt else 4)
for name,row in rows.items():
    o=sc.objects[name]
    count=base[name]['vertices']
    positions=export_space.column(o.data.vertices,'co',3)[:count]
    assert count<=row['vertices']
    row['sourceVertices']=count
    row['sourceFaces']=base[name]['faces']
    row['originalPositionsRetained']=base[name]['hash']==hashlib.sha256(positions.tobytes()).hexdigest()
    row['forms']=o.get(edition+' | carved forms',0)
    assert not row['boundaryEdges'] and not row['nonManifoldEdges'],(name,row)
    assert row['triangles']==next(e['triangles'] for e in manifest['objects'] if e['name']==name)
result=dict(originalSha256=digest(src),editionSha256=manifest['blendHash'],meshSha256=manifest['geometryHash'],
            originalObjectsMatched=len(original),cameras=manifest['cameras'],meshes=len(rows),
            daylight=[o.name for o in sc.objects if o.type=='LIGHT'],
            triangles=sum(i['triangles'] for i in rows.values()),forms=sum(i['forms'] for i in rows.values()),
            groupsWithOriginalPositions=sum(int(r['originalPositionsRetained']) for r in rows.values()),
            atmosphericVolumes=len(manifest['fog']),objects=rows)
regraded=[n.split()[0] for n,r in rows.items() if not r['originalPositionsRetained']]
if is_salt:
    assert regraded==['01'],regraded
    seam=next(o for o in sc.objects if o.name.startswith('01 '))
    assert seam['Repaired mineral ridges']==40
    result['repairedRidges']=40
else:
    assert set(regraded) in (set(),{'07','08','09','10','23'}),regraded
result['regraded']=regraded
# Bound the full rail with the box between the eyes and the sphere enclosing
# the near plane in any orientation. Check it against every triangle box.
rail=np.array([c['eye'] for c in result['cameras'].values()])
railMin,railMax=rail.min(axis=0),rail.max(axis=0)
radius=max(c['near']*math.sqrt(1+max(abs(c['left']),c['right'])**2+
              max(abs(c['bottom']),c['top'])**2) for c in result['cameras'].values())
closest=1e9
for name,row in rows.items():
    o=sc.objects[name]
    p,_,tri=export_space.geometry(o)
    vertices=p[tri]
    delta=np.maximum(0,np.maximum(vertices.min(axis=1)-railMax,railMin-vertices.max(axis=1)))
    dist=float(np.linalg.norm(delta,axis=1).min())
    if dist<closest:closest=dist;nearest=name
result['clearance']=dict(travel=float(np.linalg.norm(rail[1]-rail[0])),nearRadius=radius,
    lowerBound=closest-radius,nearest=nearest,scope='Stationary geometry, straight segment between Atelier cameras')
result['sameDirectionEdges']=sum(r['sameDirection'] for r in rows.values())
print('Rail:',result['clearance']['lowerBound'],'winding conflicts:',result['sameDirectionEdges'],flush=True)
assert closest>radius and result['sameDirectionEdges']==0
print('Verified',result['triangles'],result['forms'],result['groupsWithOriginalPositions'],flush=True)
(root/'verified.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
if '--offset' in args:
    sc.camera=sc.objects['Inspection | offset']
    sc.render.filepath=str(root/f'{edition}-offset.png')
    sc.render.resolution_percentage=100
    sc.cycles.samples=16
    bpy.ops.render.render(write_still=True)
