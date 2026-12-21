"""Reopen the saved edition, verify its solids and write the offline mesh."""
import sys, json, math, hashlib
from pathlib import Path
import bpy
import numpy as np
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from export_space import column, geometry, write
root,dest=map(lambda s:Path(s).resolve(),sys.argv[sys.argv.index('--')+1:][:2])
write(dest,'A02',('front','offset'))
sc=bpy.context.scene
desc=json.loads((dest/'A02.mesh.json').read_text())
placement=json.loads((root/'placement.json').read_text())
floor=json.loads((root/'cases/A02/floor/floor_alignment.json').read_text())
assert sc['Mira commit']==placement['revision']
assert len(desc['fog'])==1 and len(desc['objects'])==46
assert all(n.type!='TEX_IMAGE' for m in bpy.data.materials if m.node_tree for n in m.node_tree.nodes)
assert all(n.type!='IMAGE' for n in sc.compositing_node_group.nodes)
assert all(not o.constraints for o in sc.objects)
views=list(desc['cameras'].values())
rail=np.array([c['eye'] for c in views])
radius=max(c['near']*math.sqrt(1+c['right']**2+c['top']**2) for c in views)
bound=1.e10
items={}
contacts={r['child'] for r in placement['contacts'] if r['status']=='applied'}
assert len(contacts)==39
for row in desc['objects']:
    o=sc.objects[row['name']]
    key=o['Mira id']
    m=o.data
    pts,_,tri=geometry(o)
    assert np.isfinite(pts).all() and len(tri)==row['triangles']
    if key in contacts:
        assert abs(pts[:,2].min())<.0001,(key,pts[:,2].min())
    edges=column(m.edges,'vertices',2,np.int32)
    ix=column(m.loops,'edge_index',1,np.int32).ravel()
    first=column(m.loops,'vertex_index',1,np.int32).ravel()
    uses=np.bincount(ix,minlength=len(edges))
    wind=np.bincount(ix,weights=np.where(edges[ix,0]==first,1,-1))
    v=pts[tri].astype(float)
    area=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)
    delta=np.maximum(0,np.maximum(v.min(1)-rail.max(0),rail.min(0)-v.max(1)))
    bound=min(bound,float(np.linalg.norm(delta,axis=1).min())-radius)
    items[o.name]=dict(triangles=len(tri),id=key,invalidEdges=int((uses!=2).sum()),
                      winding=int((wind!=0).sum()),collapsed=int((area==0).sum()),
                      pigmentSamples=o['Source samples'],dimensions=list(o.dimensions))
    if np.any(uses!=2) or wind.any() or np.any(area==0):
        print('Geometry warning',o.name,items[o.name],flush=True)
totals={k:sum(row[k] for row in items.values()) for k in ['triangles','invalidEdges','winding','collapsed','pigmentSamples']}
report=dict(scene='A02',edition='Mira-Scene + Blender',miraRevision=placement['revision'],
            floorSchema=floor['schema'],contactCount=len(contacts),broadPhasePairs=len(placement['diagnostics']['pairs']),
            editionSha256=desc['blendHash'],meshSha256=desc['geometryHash'],cameras=desc['cameras'],
            segmentLength=float(np.linalg.norm(rail[1]-rail[0])),clearanceLowerBound=bound,**totals,objects=items)
(dest/'verified.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
print('Verified',totals,bound,flush=True)
assert bound>0 and not any(totals[k] for k in ['invalidEdges','winding','collapsed'])
