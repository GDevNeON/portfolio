"""Sample upper surfaces of the particular step used in each shot."""
import bpy,sys,json
import numpy as np
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from export_space import column
args=sys.argv[sys.argv.index('--')+1:]
work,base=map(Path,args[:2])
for id in args[2:]:
    keys={'A04':['12 • Quay'],'A05':['32 • Meadow','66 | Drifts'],'A06':['09 | Moor | lee slope','10 | Last step | cut bank'],
          'A07':['06 | The promenade | lower balcony','04 | Meridian | broad ring'],
          'A08':['05 | Quartz garden | fractured','05 | Riverside','07 | Foothills | ascending'],
          'A09':['13 | East wall | grassy','13 | Lane | lit grass','13 | Road | uncut'],
          'A01':['10 • Palace road','16 • Court']}[id]
    path=base/('A01' if id=='A01' else 'Sources')/(id+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(path.resolve()),load_ui=False,use_scripts=False)
    sc=bpy.context.scene
    cam=sc.camera
    frame=cam.data.view_frame(scene=sc)
    fx,fy=np.max([(p.x/-p.z,p.y/-p.z) for p in frame],0)
    w,h=sc.render.resolution_x,sc.render.resolution_y
    rng=np.random.default_rng(482+int(id[-1]))
    levels=[]
    for o in sc.objects:
        if not o.name.startswith(tuple(keys)):continue
        m=o.data;m.calc_loop_triangles()
        mat=np.array(o.matrix_world)
        points=column(m.vertices,'co',3)@mat[:3,:3].T+mat[:3,3]
        t=points[column(m.loop_triangles,'vertices',3,np.int32)]
        n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
        sizes=np.linalg.norm(n,axis=1)
        up=np.abs(n[:,2])>sizes*.70
        if not np.any(up):continue
        area=sizes[up]
        chosen=rng.choice(np.flatnonzero(up),120000,p=area/area.sum())
        xyz=np.einsum('ijk,ij->ik',t[chosen],rng.dirichlet([1,1,1],len(chosen)))
        inv=np.array(cam.matrix_world.inverted())
        view=xyz@inv[:3,:3].T+inv[:3,3]
        u=((.5-view[:,0]/view[:,2]/(2*fx))*w).astype(int)
        v=((.5+view[:,1]/view[:,2]/(2*fy))*h).astype(int)
        ok=(u>=2)&(u<w-2)&(v>=2)&(v<h-2)&(view[:,2]<-.2)
        if id=='A04':ok&=(v>=1727)&(v<1880)&(abs(u-575)>65)&(xyz[:,2]>-.08)
        if id=='A01':ok&=(v>h*.55)&(u>w*.30)&(u<w*.89)
        if id=='A06':ok&=(np.abs(u-w*.48)>w*.057)
        if id=='A08':ok&=(v<h*.865)
        if id=='A09':ok&=(u<w*.83)
        levels.append(np.column_stack([u,v,view,xyz])[ok])
        print(id,o.name,int(ok.sum()),flush=True)
    table=np.vstack(levels)
    table=table[np.argsort(-table[:,4])]
    _,ii=np.unique(table[:,1]*w+table[:,0],return_index=True)
    print(id,'pixels',len(ii),flush=True)
    np.save(work/id/'support.npy',table[ii])
