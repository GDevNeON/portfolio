"""Run in a fresh Blender process on the saved file. Compare against its GLB."""
import bpy, numpy as np, json, hashlib, math, struct
from pathlib import Path
from mathutils import Vector, Quaternion
root=Path(bpy.data.filepath).parent
sc=bpy.context.scene
name=Path(bpy.data.filepath).stem
glb=(root/(name+'.glb')).read_bytes()
digest=hashlib.sha256(glb).hexdigest()
assert sc['GLB digest']==digest==json.loads((root/'geometry.json').read_text())['hash']
n=struct.unpack_from('<I',glb,12)[0]
doc=json.loads(glb[20:20+n])
assert sc.render.engine=='CYCLES' and sc.view_settings.view_transform=='AgX'
assert sc.compositing_node_group and sc.view_layers[0].use_pass_mist
def read(i):
    desc=doc['accessors'][i]
    view=doc['bufferViews'][desc['bufferView']]
    dt={5126:'<f4',5125:'<u4',5123:'<u2'}[desc['componentType']]
    return np.frombuffer(glb,dtype=dt,offset=n+28+view['byteOffset'],count=view['byteLength']//np.dtype(dt).itemsize).reshape((desc['count'],-1))
def axis(p):return Vector((p[0],-p[2],p[1]))
paint=doc['extras'].get('pigment')
brush_points=0
if paint:
    assert name=='A01' and len(paint['hits'])==12 and min(paint['hits'])>0
    texture=doc['textures'][paint['texture']]
    assert doc['images'][texture['source']]['name']=='A01-pigment'
    atlas=bpy.data.images['A01-pigment.png']
    assert tuple(atlas.size)==(2048,2048) and atlas.alpha_mode=='CHANNEL_PACKED'
    assert atlas.colorspace_settings.name=='Non-Color'
packed=0
for img in doc['images']:
    tex=bpy.data.images.get(img['name']+'.png')
    view=doc['bufferViews'][img['bufferView']]
    off=n+28+view['byteOffset']
    assert tex and tex.packed_file and tex.packed_file.data==glb[off:off+view['byteLength']]
    packed+=1
cameras=0
for row in doc['extras']['views']:
    cam=sc.objects[name+' %04d'%row['n']]
    delta=axis(row['target'])-axis(row['eye'])
    assert (cam.location-axis(row['eye'])).length<1e-5
    assert (cam.matrix_world.to_quaternion()@Vector((0,0,-1))).dot(delta.normalized())>.999999
    assert cam.data.sensor_fit=='VERTICAL'
    assert abs(math.degrees(2*math.atan(.5*cam.data.sensor_height/cam.data.lens))-doc['extras']['fov'])<.0001
    cameras+=1
meshes=[obj for obj in sc.objects if obj.type=='MESH']
assert all(obj.type in ('CAMERA','MESH','LIGHT') for obj in sc.objects)
assert len([obj for obj in sc.objects if obj.type=='CAMERA'])==cameras
total=0
checked=0
max_delta=0.
vertices=0
flat=0
for obj in doc['nodes']:
    items=sorted([m for m in meshes if m.name.split('.')[0]==obj['name']],key=lambda m:m.name)
    assert items
    prim=doc['meshes'][obj['mesh']]['primitives'][0]
    mat=doc['materials'][prim['material']]['name']
    pos=read(prim['attributes']['POSITION'])
    attrs=obj.get('extensions',{}).get('EXT_mesh_gpu_instancing',{}).get('attributes')
    if attrs:
        trans=read(attrs['TRANSLATION']);turn=read(attrs['ROTATION']);size=read(attrs['SCALE'])
    tri=(read(prim['indices']).ravel() if 'indices' in prim else np.arange(len(pos))).reshape((-1,3))
    first=0
    for item in items:
        mesh=item.data
        assert not item.modifiers and not item.hide_render
        assert item.active_material.name.split('.')[0]==mat
        assert mesh.color_attributes['Pigment'].domain=='POINT'
        assert bool(mesh.uv_layers)==('TEXCOORD_0' in prim['attributes'])
        copies,rest=divmod(len(mesh.vertices),len(pos))
        assert not rest and len(mesh.polygons)==copies*len(tri)
        ids=np.empty(len(mesh.loops),np.int32)
        mesh.loops.foreach_get('vertex_index',ids)
        assert np.array_equal(ids.reshape(copies,-1,3),tri[None,:,:]+(np.arange(copies)*len(pos))[:,None,None])
        coords=np.empty(len(mesh.vertices)*3,np.float32)
        mesh.vertices.foreach_get('co',coords)
        assert np.isfinite(coords).all()
        coords=coords.reshape(-1,3)
        if paint and mat not in ('Cloud','River','Glow','Foam','Copper'):
            attr=mesh.attributes['BrushUVQ']
            assert attr.domain=='POINT' and attr.data_type=='FLOAT_VECTOR'
            vectors=np.empty_like(coords)
            attr.data.foreach_get('vector',vectors.ravel())
            x,z,y=coords.T
            slope=4.4/60.
            d=(80.+z-slope*(y-31.))/math.hypot(1.,slope)
            v=-(y-31.+slope*(80.+z))/math.hypot(1.,slope)
            assert np.allclose(vectors[:,0],1890.*x,atol=.0001)
            assert np.allclose(vectors[:,1],1890.*v,atol=.075)
            assert np.allclose(vectors[:,2],d,atol=.0002)
            nodes=item.active_material.node_tree.nodes
            assert any(n.type=='TEX_IMAGE' and n.image==atlas and n.outputs['Alpha'].is_linked for n in nodes)
            assert any(n.type=='ATTRIBUTE' and n.attribute_name=='BrushUVQ' for n in nodes)
            brush_points+=len(coords)
        a,b,c=coords[ids.reshape(-1,3)].transpose(1,0,2)
        flat+=int((np.cross(b-a,c-a)==0).all(axis=1).sum())
        for k in sorted({0,copies//2,copies-1}):
            i=k+first
            for j in sorted({0,len(pos)//2,len(pos)-1}):
                p=Vector(pos[j])
                if attrs:
                    x,y,z,w=turn[i]
                    p=Quaternion((w,x,y,z))@Vector(pos[j]*size[i])+Vector(trans[i])
                actual=item.matrix_world@Vector(coords[k*len(pos)+j])
                max_delta=max(max_delta,(axis(p)-actual).length)
                checked+=1
        first+=copies
        total+=len(mesh.polygons)
        vertices+=len(mesh.vertices)
    assert first==(len(trans) if attrs else 1)
assert total==doc['extras']['triangles']==sc['Triangles']==sum(len(m.data.polygons) for m in meshes)
assert max_delta<.0001
report=dict(blender=bpy.app.version_string,hash=digest,cameras=cameras,packed=packed,triangles=total,vertices=vertices,
            meshes=len(meshes),flat=flat,samples=checked,maxPositionErrorMetres=max_delta,
            scope='All triangle indices and packed image bytes. Position samples per Blender mesh. Static cameras and lens. No assertion of watertightness or art quality.')
if paint:
    assert brush_points>0
    report['pigment']=dict(vertices=brush_points,covered=paint['hits'],controlGeometry=paint['controlGeometry'])
if doc['extras'].get('finish')=='mineral-1':
    info=doc['extras']
    sun=next(l for l in bpy.data.lights if l.type=='SUN')
    glow=next(n for n in sc.compositing_node_group.nodes if n.type=='GLARE')
    assert abs(sc.view_settings.exposure-info['exposure'])<1e-5
    assert abs(sun.energy-info['energy'])<1e-5
    assert abs(glow.inputs['Strength'].default_value-info['bloom'])<1e-5
    if info.get('sail'):
        assert sc.camera and sc.camera.name.startswith('A01')
        assert sc.render.resolution_percentage==100
        assert sc.world.mist_settings.falloff=='LINEAR'
        assert abs(glow.inputs['Threshold'].default_value-1.68)<1e-5
        assert glow.inputs['Type'].default_value=='Fog Glow'
        assert sum(l.type=='POINT' for l in bpy.data.lights)==len(info['lights'])
        assert not any(img.source=='FILE' and not img.packed_file for img in bpy.data.images)
        if info.get('halo'):
            group=next(n.node_tree for n in sc.world.node_tree.nodes if n.type=='GROUP' and n.node_tree.name.startswith('A01'))
            count=len(info['halo'])
            if info.get('gorgeMist'):
                mist=info['gorgeMist']
                assert len(mist['lamps'])==3 and len(mist['lobes'])==12
                assert set(mist['lamps'])<={h[0] for h in info['halo']}
                assert sum(n.type=='TEX_NOISE' for n in group.nodes)==len(mist['lobes'])
                count+=len(mist['lobes'])-len(mist['lamps'])
                report['spray']=dict(lamps=len(mist['lamps']),lobes=len(mist['lobes']),total=count)
            assert sum(n.type=='MATH' and n.operation=='POWER' for n in group.nodes)==count
            report['halo']=len(info['halo'])
            for material in {obj.active_material for obj in meshes}:
                if material.name.split('.')[0]=='Cloud':continue
                assert any(n.type=='GROUP' and n.node_tree==group for n in material.node_tree.nodes)
        report['cyclesSamples']=sc.cycles.samples
        report['dimensions']=[sc.render.resolution_x,sc.render.resolution_y]
    spec={m['name']:m['extras']['specular'] for m in doc['materials']}
    surfaces=set()
    for mat in set(m.active_material for m in meshes):
        key=mat.name.split('.')[0]
        if (info.get('sail') or name=='A04') and key=='Cloud':
            out=next(n for n in mat.node_tree.nodes if n.type=='OUTPUT_MATERIAL')
            assert not out.inputs['Surface'].is_linked
            scatter=out.inputs['Volume'].links[0].from_node
            expected=info.get('cloudDensity',.045) if name=='A01' else .124
            assert expected>0 and scatter.type=='VOLUME_SCATTER'
            assert abs(scatter.inputs['Density'].default_value-expected)<1e-5
            assert sc.cycles.volume_bounces>=2
            report['cloudVolume']=dict(objects=sum(m.active_material==mat for m in meshes),
                                       bounces=sc.cycles.volume_bounces,density=scatter.inputs['Density'].default_value)
            surfaces.add(key)
            continue
        bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        assert bs.inputs['Coat Weight'].default_value==0.
        if key=='Azure' and info.get('gorgeMist'):
            s=bs.inputs['Specular IOR Level']
            assert s.is_linked
            control=s.links[0].from_node
            assert control.type=='MAP_RANGE' and abs(control.inputs[4].default_value-.048)<1e-5
            report['villageSpecular']=control.inputs[4].default_value
        if key!='River':
            assert bs.inputs['Roughness'].is_linked
            assert abs(bs.inputs['Specular IOR Level'].default_value-spec[key])<1e-5
        if key=='Cloud':
            assert not bs.inputs['Emission Color'].is_linked
        surfaces.add(key)
    if name=='A09':
        bounce=[l for l in bpy.data.lights if l.type=='AREA' and l.name.startswith('Bay bounce')]
        assert len(bounce)==2 and all(l.energy>0. and l.size>=8. for l in bounce)
        report['bayBounce']=[l.energy for l in bounce]
    assert surfaces==set(spec)
    report['lighting']=dict(finish=info['finish'],look=sc.view_settings.look,exposure=sc.view_settings.exposure,
                            sunlight=sun.energy,bloom=glow.inputs['Strength'].default_value,surfaces=sorted(surfaces))
(root/'reopen.json').write_text(json.dumps(report,indent=2)+'\n')
print(report)
