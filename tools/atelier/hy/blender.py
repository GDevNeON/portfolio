"""Fit WorldMirror's 3D field to the intact A01 Atelier solids, then render and verify."""
import json,sys,hashlib,gc,time
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from export_space import write,column
sys.path.insert(0,str(Path(__file__).resolve().parent))
args=sys.argv[sys.argv.index('--')+1:]
work,out=map(lambda x:Path(x).resolve(),args[:2])
out.mkdir(exist_ok=True,parents=True)
def digest(file):
    with file.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def read(p):return json.loads(p.read_bytes())

def deformation(work,layout):
    fields=[]
    for level in layout['levels']:
        path=work/level['file']
        assert digest(path)==level['sha256']
        fields.append((np.asarray(level['origin']),level['step'],np.load(path)))
    def smooth(a):
        a=np.clip(a,0,1)
        return a*a*(3-2*a)
    def interpolate(points):
        y=points[:,1].astype(float)
        p=smooth((y-157)/78)
        q=smooth((y-500)/214)
        result=np.zeros(points.shape,dtype=float)
        for (origin,step,field),weight in zip(fields,(1-p,p*(1-q),q)):
            t=(points-origin)/step
            bound=np.asarray(field.shape[:3])-1
            use=(weight>0)&((t>=0)&(t<bound)).all(1)
            if not use.any():continue
            t=t[use]
            index=t.astype('i4')
            a=t-index
            local=np.zeros_like(t)
            for corner in np.ndindex((2,2,2)):
                w=np.where(corner,a,1-a).prod(1)
                local+=field[tuple((index+corner).T)]*w[:,None]
            result[use]+=local*weight[use,None]
        return result
    return interpolate

def paint(cam,tag,xyz,m,key,data):
    # Local palette hints on matched vertices. The hidden sides retain their own
    # solid colours and materials. No image nodes or camera mapping in the scene.
    ink=column(tag.data,'color',4)
    c=ink[:,:3]
    if key in ('01','02'):
        c[:]*=[1.20,.99,1.04]
        if key=='01':
            rays=xyz-np.array(cam.location)
            heights=rays[:,2]/np.linalg.norm(rays,axis=1)
            dusk=np.clip((heights-.025)/.125,0.,1.)
            c[:]*=1.-dusk[:,None]*[.72,.76,.38]
            for u,v in [(482,28),(1062,67),(1417,34)]:
                aim=cam.matrix_world.to_3x3()@Vector(((u-960)/1240,(238-v)/1240,-1))
                cosine=(rays@np.array(aim.normalized()))/np.linalg.norm(rays,axis=1)
                c[:]+=np.exp((cosine-1)*213)[:,None]*[1.48,.76,.62]
    elif key not in ('20','24','31'):
        x,y,z=((xyz-np.array(cam.location))@np.array(cam.matrix_world.to_3x3())).T
        d=np.maximum(.01,-z)
        u=np.floor(960+1240*x/d).astype(int)
        v=np.floor(238-1240*y/d).astype(int)
        ii=np.where((u>=448)&(u<1920)&(v>=0)&(v<476)&(-z>2))[0]
        idx=v[ii],u[ii]
        ok=(data['bands'][idx]==key)&(np.abs(d[ii]-data['seen'][idx])<.028*d[ii])
        ii=ii[ok]
        if tag.domain=='CORNER':
            first=column(m.loops,'vertex_index',1,np.int32).ravel()
            ii=np.where(np.isin(first,ii))[0]
            vert=first[ii]
        else:
            assert tag.domain=='POINT'
            vert=ii
        idx=v[vert],u[vert]
        if key in ('05','06','06b','04','34','25','29'):
            c[:]*=[1.09,.96,.98]
            c[:]+=np.clip(.19*(c[:,2]-c[:,0]),0,.21)[:,None]*[.69,.29,.51]
        if key in ('13','14','15','22','27','28','12','21'):
            c[:]*=[1.36,1.20,1.13]
        if key in ('08','09','10'):
            c[:]*=[1.15,1.10,1.01]
        t=.33+.32*data['certainty'][idx]
        c[ii]+=(data['colour'][idx]-c[ii])*t[:,None]
        # Palette response per material. Rebalance the pearl haze, quartz shadows,
        # dark garden and warm side of the tower after the first Cycles proof.
        gains={'03':(1.44,1.28,1.47),'04':(.99,.89,.72),'05':(1.17,.97,1.04),
               '06':(.80,.71,.51),'06b':(1.08,.91,.99),'07':(.62,.83,.77),
               '08':(.96,1.10,.97),'09':(1.27,1.26,1.25),'10':(1.11,1.22,.74),
               '11':(.89,.83,.68),'12':(1.44,1.4,1.65),'13':(1.02,.93,.83),
               '14':(1.39,1.28,1.15),'15':(1.82,1.61,1.02),'16':(.70,.68,.54),
               '18':(.93,.78,.90),'19':(1.16,1,.86),'21':(.64,.75,.85),
               '22':(1.57,1.44,1.17),'23':(.8,.67,.58),'25':(.47,.53,.44),
               '27':(1.14,1.12,1.09),'28':(1.49,1.2,.76),'34':(.97,.83,.89)}
        c[:]*=gains.get(key,(1.,1.,1.))
        if key in ('05','06b','14','15','18','19','28','07','10','16'):
            lum=c@np.array([.27,.62,.11])
            c[:]*=np.clip((lum/.20)**.15,.63,1.28)[:,None]
        if key=='09':
            c[:]+=np.maximum(0,.21-c)*.19
        if key=='10':
            grass=(c[:,0]>c[:,2]*1.65)&(c[:,1]>c[:,2]*1.47)
            c[grass]*=[1.12,1.14,.56]
        if key in ('05','06b'):
            rays=xyz-np.array(cam.location)
            rim=np.clip((rays[:,2]/np.maximum(1.,rays[:,1])-.043)*7.,0.,1.)
            if tag.domain=='CORNER':rim=rim[first]
            c[:]+=rim[:,None]*[.056,.012,.026]
    tag.data.foreach_set('color',ink.ravel())

