"""Refine actual Atelier geometry, embed visible pigments and add Mira-placed details."""
from pathlib import Path
import bpy,bmesh,numpy as np,sys,json,hashlib,time,gc
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from export_space import column,write,geometry

args=sys.argv[sys.argv.index('--')+1:]
work,base=map(lambda p:Path(p).resolve(),args[:2])
def sha(p):
    with p.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()

def detail(sc,id,fit,group):
    record=json.loads((fit/'placement.json').read_text())
    assert len(record['contacts'])==len(record['patches'])
    landed=[]
    if id=='A03':
        terrain=next(o for o in sc.objects if o.name.startswith('07 '))
        bvh=BVHTree.FromObject(terrain,bpy.context.evaluated_depsgraph_get())
    mat=bpy.data.materials.new('Mira | '+id+' | highlights')
    mat.use_nodes=True
    t=mat.node_tree
    t.nodes.clear()
    ink=t.nodes.new('ShaderNodeVertexColor');ink.layer_name='Pigment';ink.location=(-420,0)
    e=t.nodes.new('ShaderNodeEmission');e.location=(-170,0)
    shader=t.nodes.new('ShaderNodeBsdfPrincipled');shader.location=(-180,-170)
    shader.inputs['Roughness'].default_value=.78
    mix=t.nodes.new('ShaderNodeMixShader');mix.inputs[0].default_value=.12
    out=t.nodes.new('ShaderNodeOutputMaterial');out.location=(250,0)
    for node in [e,shader]:t.links.new(ink.outputs[0],node.inputs[0])
    t.links.new(e.outputs[0],mix.inputs[1]);t.links.new(shader.outputs[0],mix.inputs[2]);t.links.new(mix.outputs[0],out.inputs[0])
    for i,patch in enumerate(record['patches']):
        with np.load(fit/f'wind{i}.npz') as a:
            p,tri,col,counts=a['p'],a['faces'],a['ink'],a['counts']
        if id=='A03':
            kind='Bent oats' if i<12 else 'Bell heather'
            keep=np.zeros(len(p),bool)
            start=0
            for count in counts:
                stem=p[start:start+count]
                x,y=stem[:count//4,:2].mean(axis=0)
                hit=bvh.ray_cast(Vector((x,y,1)),Vector((0,0,-1)),1.36)[0]
                if hit is not None:
                    stem[:,2]+=hit.z-.007
                    keep[start:start+count]=True
                start+=count
            tri=(np.cumsum(keep)-1)[tri[keep[tri].all(axis=1)]]
            p=p[keep];col=col[keep]
            if not len(p):continue
        else:
            kind=patch['name']
        name=f'Mira | {kind} | {i+1:02d}'
        m=bpy.data.meshes.new(name)
        m.from_pydata(p.tolist(),[],tri.tolist())
        m.update()
        ca=m.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        ca.data.foreach_set('color',np.column_stack([col,np.ones(len(p))]).astype('f4').ravel())
        m.materials.append(mat)
        obj=bpy.data.objects.new(name,m)
        group.objects.link(obj)
        obj['Mira support']=f'object_{i:03}'
        landed.append(dict(name=name,vertices=len(p),triangles=len(tri)))
    assert landed
    sc['Mira commit']=record['revision']
    return landed

def refine(sc,id,fit,source):
    cam=sc.camera
    w,h=source['size']
    view=np.array(cam.matrix_world.inverted())
    xmin,ymin=np.min([[v.x/-v.z,v.y/-v.z] for v in cam.data.view_frame(scene=sc)],axis=0)
    img=np.load(fit/'pigment.npy')
    assert img.shape==(h,w,3)
    fields={'A03':['07 ','08 ','03 ','04 ','05 ','09 '],
            'A04':['12 ','13 ','14 ','02 ','03 ','04 ','11 '],
            'A05':['12 ','13 ','14 ','20 ','22 ','32 ','26 '],
            'A06':['02 | Port','02 | Starboard','06 | Jaw','04 | Basalt','08 | Moor'],
            'A07':['04 | Meridian','05 | Below','06 | The promenade','12 | South'],
            'A08':['03 | Broken','05 | Quartz','05 | Outfall','05 | Gallery'],
            'A09':['05 | Great','11 | Return','12 | Lane','13 | East wall'],
            'A01':['10 ','13 ','14 ','15 ','22 ','27 ','28 ','34 ']}[id]
    budget=235000
    visibility=np.full((h,w),np.inf,dtype='f4')
    layers=[]
    refined=[]
    for o in list(sc.objects):
        if o.type!='MESH' or o.hide_render or o.name.startswith('Atmosphere |'):continue
        m=o.data
        if o.name.startswith(tuple(fields)) and 150<len(m.vertices)<58000 and len(m.edges)<budget:
            bm=bmesh.new();bm.from_mesh(m)
            old=len(bm.verts)
            bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='FIXED',ngon_method='EAR_CLIP')
            bmesh.ops.subdivide_edges(bm,edges=list(bm.edges),cuts=1,use_grid_fill=True,smooth=0)
            bm.to_mesh(m);bm.free();m.update()
            budget-=len(m.vertices)-old
            refined.append([o.name,old,len(m.vertices)])
        # Split affected polygons only. Discard exact zero-area pieces.
        for attempt in range(2):
            m.calc_loop_triangles()
            xyz=column(m.vertices,'co',3)
            idx=column(m.loop_triangles,'vertices',3,np.int32)
            v=xyz[idx].astype(float)
            flat=~np.any(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)
            if not flat.any():break
            faces={m.loop_triangles[int(i)].polygon_index for i in np.flatnonzero(flat)}
            bm=bmesh.new();bm.from_mesh(m);bm.faces.ensure_lookup_table()
            bad=[bm.faces[i] for i in faces]
            pieces=[f for f in bad if len(f.verts)==3]
            bmesh.ops.triangulate(bm,faces=[f for f in bad if len(f.verts)>3])
            bmesh.ops.delete(bm,geom=pieces,context='FACES')
            bm.to_mesh(m);bm.free();m.update()
        edges=column(m.edges,'vertices',2,np.int32)
        ix=column(m.loops,'edge_index',1,np.int32).ravel()
        first=column(m.loops,'vertex_index',1,np.int32).ravel()
        wind=np.bincount(ix,weights=np.where(edges[ix,0]==first,1,-1))
        if np.any((np.bincount(ix)==2)&(wind!=0)):
            bm=bmesh.new();bm.from_mesh(m)
            bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
            bm.to_mesh(m);bm.free();m.update()
        xyz=column(m.vertices,'co',3)
        v=view@np.array(o.matrix_world)
        eye=xyz@v[:3,:3].T+v[:3,3]
        d=-eye[:,2]
        # Behind-camera vertices on the sky vault never receive pigment.
        # Keep them out of the int32 projection even for very large worlds.
        depth=np.where(d>0,d,np.inf)
        x=np.clip((.5-.5*eye[:,0]/(xmin*depth))*w,-1,w).astype('i4')
        y=np.clip((.5+.5*eye[:,1]/(ymin*depth))*h,-1,h).astype('i4')
        valid=(x>=0)&(x<w)&(y>=0)&(y<h)&(d>0)
        if id=='A08':valid &= (y<h*.89)
        if id=='A09':valid &= ~((y>h*.93)&(x>w*.85))
        if id=='A01':valid &= ~((x<w*.25)|(y<h*.21))
        transparent=any(n.type=='BSDF_TRANSPARENT' for n in m.materials[0].node_tree.nodes)
        if not transparent:np.minimum.at(visibility,(y[valid],x[valid]),d[valid])
        layers.append((o,x.clip(0,w-1),y.clip(0,h-1),d,valid,transparent))
    for k in range(2):
        for axis in (0,1):
            visibility=np.minimum(visibility,np.minimum(np.roll(visibility,1,axis),np.roll(visibility,-1,axis)))
    assert refined,(id,'no source objects selected')
    samples=0
    for o,x,y,d,valid,transparent in layers:
        m=o.data
        attr=m.color_attributes[0]
        if attr.domain=='CORNER':
            idx=column(m.loops,'vertex_index',1,np.int32).ravel()
            x,y,d,valid=x[idx],y[idx],d[idx],valid[idx]
        base=column(attr.data,'color',4)
        target=img[y,x]
        err=np.abs(base[:,:3]**.5-target**.5).mean(axis=1)
        mask=valid&(d<=visibility[y,x]*1.015)&(err<.32)
        # Do not copy the silhouette of the guardian or the white tower onto
        # the disoccluded sky. Retain the sculpted vault's native pigment.
        if id in ('A06','A09') and o.name.startswith('01 |'):
            mask[:]=False
        weight={'A01':.31,'A03':.62,'A04':.54,'A05':.48,'A06':.52,'A07':.56,'A08':.46,'A09':.54}[id]
        if transparent or o.get('Atmosphere'):weight*=.38
        if o.name.startswith('Relief |'):weight*=.6
        alpha=(weight*mask*np.clip(1.55-3*err,.22,1))[:,None]
        base[:,:3]=base[:,:3]*(1-alpha)+target*alpha
        attr.data.foreach_set('color',base.ravel())
        o['Baked samples']=int(mask.sum())
        samples+=int(mask.sum())
    return samples,refined

