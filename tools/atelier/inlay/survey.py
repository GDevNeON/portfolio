"""Compare the saved edition to the pinned native Atelier objects."""
import bpy, sys, json, hashlib, numpy as np
from pathlib import Path
from mathutils import Vector
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from workshop import *
def stats(o):
    m=o.data
    e=column(m.edges,'vertices',2,np.int32)
    le=column(m.loops,'edge_index',1,np.int32).ravel()
    use=np.bincount(le,minlength=len(e))
    v=column(m.loops,'vertex_index',1,np.int32).ravel()
    delta=np.bincount(le,weights=np.where(e[le,0]==v,1,-1),minlength=len(e))
    ed=e[use==1]
    pos=column(m.vertices,'co',3)
    assert np.isfinite(pos).all() and use.min()>0
    row=dict(vertices=len(pos),faces=len(m.polygons),triangles=len(m.loops)-2*len(m.polygons),
             sameDirection=int(np.sum((use==2)&(delta!=0))),
             boundaryEdges=len(ed),nonManifoldEdges=int((use>2).sum()))
    if len(ed):
        label=np.arange(len(pos),dtype=np.int32)
        for _ in range(70):
            a,b=label[e[:,0]],label[e[:,1]]
            if np.array_equal(a,b):break
            np.minimum.at(label,np.maximum(a,b),np.minimum(a,b))
            label=label[label]
        cnt=np.bincount(label)[np.unique(label[ed])]
        row.update(openParts=len(cnt),openVertices=int(cnt.sum()),maxOpenPiece=int(cnt.max()))
    return row

def record():
    return {o.name:stats(o) for o in scene.objects if o.type=='MESH' and not o.name.startswith('Atmosphere |')}

if __name__=='__main__':
    report=record()
    for k,e in report.items():
        if e['boundaryEdges']:
            print(k.split(' ')[0],e['openParts'],e['openVertices'],e['maxOpenPiece'])
    for name in ['24','31']:
        print(name,groups[name].hide_render)
    d=Path(sys.argv[-1]);d.parent.mkdir(parents=True,exist_ok=True)
    d.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
