"""A02 Blender assembly, with a pigment layer and procedural material relief."""
import sys,json,math,bpy,numpy as np
from pathlib import Path
from mathutils import Vector
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from finish import composite,cloud
args=sys.argv[sys.argv.index('--')+1:]
root,dest=map(lambda v:Path(v).resolve(),args[:2])
dest.mkdir(exist_ok=True,parents=True)
layout=json.loads((root/'assembly.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.name='A02 | Salt cathedral'
s.unit_settings.system='METRIC'
s.render.engine='CYCLES'
s.render.resolution_x=600
s.render.resolution_y=1200
s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGB'
s.render.filepath='//A02.png'
s.view_settings.view_transform='Standard'
s.view_settings.look='None'
s.cycles.samples=24
s.cycles.max_bounces=4
s.cycles.diffuse_bounces=1
s.cycles.glossy_bounces=2
s.cycles.transmission_bounces=3
s.cycles.sample_clamp_indirect=1.8
s.cycles.sample_clamp_direct=2.1
s.cycles.use_auto_tile=False
s.cycles.use_denoising=True
s.cycles.denoising_use_gpu=False
s.cycles.adaptive_threshold=.022
s.cycles.volume_max_steps=32
s.cycles.volume_step_rate=1.5
s.render.compositor_device='CPU'
s.world=bpy.data.worlds.new('Cave skylight')
s.world.use_nodes=True
bg=next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs['Color'].default_value=(.67,.82,.94,1)
bg.inputs['Strength'].default_value=.79
def collection(n):
    c=bpy.data.collections.new(n)
    s.collection.children.link(c)
    return c
survey=collection('00 | Cameras and daylight')
quarry=collection('01 | Ochre chamber')
vein=collection('02 | Mineral gallery')
trail=collection('03 | Sand and talus')
cast=collection('04 | Traveller')
for name,x in [('Source | portrait',0.),('Inspection | offset',.52)]:
    c=bpy.data.cameras.new(name)
    c.lens=28.2
    c.sensor_fit='VERTICAL'
    c.sensor_height=36
    c.clip_start=.14
    c.clip_end=500
    cam=bpy.data.objects.new(name,c)
    survey.objects.link(cam)
    cam.location=(x,0,layout['height'])
    cam.rotation_euler=(math.pi/2+layout['pitch'],0,math.atan2(x,15.5))
    if not x:s.camera=cam
def material(kind):
    mat=bpy.data.materials.new('MAT_Mira_'+kind)
    mat.use_nodes=True
    crystal=kind in ['glass','salt']
    stone=kind in ['rock','talus','slate']
    mat['A02 | rock']=stone
    rough={'salt':.34,'glass':.285,'rock':.79,'sand':.86,'slate':.72}.get(kind,.77)
    mat['A02 | roughness']=rough
    tree=mat.node_tree
    tree.nodes.clear()
    link=tree.links.new
    def node(t,x,y):
        n=tree.nodes.new('ShaderNode'+t)
        n.location=(x,y)
        return n
    out=node('OutputMaterial',1130,190)
    color=node('VertexColor',-640,350)
    color.layer_name='Pigment'
    emit=node('Emission',560,440)
    if kind=='sky':
        link(color.outputs[0],emit.inputs[0])
        link(emit.outputs[0],out.inputs[0])
        return mat
    pos=node('NewGeometry',-950,-130)
    scale=node('VectorMath',-720,-120)
    scale.operation='MULTIPLY'
    scale.inputs[1].default_value=(2.5,2.8,.25) if crystal else (1.2,2.6,.8) if kind=='sand' else (1.,1.45,1.33)
    link(pos.outputs['Position'],scale.inputs[0])
    noise=node('TexNoise',-490,-120)
    link(scale.outputs[0],noise.inputs[0])
    noise.inputs['Scale'].default_value=3.1 if crystal else 4.8 if stone else 22.
    noise.inputs['Detail'].default_value=4.3
    noise.inputs['Roughness'].default_value=.67
    noise.inputs['Distortion'].default_value=.28
    dye=node('ValToRGB',-275,-24)
    link(noise.outputs[0],dye.inputs[0])
    for point,x,y in zip(dye.color_ramp.elements,[.29,.71],[.72,1.27]):
        point.position=x
        point.color=(y,y,y,1)
    grain=node('MixRGB',115,327)
    grain.blend_type='MULTIPLY'
    grain.inputs[0].default_value=.5
    link(color.outputs[0],grain.inputs[1]);link(dye.outputs[0],grain.inputs[2])
    bump=node('Bump',160,-266)
    link(noise.outputs[0],bump.inputs['Height'])
    bump.inputs['Strength'].default_value=.245 if crystal else .44
    bump.inputs['Distance'].default_value=.018 if crystal else .062 if stone else .006
    bs=node('BsdfPrincipled',548,150)
    link(grain.outputs[0],bs.inputs['Base Color'])
    link(grain.outputs[0],emit.inputs[0])
    link(bump.outputs[0],bs.inputs['Normal'])
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Specular IOR Level'].default_value=.14 if crystal else .15
    if crystal:
        bs.inputs['IOR'].default_value=1.52
        bs.inputs['Transmission Weight'].default_value=.24 if kind=='glass' else .13
    mix=node('MixShader',922,207)
    mix.inputs[0].default_value={'sand':.29,'glass':.34,'salt':.34,'traveller':.2,'deep':.17}.get(kind,.32)
    link(emit.outputs[0],mix.inputs[1])
    link(bs.outputs[0],mix.inputs[2])
    link(mix.outputs[0],out.inputs[0])
    return mat

mats={}
for i,part in enumerate(layout['objects']):
    data=np.load(root/'parts'/f'{i:03}.npz')
    p=data['xyz'];tri=data['faces'];ink=data['pigment']
    kind=part['kind']
    if kind not in mats:mats[kind]=material(kind)
    mesh=bpy.data.meshes.new(part['name'])
    mesh.vertices.add(len(p));mesh.vertices.foreach_set('co',p.ravel())
    mesh.loops.add(tri.size);mesh.loops.foreach_set('vertex_index',tri.ravel())
    mesh.polygons.add(len(tri));mesh.polygons.foreach_set('loop_start',np.arange(0,tri.size,3,dtype=np.int32))
    mesh.update(calc_edges=True)
    # Orient the new closed solids outwards, preserving inherited component winding.
    if not part['name'].startswith('Atelier'):
        pt=p[tri].astype(float)
        v=np.einsum('ij,ij->i',pt[:,0],np.cross(pt[:,1],pt[:,2])).sum()
        if v<0:mesh.flip_normals()
    attr=mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
    rgba=np.ones((len(p),4),np.float32)
    rgba[:,:3]=ink
    attr.data.foreach_set('color',rgba.ravel())
    mesh.materials.append(mats[kind])
    if kind!='traveller':
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(19 if kind in ('glass','salt') else 36))
    o=bpy.data.objects.new(part['name'],mesh)
    (vein if kind in ('deep','salt','glass') else cast if kind=='traveller' else
     quarry if kind in ('rock','sky') else trail).objects.link(o)
    o['Mira id']=part['id']
    o['Mira Y-up offset']=part['shift']
    o['Source samples']=part.get('sampled',0)
    if kind=='sky':
        o.visible_shadow=False
        o.visible_diffuse=False
        o['Atmosphere']='Enclosing vault'
sun=bpy.data.lights.new('Aperture | amber sun','SUN')
sun.energy=2.88
sun.color=(1,.905,.774)
sun.angle=.174
lamp=bpy.data.objects.new(sun.name,sun)
survey.objects.link(lamp)
lamp.visible_glossy=False
lamp.location=(4,32,51)
lamp.rotation_euler=(-Vector((.16,.25,1))).to_track_quat('-Z','Y').to_euler()
bpy.context.view_layer.update()
cloud(s,(310,807,109,52,.155),(1,.93,.78),0)
fog=next(o for o in s.objects if o.name.startswith('Atmosphere |'))
fog.display_type='WIRE'
fog.hide_select=True
composite(s,2)
for n in s.compositing_node_group.nodes:
    if n.bl_idname=='CompositorNodeHueSat':
        n.inputs['Saturation'].default_value=1.008
        n.inputs['Value'].default_value=1.135
    if n.bl_idname=='CompositorNodeGlare':
        n.inputs['Strength'].default_value=.066
        n.inputs['Threshold'].default_value=.96
s['Build']='A02 | Mira-Scene floor and placement, hand-built Blender solids'
s['Mira commit']=json.loads((root/'placement.json').read_text())['revision']
s['Reference']='crystal-salt-cave.jpg | vertex pigments'
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.region_3d.view_location=(0,28,8)
        view.region_3d.view_distance=24
        view.region_3d.view_perspective='CAMERA'
        view.region_3d.view_camera_zoom=12
        view.overlay.show_overlays=False
        view.shading.type='SOLID'
        view.shading.light='FLAT'
        view.shading.color_type='VERTEX'
        view.clip_start=.05
        view.clip_end=550
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dest/'A02.blend'),compress=True)
if '--preview' in args:
    fog.hide_render=True
    s.render.engine='BLENDER_WORKBENCH'
    s.display.shading.color_type='VERTEX'
    s.display.shading.light='FLAT'
    s.display.shading.show_specular_highlight=False
    s.render.use_compositing=False
    for name in ['front','offset']:
        if name=='offset':s.camera=s.objects['Inspection | offset']
        s.render.filepath=str(dest/(name+'-flat.png'))
        bpy.ops.render.render(write_still=True)
