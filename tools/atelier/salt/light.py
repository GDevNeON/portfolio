"""A02 Cycles edition. Keep local pigment networks available as underpainting."""
import bpy, sys, math
from pathlib import Path
from mathutils import Vector
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'inlay'))
from workshop import scene, groups, salt, column
import numpy as np


def surface(obj, key):
    m=obj.data.materials[0]
    if m.get('A02 | roughness') is not None:
        return
    crystal=key in ('02','03','04','05','05b','06')
    rock=key in ('07','08','09','10','11','13','14','14b','14c')
    sand=key=='12'
    rough=.23 if crystal else .8 if rock else .87 if sand else .64
    m['A02 | roughness']=rough
    m['A02 | rock']=rock
    tree=m.node_tree
    link=tree.links.new
    def node(kind,x,y):
        n=tree.nodes.new('ShaderNode'+kind)
        n.location=(x+2350,y)
        return n
    out=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
    old=out.inputs['Surface'].links[0].from_socket
    out.location=(3970,40)
    dye=node('VertexColor',0,475)
    dye.layer_name='Pigment'
    coord=node('NewGeometry',-310,-220)
    scale=node('VectorMath',-90,-220)
    scale.operation='MULTIPLY'
    link(coord.outputs['Position'],scale.inputs[0])
    scale.inputs[1].default_value=((2.3,2.3,.24) if crystal else (.71,2.4,1.5) if sand else (1.1,1.2,1.65))
    grain=node('TexNoise',143,-220)
    link(scale.outputs[0],grain.inputs['Vector'])
    grain.inputs['Scale'].default_value=2.2 if crystal else 14 if sand else 4.2 if rock else 48
    grain.inputs['Detail'].default_value=4.4
    grain.inputs['Distortion'].default_value=.33
    grain.inputs['Roughness'].default_value=.65
    levels=node('ValToRGB',373,-221)
    link(grain.outputs['Fac'],levels.inputs[0])
    for point,t,value in zip(levels.color_ramp.elements,[.29,.69],[.62,1.31]):
        point.position=t
        point.color=(value,value,value,1)
    albedo=node('MixRGB',685,442)
    albedo.blend_type='MULTIPLY'
    albedo.inputs[0].default_value=.68
    link(dye.outputs[0],albedo.inputs[1])
    link(levels.outputs[0],albedo.inputs[2])
    normal=node('Bump',685,-135)
    normal.inputs['Strength'].default_value=.18 if crystal else .39
    normal.inputs['Distance'].default_value=.016 if crystal else .043 if rock else .006
    link(grain.outputs['Fac'],normal.inputs['Height'])
    bsdf=node('BsdfPrincipled',939,320)
    link(albedo.outputs[0],bsdf.inputs['Base Color'])
    link(normal.outputs['Normal'],bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value=rough
    bsdf.inputs['Specular IOR Level'].default_value=.36 if crystal else .18
    if crystal:
        bsdf.inputs['IOR'].default_value=1.53
        bsdf.inputs['Transmission Weight'].default_value=.28 if key in ('02','04','06') else .135
    mix=node('MixShader',1310,300)
    mix.label='Mineral pigment and daylight'
    mix.inputs[0].default_value=.39 if crystal else .32 if rock else .31 if sand else .28
    link(old,mix.inputs[1])
    link(bsdf.outputs[0],mix.inputs[2])
    link(mix.outputs[0],out.inputs['Surface'])


def finish():
    for key,o in groups.items():
        if key=='00':
            o.visible_shadow=False
            o.visible_glossy=True
            continue
        o.visible_glossy=True
        o.visible_diffuse=True
        o.visible_shadow=True
        m=o.data
        attr=m.color_attributes['Pigment']
        colors=column(attr.data,'color',4)
        pigment=colors[:,:3]
        if key in ('07','08','09','10','11','13'):
            pigment[:]=.94*pigment+.06*(pigment @ np.array([.36,.48,.16]))[:,None]
            pigment*= (.99,.885,.89) if key!='13' else (1,.99,1.01)
        elif key in ('03','04','05','06'):
            pigment*= (1.19,1.37,1.26) if key in ('04','06') else (1.42,1.39,1.22)
        elif key=='12':
            pigment*= (1.15,1.15,1.035)
        if key in ('07','08','09','10','13'):
            xyz=column(m.vertices,'co',3)
            # Amber bounce along the inside of the sun-facing lips.
            hot=np.exp(-((xyz[:,0]-.9)/4.0)**2)*np.clip(xyz[:,2]/5,0,1)
            pigment*=1+hot[:,None]*np.array([.45,.24,.07])
        if key=='01':
            pigment*=(1.14,1.32,1.40)
        if key=='13':
            xyz=column(m.vertices,'co',3)
            # Warm reflected light on the talus below the crystal cleft.
            fade=np.clip((xyz[:,1]-22)/11,0,1)
            pigment*=1+fade[:,None]*np.array([.25,.08,-.09])
        attr.data.foreach_set('color',colors.ravel())
        m.update()
        surface(o,key)
        m.shade_smooth()
        m.set_sharp_from_angle(angle=math.radians(18 if key in ('04','05','06','03') else 39))
    for o in scene.objects:
        if o.name.startswith('Relief |'):
            o.visible_shadow=False
    light=bpy.data.lights.new('Sun | gorge opening','SUN')
    light.energy=3.28
    light.angle=math.radians(5)
    light.color=(1,.894,.742)
    sun=bpy.data.objects.new(light.name,light)
    scene.collection.objects.link(sun)
    sun.location=(2,26,40)
    sun.rotation_euler=(-Vector((.16,.25,1))).to_track_quat('-Z','Y').to_euler()
    bg=next(n for n in scene.world.node_tree.nodes if n.type=='BACKGROUND')
    bg.inputs['Color'].default_value=(.71,.87,1,1)
    bg.inputs['Strength'].default_value=.66
    for n in scene.compositing_node_group.nodes:
        if n.bl_idname=='CompositorNodeHueSat':
            n.inputs['Saturation'].default_value=.995
            n.inputs['Value'].default_value=1.032
        if n.bl_idname=='CompositorNodeGlare':
            n.inputs['Threshold'].default_value=.92
            n.inputs['Strength'].default_value=.094
    scene.cycles.max_bounces=4
    scene.cycles.transmission_bounces=3
    scene.cycles.glossy_bounces=2
    scene.cycles.diffuse_bounces=1
    scene.cycles.sample_clamp_indirect=2.7
    scene.cycles.use_auto_tile=False
    scene.cycles.use_denoising=True
    scene.cycles.denoising_use_gpu=False
    scene.render.threads_mode='AUTO'
    scene.render.compositor_device='CPU'
    scene.render.resolution_percentage=100
    scene.cycles.samples=24
    scene.cycles.adaptive_threshold=.019
    scene.render.image_settings.color_mode='RGB'
    scene.render.filepath='//A02.png'


args=sys.argv[sys.argv.index('--')+1:]
dest=Path(args[0]).resolve()
assert salt and scene['Parent SHA-256'].startswith('ab6bae9a43ef')
assert dest!=Path(bpy.data.filepath).parent
dest.mkdir(exist_ok=True,parents=True)
finish()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dest/'A02.blend'),compress=True)