def repair_chips(bm,ids,volume):
    # Ten inherited, irregular little stones have twisted caps. Reversing their
    # loops selects the other diagonal and still leaves a negative volume. Rebuild
    # only these chips from the convex envelope of their own vertices.
    import bmesh
    bm.verts.ensure_lookup_table()
    clusters=[[bm.verts[i] for i in np.flatnonzero(ids==key)] for key in np.where(volume<0)[0]]
    for old in clusters:
        assert len(old)<=40,len(old)
        tmp=bmesh.new()
        links={tmp.verts.new(v.co):v for v in old}
        bmesh.ops.convex_hull(tmp,input=list(tmp.verts),use_existing_faces=False)
        faces=[[links[p] for p in f.verts] for f in tmp.faces]
        tmp.free()
        assert len(faces)>=4
        for f in {f for v in old for f in v.link_faces}:bm.faces.remove(f)
        for e in {e for v in old for e in v.link_edges}:bm.edges.remove(e)
        rebuilt=[bm.faces.new(f) for f in faces]
        bmesh.ops.recalc_face_normals(bm,faces=rebuilt)
        for v in old:
            if not v.link_faces:bm.verts.remove(v)

def orient(m,stage=0):
    # Each connected island is already closed and consistently wound. Reverse only
    # islands with negative signed volume. Use local origins for very small solids.
    import bmesh
    m.calc_loop_triangles()
    pts=column(m.vertices,'co',3).astype(float)
    tri=column(m.loop_triangles,'vertices',3,np.int32)
    first=column(m.loops,'vertex_index',1,np.int32).ravel()
    start=column(m.polygons,'loop_start',1,np.int32).ravel()
    x,y=column(m.edges,'vertices',2,np.int32).T
    ids=np.arange(len(pts),dtype=np.int32)
    for _ in range(80):
        a,b=ids[x],ids[y]
        if np.array_equal(a,b):break
        np.minimum.at(ids,np.maximum(a,b),np.minimum(a,b))
        ids=ids[ids]
    else:raise RuntimeError('Island identification failed '+m.name)
    a,b,c=(pts-pts[ids])[tri.T]
    det=np.einsum('ij,ij->i',a,np.cross(b,c))
    volume=np.bincount(ids[tri[:,0]],weights=det,minlength=len(pts))
    flip=volume[ids[first[start]]]<0.
    if flip.any():
        bm=bmesh.new()
        bm.from_mesh(m)
        if stage==0:
            bmesh.ops.reverse_faces(bm,faces=[f for f in bm.faces if flip[f.index]])
        elif stage==1:
            print('Repair folded stones',m.name,int((volume<0).sum()),flush=True)
            repair_chips(bm,ids,volume)
        else:
            raise ValueError('Negative volume after repair '+m.name)
        bm.to_mesh(m)
        bm.free()
        m.update()
        orient(m,stage+1)
    return int((volume<0).sum())