def build(id):
    folder=work/id
    fit=work.parent/'Mira-A03' if id=='A03' else folder
    out=base/(id+'-Mira');out.mkdir(exist_ok=True)
    source=json.loads((folder/'source.json').read_text())
    path=base/('A01' if id=='A01' else 'Sources')/(id+'.blend')
    assert sha(path)==source['sourceHash']
    if id=='A01':
        assert source['sourceHash']=='57569c24f114eb79338046fc6044f114e1995bed3e9808f74b3f841cd58cae63'
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    sc=bpy.context.scene
    sc.render.resolution_percentage=100
    samples,refined=refine(sc,id,fit,source)
    carvings=[]
    if id=='A01':
        from mira.series.valley import finish
        carvings=finish(sc)
    group=bpy.data.collections.new(id+' | Mira | terrain details')
    sc.collection.children.link(group)
    placed=detail(sc,id,fit,group)
    if id in ('A05','A06','A08','A09'):
        from mira.series.margins import dress
        carvings.append(dress(sc,id,group))
    sc['Atelier source']=source['sourceHash']
    sc['Pigment samples']=samples
    sc.render.filepath='//'+id+'.png'
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGB'
    sc.render.use_border=False
    sc.cycles.samples=16
    sc.cycles.use_denoising=True
    sc.cycles.denoising_use_gpu=False
    sc.render.engine='CYCLES'
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                area.spaces.active.region_3d.view_perspective='CAMERA'
                area.spaces.active.overlay.show_overlays=False
                shade=area.spaces.active.shading
                shade.type='SOLID';shade.light='FLAT';shade.color_type='VERTEX'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(id+'.blend')),compress=True)
    write(out,id,('front','offset'))
    sc=bpy.context.scene
    desc=json.loads((out/(id+'.mesh.json')).read_text())
    assert all(n.type!='TEX_IMAGE' for m in bpy.data.materials if m.node_tree for n in m.node_tree.nodes)
    assert all(n.type!='IMAGE' for n in sc.compositing_node_group.nodes)
    rail=np.array([c['eye'] for c in desc['cameras'].values()])
    near=max(c['near']*(1+c['top']**2+c['right']**2)**.5 for c in desc['cameras'].values())
    clear=1e8;items=[]
    for row in desc['objects']:
        ob=sc.objects[row['name']]
        m=ob.data
        pts,ink,tri=geometry(ob)
        assert np.isfinite(pts).all() and len(tri)
        edges=column(m.edges,'vertices',2,np.int32)
        ix=column(m.loops,'edge_index',1,np.int32).ravel()
        first=column(m.loops,'vertex_index',1,np.int32).ravel()
        uses=np.bincount(ix,minlength=len(edges))
        wind=np.bincount(ix,weights=np.where(edges[ix,0]==first,1,-1))
        v=pts[tri].astype(float)
        area=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)
        delta=np.maximum(0,np.maximum(v.min(1)-rail.max(0),rail.min(0)-v.max(1)))
        clear=min(clear,float(np.linalg.norm(delta,axis=1).min())-near)
        info=dict(name=ob.name,triangles=len(tri),boundary=int((uses==1).sum()),nonManifold=int((uses>2).sum()),winding=int(((wind!=0)&(uses==2)).sum()),collapsed=int((area==0).sum()))
        if ob.name.startswith('Mira |'):assert not any(info[k] for k in ['boundary','nonManifold','winding','collapsed']),info
        items.append(info)
    report=dict(scene=id,source=source['sourceHash'],miraRevision=sc['Mira commit'],meshSha256=desc['geometryHash'],
        editionSha256=desc['blendHash'],triangles=sum(o['triangles'] for o in items),objects=items,clearanceLowerBound=clear,
        pigmentSamples=samples,subdivision=refined,additions=placed,carvings=carvings)
    (out/'verified.json').write_text(json.dumps(report,indent=2))
    print('CHECKED',id,report['triangles'],clear,len(placed),len(refined),samples,flush=True)
    assert not any(item['collapsed'] for item in items),'Check collapsed faces'
    if id=='A01':
        assert all(not (v['boundary'] or v['winding'] or v['nonManifold']) for v in items),'Check valley shells'
    assert clear>0,'Check camera clearance'
    return sc,out

