"""Conforming edge splits on large props before pigment sampling."""
import numpy as np

def refine(p,tri,c,project):
    tri=tri.astype(np.int64)
    for _ in range(7):
        u,v,d=project(p)
        xy=np.stack([u,v],1)
        a=tri
        b=np.roll(a,-1,axis=1)
        limits=np.sum((xy[a]-xy[b])**2,axis=2)
        visible=(np.minimum(u[a],u[b])<630)&(np.maximum(u[a],u[b])>-30)&(np.minimum(v[a],v[b])<1230)&(np.maximum(v[a],v[b])>-30)
        split=(limits>4.5**2)&visible
        if not split.any():break
        n=len(p)
        keys,inv=np.unique((np.minimum(a,b)*n+np.maximum(a,b))[split],return_inverse=True)
        mid=np.full(tri.shape,-1,np.int64)
        mid[split]=n+inv
        i,j=keys//n,keys%n
        p=np.vstack((p,.5*(p[i]+p[j])))
        c=np.vstack((c,.5*(c[i]+c[j])))
        counts=split.sum(1)
        result=[tri[counts==0]]
        for ns in (1,2,3):
            which=counts==ns
            if not which.any():continue
            bits=split[which]
            start=np.argmax(bits if ns!=2 else ~bits,axis=1)
            order=(start[:,None]+np.arange(3))%3
            a,b,d=np.take_along_axis(tri[which],order,axis=1).T
            x,y,z=np.take_along_axis(mid[which],order,axis=1).T
            if ns==1: faces=[(a,x,d),(x,b,d)]
            elif ns==2: faces=[(a,b,y),(y,z,a),(z,y,d)]
            else:faces=[(a,x,z),(b,y,x),(d,z,y),(x,y,z)]
            result.extend(np.stack(face,axis=1) for face in faces)
        tri=np.vstack(result)
    return p,tri,c