def build():
    layout=read(work/'assembly.json')
    source=out.parent/'A01/A01.blend'
    assert digest(source)==layout['sourceBlend']
    for key in ('landmarks','palette'):
        assert digest(work/(key+'.npz'))==layout[key]
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
    sc=bpy.context.scene
    assert not any('flag' in o.name.lower() for o in sc.objects)
    import solids
    details=solids.add_details(work)
    shifted=[]
    flipped=0
    field=deformation(work,layout)
    with np.load(work/'palette.npz') as pack:
        data=dict(pack)
    for ob in list(sc.objects):
        if ob.type!='MESH' or ob.hide_render or ob.name.startswith('Atmosphere |'):continue
        assert ob.matrix_world.is_identity,ob.name
        m=ob.data
        key=ob.name.removeprefix('Relief | ').split(' ')[0]
        xyz=column(m.vertices,'co',3)
        if not ob.name.startswith('SM_HY |'):
            paint(sc.camera,m.color_attributes[0],xyz,m,key,data)
        if key not in ('01','02','24','31'):
            move=field(xyz)
            delta=np.linalg.norm(move,axis=1).astype('f4')
            assert np.isfinite(delta).all()
            m.vertices.foreach_set('co',(xyz+move).astype('f4').ravel())
            attr=m.attributes.new(name='HY shift',type='FLOAT',domain='POINT')
            attr.data.foreach_set('value',delta)
            shifted.append(dict(name=ob.name,count=int((delta>.001).sum()),vertices=len(delta),
                                median=float(np.median(delta)),maximum=float(delta.max())))
        m.update()
        flipped+=orient(m)
    del data,field
    print('Oriented',flipped,'solid components',flush=True)
    print('Moved',sum(obj['count'] for obj in shifted),'vertices',flush=True)
    sc.name='A01 | HY-World | Golden valley'
    sc['Reconstruction']='HY-World 2.0 | WorldMirror field and solid Atelier geometry'
    sc['Input SHA-256']=layout['input']
    sc['Weights SHA-256']=layout['checkpoint']
    sc['Base SHA-256']=layout['sourceBlend']
    sc['Coverage']='One illustration. Modelled backs. HY shift records the 3D displacement in scene units.'
    sc.render.engine='CYCLES'
    sc.render.resolution_x=1920
    sc.render.resolution_y=476
    sc.render.resolution_percentage=100
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGB'
    sc.render.filepath='//A01.png'
    sc.render.compositor_device='CPU'
    sc.cycles.samples=14
    sc.cycles.use_denoising=True
    sc.cycles.denoising_use_gpu=False
    sc.cycles.use_auto_tile=False
    sc.cycles.adaptive_threshold=.016
    lamp=bpy.data.lights.new('HY | Amber ridge','SUN')
    lamp.angle=.17
    lamp.energy=1.28
    lamp.color=(1.,.64,.51)
    sun=bpy.data.objects.new(lamp.name,lamp)
    sc.collection.objects.link(sun)
    sun.location=(-50,355,107)
    sun.rotation_euler=Vector((.32,-.84,-.36)).to_track_quat('-Z','Y').to_euler()
    sc.view_settings.exposure=.45
    for n in sc.compositing_node_group.nodes:
        if n.bl_idname=='CompositorNodeHueSat':
            n.inputs['Saturation'].default_value=1.11
        if n.bl_idname=='CompositorNodeGlare':
            n.inputs['Threshold'].default_value=1.08
            n.inputs['Strength'].default_value=.235
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.region_3d.view_perspective='CAMERA'
                view.clip_end=5000
                view.overlay.show_overlays=False
                view.shading.type='SOLID'
                view.shading.light='FLAT'
                view.shading.color_type='VERTEX'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'A01.blend'),compress=True)
    write(out,'A01',('front','offset'))
    sc=bpy.context.scene
    meta=read(out/'A01.mesh.json')
    assert all(n.type!='TEX_IMAGE' for mat in bpy.data.materials if mat.node_tree for n in mat.node_tree.nodes)
    assert all(n.type!='IMAGE' for n in sc.compositing_node_group.nodes)
    assert digest(out/'A01.blend')==meta['blendHash']
    assert digest(out/'A01.mesh')==meta['geometryHash']
    items=[]
    eyes=np.array([v['eye'] for v in meta['cameras'].values()])
    near=max(v['near']*(1+v['right']**2+v['top']**2)**.5 for v in meta['cameras'].values())
    clearance=1e6
    for row in meta['objects']:
        ob=sc.objects[row['name']]
        m=ob.data
        pts=column(m.vertices,'co',3)
        ix=column(m.loops,'edge_index',1,np.int32).ravel()
        first=column(m.loops,'vertex_index',1,np.int32).ravel()
        edges=column(m.edges,'vertices',2,np.int32)
        count=np.bincount(ix,minlength=len(edges))
        wind=np.bincount(ix,weights=np.where(edges[ix,0]==first,1,-1))
        bad=0
        m.calc_loop_triangles()
        tris=column(m.loop_triangles,'vertices',3,np.int32)
        for batch in np.array_split(tris,12):
            if len(batch)==0:continue
            tri=pts[batch].astype('f8')
            det=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
            bad+=int(np.count_nonzero(np.linalg.norm(det,axis=1)==0))
            delta=np.maximum(0,np.maximum(tri.min(1)-eyes.max(0),eyes.min(0)-tri.max(1)))
            clearance=min(clearance,float(np.linalg.norm(delta,axis=1).min())-near)
        record=dict(name=ob.name,triangles=len(tris),boundary=int((count==1).sum()),
            nonManifold=int((count>2).sum()),collapsed=bad,winding=int(((wind!=0)&(count==2)).sum()),
            parts=ob.get('Closed parts',0))
        assert not (bad or record['boundary'] or record['winding'] or record['nonManifold']),record
        items.append(record)
    assert clearance>0
    verify=dict(scene='A01',model=sc['Reconstruction'],meshSha256=meta['geometryHash'],editionSha256=meta['blendHash'],
        source=layout['input'],checkpoint=layout['checkpoint'],objects=items,clearanceLowerBound=clearance,
        oriented=flipped,template=layout['sourceBlend'],detailGroups=details,shifted=shifted,
        triangles=sum(v['triangles'] for v in items))
    (out/'verified.json').write_text(json.dumps(verify,indent=2))
    print('Reopened and checked',verify['triangles'],'triangles',clearance,'clearance',flush=True)
    return sc