def render(sc,out,id):
    front=sc.camera
    offset=sc.objects['Inspection | offset']
    w,h=sc.render.resolution_x,sc.render.resolution_y
    sc.render.threads_mode='FIXED';sc.render.threads=6
    sc.render.use_persistent_data=True
    sc.render.compositor_device='CPU'
    sc.cycles.device='CPU'
    pref=bpy.context.preferences.addons['cycles'].preferences
    pref.compute_device_type='CUDA';pref.refresh_devices()
    if any(d.type=='CUDA' for d in pref.devices):
        for d in pref.devices:d.use=d.type=='CUDA'
        sc.cycles.device='GPU'
    sc.cycles.use_auto_tile=False
    sc.cycles.adaptive_min_samples=3
    sc.cycles.adaptive_threshold=.035
    sc.cycles.volume_max_steps=32
    sc.cycles.volume_step_rate=1.6
    sc.cycles.max_bounces=4
    renders=[]
    counts=(14,9,10) if id=='A01' else (9,5,5)
    for (tag,cam,res),samples in zip([('',front,1),('-offset',offset,1),('-2x',front,2)],counts):
        t=time.perf_counter()
        sc.camera=cam
        sc.render.filepath=str(out/(id+tag+'.png'))
        sc.render.resolution_x=w*res;sc.render.resolution_y=h*res
        sc.cycles.samples=samples
        try:bpy.ops.render.render(write_still=True)
        except RuntimeError:
            if sc.cycles.device=='CPU':raise
            sc.render.use_persistent_data=False
            sc.cycles.device='CPU'
            bpy.ops.render.render(write_still=True)
        renders.append(dict(file=id+tag+'.png',camera=cam.name,samples=samples,device=sc.cycles.device,seconds=round(time.perf_counter()-t,2)))
        (out/'renders.json').write_text(json.dumps(renders,indent=2))
        print(renders[-1],flush=True)
    sc.camera=front
    gc.collect()
for scene in args[2:]:
    if scene.startswith('--'):continue
    if '--stills' in args:
        out=base/(scene+'-Mira')
        bpy.ops.wm.open_mainfile(filepath=str(out/(scene+'.blend')),load_ui=False,use_scripts=False)
        sc=bpy.context.scene
    else:sc,out=build(scene)
    if '--mesh' not in args:render(sc,out,scene)
