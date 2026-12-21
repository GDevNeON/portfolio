"""Export a local orbit proof from the saved Cycles scene. Blender process only."""
from pathlib import Path
import sys,json,hashlib
import bpy
import numpy as np
from mathutils import Vector

def column(items,key,width,kind=np.float32):
    a=np.empty(len(items)*width,dtype=kind)
    items.foreach_get(key,a)
    return a.reshape((-1,width))

def geometry(o):
    m=o.data
    m.calc_loop_triangles()
    pts=column(m.vertices,'co',3)
    mat=np.array(o.matrix_world,dtype=np.float32)
    if not np.allclose(mat,np.eye(4)):pts=pts@mat[:3,:3].T+mat[:3,3]
    attr=m.color_attributes[0]
    col=column(attr.data,'color',4)
    if attr.domain=='CORNER':
        idx=column(m.loops,'vertex_index',1,np.int32).ravel()
        rgb=np.zeros((len(pts),3),np.float32)
        np.add.at(rgb,idx,col[:,:3])
        rgb/=np.maximum(np.bincount(idx,minlength=len(pts))[:,None],1)
    else:
        assert attr.domain=='POINT'
        rgb=col[:,:3]
    # Keep extra luminance headroom. Decode back to linear in the GPU.
    ink=np.full((len(pts),4),255,dtype=np.uint8)
    ink[:,:3]=np.rint(np.sqrt(np.clip(rgb,0,4))*127.5)
    tri=column(m.loop_triangles,'vertices',3,np.int32)
    return pts,ink,tri

def write(root,scene,angles=('front','side','rear')):
    path=root/(scene+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    sc=bpy.context.scene
    cameras={}
    for key in angles:
        cam=sc.camera if key=='front' else sc.objects['Inspection | '+key]
        dummy=cam.data
        ratio=sc.render.resolution_x/sc.render.resolution_y if key in ('front','offset') else 1.6
        # Store camera frustum and orientation exactly, including lens shifts.
        if key in ('front','offset'):
            corners=dummy.view_frame(scene=sc)
            bounds=[[v.x/-v.z,v.y/-v.z] for v in corners]
        else:
            from math import tan
            h=tan(dummy.angle*.5)
            bounds=[[-h,-h/ratio],[h,h/ratio]]
        aim=cam.matrix_world.to_quaternion()@Vector((0,0,-1))
        center=[
            (0,810,29),(0,49,14),(0,23,2),(0,15,.45),(0,61,16),
            (0,3,1.6),(-3,5,1),(-1.2,15.7,2.5),(-3,7,3.4)
        ][int(scene[-1])-1]
        focus=Vector(center)
        if 'offset' in angles:
            front=sc.camera
            offset_focus={'A01':205,'A02':22,'A03':23.5,'A04':16,'A05':28,'A06':18,'A07':32,'A08':35,'A09':28}
            focus=front.matrix_world @ Vector((0,0,-offset_focus[scene]))
        if key=='side' and scene=='A02':focus=Vector((1.36,21.7,.91))
        if key=='rear' and scene=='A02':focus=Vector((0,21,2))
        if scene=='A01' and key=='side':focus=Vector((-78,633,38))
        if scene=='A01' and key=='rear':focus=Vector((85,156,35))
        distance=max(.3,(focus-cam.location).dot(aim))
        cameras[key]=dict(eye=list(cam.location),center=list(cam.location+aim*distance),
            left=min(x for x,y in bounds),right=max(x for x,y in bounds),
            top=max(y for x,y in bounds),bottom=min(y for x,y in bounds),aspect=ratio,
            near=dummy.clip_start,far=dummy.clip_end)
    index=[]
    file=path.with_suffix('.mesh')
    with file.open('wb') as stream:
        for o in sc.objects:
            if o.type!='MESH' or o.hide_render or o.name.startswith('Atmosphere |'):continue
            pts,ink,tri=geometry(o)
            assert np.all(np.isfinite(pts)) and tri.min()>=0 and tri.max()<len(pts)
            index.append(dict(name=o.name,start=stream.tell(),points=len(pts),
                triangles=len(tri),sky=bool(o.get('Atmosphere')),ink=o.data.color_attributes[0].name))
            for a in (pts,ink,tri):stream.write(a.tobytes())
            if 'offset' in angles:
                # Preserve the 16-byte position/pigment layout of the original
                # buffers. An optional signed, packed normal follows the indices.
                normals=column(o.data.vertices,'normal',3)
                assert np.isfinite(normals).all()
                packed=np.zeros((len(normals),4),dtype=np.int8)
                packed[:,:3]=np.rint(np.clip(normals,-1,1)*127)
                mat=o.data.materials[0]
                index[-1].update(normals=stream.tell(),roughness=float(mat.get(scene+' | roughness',.77)),
                                 water=bool(mat.get(scene+' | water')),rock=bool(mat.get(scene+' | rock')))
                stream.write(packed.tobytes())
    # Export optical properties of the actual Cycles volumes, including
    # their orientation. No source image or pre-rendered sky is sampled.
    fog=[]
    for o in sc.objects:
        if o.hide_render or not o.name.startswith('Atmosphere |'):continue
        nodes=o.data.materials[0].node_tree.nodes
        light=next(n for n in nodes if n.type=='EMISSION')
        density=light.inputs[1].links[0].from_node
        assert density.operation=='MULTIPLY'
        fog.append(dict(space=[list(row) for row in o.matrix_world.inverted()],
            tint=list(light.inputs[0].default_value)[:3],density=density.inputs[1].default_value))
    compositor=sc.compositing_node_group.nodes
    hsv=next(n for n in compositor if n.bl_idname=='CompositorNodeHueSat')
    bloom=next(n for n in compositor if n.bl_idname=='CompositorNodeGlare')
    grade=dict(saturation=hsv.inputs['Saturation'].default_value,value=hsv.inputs['Value'].default_value,
               threshold=bloom.inputs['Threshold'].default_value,strength=bloom.inputs['Strength'].default_value)
    record=dict(scene=scene,cameras=cameras,objects=index,bytes=file.stat().st_size,fog=fog,grade=grade,
                blendHash=hashlib.sha256(path.read_bytes()).hexdigest(),
                geometryHash=hashlib.sha256(file.read_bytes()).hexdigest())
    path.with_suffix('.mesh.json').write_text(json.dumps(record),encoding='utf8')
    print(scene,len(index),file.stat().st_size,flush=True)

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    root=Path(args[0]).resolve()
    for scene in args[1:]:write(root,scene)
