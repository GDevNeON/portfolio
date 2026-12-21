"""Give the native paint chips and paving physical undersides.
Do not extrude the picture along the optical axis. Work from mesh edge loops.
"""
import sys
from pathlib import Path
sys.path.insert(1,str(Path(__file__).resolve().parents[1]))
from space import channels, edges_used, new_geometry, close_site
from workshop import *

def shell(o):
    m=o.data
    use=edges_used(m)
    edge=column(m.edges,'vertices',2,np.int32)
    rim=edge[use==1]
    if not len(rim):return
    p,c,idx,start,smooth=channels(m)
    label=np.arange(len(p),dtype=np.int32)
    for i in range(64):
        a,b=label[edge[:,0]],label[edge[:,1]]
        if np.array_equal(a,b):break
        np.minimum.at(label,np.maximum(a,b),np.minimum(a,b))
        label=label[label]
    active=np.isin(label,np.unique(label[rim]))
    old=np.flatnonzero(active)
    # Original open chips have all their vertices on the perimeter. None
    # belongs to the existing, fully closed cliff or landmark masses.
    assert len(old)==len(rim)
    roots,part=np.unique(label[old],return_inverse=True)
    part=part.ravel()
    count=len(roots)
    loc=p[old]
    centroid=np.zeros((count,3),np.float64)
    np.add.at(centroid,part,loc)
    centroid/=np.bincount(part)[:,None]
    normals=column(m.vertices,'normal',3)[old].astype(np.float64)
    # Orient the short return into the supporting mass.
    sign=np.where((normals*(loc-np.array(eye))).sum(axis=1)<0,-1,1)
    inward=np.zeros_like(centroid)
    np.add.at(inward,part,normals*sign[:,None])
    mag=np.linalg.norm(inward,axis=1)
    inward[mag<.0001]=(0,0,-1)
    inward/=np.linalg.norm(inward,axis=1)[:,None]
    scale=np.zeros(count)
    np.maximum.at(scale,part,np.linalg.norm(loc-centroid[part],axis=1))
    depth=np.clip(.065*scale,.0015,.32)
    q=centroid[part]+.938*(loc-centroid[part])+inward[part]*depth[part,None]
    back=c[old].copy()
    back[:,:3]*=(.59,.62,.68)
    ind=np.full(len(p),-1,dtype=np.int32)
    ind[old]=np.arange(len(old))+len(p)
    mask=active[idx[start]]
    lengths=np.diff(np.r_[start,len(idx)])[mask]
    underside=ind[idx[active[idx]]][::-1]
    assert len(underside)==lengths.sum()
    seams=np.column_stack((rim,ind[rim[:,::-1]]))
    starts=np.r_[start,len(idx)+np.cumsum(np.r_[0,lengths[::-1]])[:-1],len(idx)+len(underside)+np.arange(len(rim))*4]
    new_geometry(o,np.vstack((p,q)),np.vstack((c,back)),np.r_[idx,underside,seams.ravel()],starts,
                 np.r_[smooth,smooth[mask][::-1],np.zeros(len(rim),dtype=bool)])
    o['A01 | closed chips']=count

def seal():
    for k,o in groups.items():
        if k in ('01','07'):
            old=column(o.data.vertices,'co',3)
            close_site(scene,o,1)
            if k=='01':
                # Keep the original radius and coordinates right up to the rim.
                p=column(o.data.vertices,'co',3)
                center=np.asarray(eye)
                p[:]=center+(p-center)*3160/np.linalg.norm(p-center,axis=1)[:,None]
                p[:len(old)]=old
                o.data.vertices.foreach_set('co',p.ravel())
                o.data.update()
        else:shell(o)
        if not np.all(edges_used(o.data)==2):
            raise ValueError('unclosed geometry '+k)