def render(sc):
    pref=bpy.context.preferences.addons['cycles'].preferences
    pref.compute_device_type='CUDA'
    pref.refresh_devices()
    for device in pref.devices:device.use=device.type=='CUDA'
    sc.cycles.device='GPU' if any(d.use for d in pref.devices) else 'CPU'
    sc.render.threads_mode='FIXED'
    sc.render.threads=6
    sc.render.use_persistent_data=True
    front=sc.camera
    other=sc.objects['Inspection | offset']
    shots=[]
    for suffix,cam,scale,samples in [('',front,1,14),('-offset',other,1,9),('-2x',front,2,10)]:
        sc.camera=cam
        filename='A01'+suffix+'.png'
        sc.render.filepath=str(out/filename)
        sc.render.resolution_x=1920*scale
        sc.render.resolution_y=476*scale
        sc.cycles.samples=samples
        start=time.perf_counter()
        try:bpy.ops.render.render(write_still=True)
        except RuntimeError:
            if sc.cycles.device=='CPU':raise
            sc.render.use_persistent_data=False
            sc.cycles.device='CPU'
            bpy.ops.render.render(write_still=True)
        shots.append(dict(file=filename,camera=cam.name,samples=samples,device=sc.cycles.device,
                          seconds=round(time.perf_counter()-start,2),sha256=digest(out/filename)))
        (out/'renders.json').write_text(json.dumps(shots,indent=2))
        print(shots[-1],flush=True)
    sc.camera=front
if '--render' in args:
    bpy.ops.wm.open_mainfile(filepath=str(out/'A01.blend'),load_ui=False,use_scripts=False)
    render(bpy.context.scene)
else:
    build()
    gc.collect()
    if '--mesh' not in args:render(bpy.context.scene)
