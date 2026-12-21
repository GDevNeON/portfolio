"""Make an Atelier lighting edition from a saved geometric pass in Blender."""
from pathlib import Path
import sys, json, time, bmesh
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from workshop import *

def make_material(o,key):
    m=o.data.materials[0]
    tree=m.node_tree; link=tree.links.new
    output=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
    old=output.inputs[0].links[0].from_socket
    def node(kind,x,y,label=''):
        n=tree.nodes.new('ShaderNode'+kind)
        n.location=(x+1810,y)
        n.label=label
        return n
    def connect(a,b):
        if hasattr(a,'bl_idname'):link(a,b)
        else:b.default_value=a
    def mathop(op,a,b,x,y):
        n=node('Math',x,y)
        n.operation=op
        connect(a,n.inputs[0]);connect(b,n.inputs[1])
        return n.outputs[0]
    def mix(a,b,t,x,y,op='MIX'):
        n=node('MixRGB',x,y)
        n.blend_type=op
        for v,i in [(a,1),(b,2),(t,0)]:connect(v,n.inputs[i])
        return n.outputs[0]
    # Luminance compression reduces painted shading. The stored pigment
    # remains untouched and the full original node network stays editable.
    ink=node('VertexColor',0,580,'Atelier • source pigment')
    ink.layer_name='Pigment'
    world=node('NewGeometry',-40,-50)
    geo=world.outputs['Position']
    rock=key in ('03','04','05','06','06b','08','09','10','21','23','25','29','32','33','34')
    water=key in ('07','11')
    foliage=key in ('18','19','20','26','30')
    wall=key in ('12','13','14','15','16','22','27','28')
    spec=.205 if water else .37 if key in ('14','22','20') else .57 if foliage else .77
    m['A01 | roughness']=spec
    m['A01 | water']=water
    m['A01 | rock']=rock
    # Natural albedo range. Remap luminance while retaining hue.
    base=ink.outputs['Color']
    lum=node('RGBToBW',224,590)
    link(base,lum.inputs[0])
    y=mathop('MAXIMUM',lum.outputs[0],.012,416,550)
    inv=mathop('POWER',y,-.23,607,540)
    normalized=mix(base,inv,1,822,609,'MULTIPLY')
    albedo=mix(normalized,(.744,.751,.77,1),1,1030,592,'MULTIPLY')
    tex=node('VectorMath',202,-70);tex.operation='MULTIPLY'
    link(geo,tex.inputs[0])
    tex.inputs[1].default_value=((.59,2.61,.14) if water else (.26,.26,.096) if key in
        ('03','04','05','06','06b','34') else (1.1,1.1,.61) if rock else (2.3,2.3,3.0))
    layers=[]
    for j,scale in enumerate((1.12,8.4)):
        n=node('TexNoise',404,-80-392*j,'Metre scale' if not j else 'Grain')
        link(tex.outputs[0],n.inputs[0])
        n.inputs['Scale'].default_value=scale
        n.inputs['Roughness'].default_value=.64
        n.inputs['Detail'].default_value=4.6 if not j else 2.8
        n.inputs['Distortion'].default_value=.46
        layers.append(n.outputs[0])
    grain=mix(layers[0],layers[1],.24,660,-133)
    bump=node('Bump',879,-172)
    link(grain,bump.inputs['Height'])
    bump.inputs['Strength'].default_value=.39 if rock else .25 if water else .18
    bump.inputs['Distance'].default_value=.036 if water else (.14 if rock else .012)
    mul=mathop('MULTIPLY',layers[0],.75,649,153)
    lum=mathop('ADD',mul,.605,854,157)
    if rock:
        # Use finer granulation where the nearest outcrops catch the light.
        knot=node('TexNoise',-39,-1160,'Scree and oxide variation')
        link(geo,knot.inputs['Vector'])
        knot.inputs['Scale'].default_value=4.2 if key in ('25','29') else .81
        knot.inputs['Detail'].default_value=5.6
        knot.inputs['Roughness'].default_value=.69
        stain=node('ValToRGB',219,-1400)
        link(knot.outputs[0],stain.inputs[0])
        ramp=stain.color_ramp
        ramp.elements[0].position=.28;ramp.elements[0].color=(.53,.58,.68,1)
        ramp.elements[1].position=.73;ramp.elements[1].color=(1.41,1.29,1.18,1)
        ramp.elements.new(.44).color=(.78,.84,.91,1)
        ramp.elements.new(.54).color=(1.13,1.09,1.,1)
        lum=mix(lum,stain.outputs[0],.75,1040,-1340,'MULTIPLY')
        if key in ('08','09','10'):
            wash=node('TexNoise',394,-1700,'Long bands of spring grass')
            link(geo,wash.inputs[0])
            wash.inputs['Scale'].default_value=.119
            wash.inputs['Detail'].default_value=4
            wash.inputs['Distortion'].default_value=.56
            tone=node('ValToRGB',644,-1670)
            link(wash.outputs[0],tone.inputs[0])
            c=tone.color_ramp
            c.elements[0].position=.32;c.elements[0].color=(.48,.63,.62,1)
            c.elements[1].position=.64;c.elements[1].color=(1.25,1.13,1.08,1)
            c.elements.new(.48).color=(.89,.97,.87,1)
            lum=mix(lum,tone.outputs[0],.79,1260,-1540,'MULTIPLY')
    albedo=mix(albedo,lum,1,1260,502,'MULTIPLY')
    rough=mathop('ADD',mathop('MULTIPLY',layers[1],.32,660,-488),spec-.16,868,-487)
    # Waterline on the existing sloped bed. Humid seams and contact zones.
    if rock:
        height=node('VectorMath',228,-965)
        height.operation='DOT_PRODUCT';height.inputs[1].default_value=(0,-.00803,1)
        link(geo,height.inputs[0])
        h=mathop('ADD',height.outputs['Value'],9.665,476,-954)
        wet=mathop('SUBTRACT',1,mathop('MULTIPLY',h,.47,692,-951),922,-936)
        wet.node.use_clamp=True
        albedo=mix(albedo,(.31,.54,.57,1),wet,1495,483,'MULTIPLY')
        rough=mathop('SUBTRACT',rough,mathop('MULTIPLY',wet,.39,1138,-809),1385,-769)
    shader=node('BsdfPrincipled',1760,251,'Atelier • daylight')
    link(albedo,shader.inputs['Base Color']);link(rough,shader.inputs['Roughness'])
    link(bump.outputs[0],shader.inputs['Normal'])
    shader.inputs['IOR'].default_value=1.333 if water else 1.49
    shader.inputs['Specular IOR Level'].default_value=.52 if water else .31
    if water:
        shader.inputs['Coat Weight'].default_value=.36
        shader.inputs['Coat Roughness'].default_value=.147
    if foliage:shader.inputs['Sheen Weight'].default_value=.083
    # Keep a little of the hand-lit wash for continuity with the original.
    paint=.21 if wall else .17 if water else .24 if foliage else .165
    out=node('MixShader',2100,450,'Atelier pigment reserve')
    out.inputs[0].default_value=paint
    link(shader.outputs[0],out.inputs[1]);link(old,out.inputs[2])
    output.location=(4240,460)
    link(out.outputs[0],output.inputs['Surface'])
    o.visible_diffuse=True;o.visible_glossy=True;o.visible_shadow=True
    if key not in ('16','15','28','13','12','17'):
        o.data.shade_smooth()
        o.data.set_sharp_from_angle(angle=math.radians(34 if wall or rock else 42))

def run():
    args=sys.argv[sys.argv.index('--')+1:]
    dest=Path(args[0]).resolve()
    assert dest!=Path(bpy.data.filepath).parent
    dest.mkdir(exist_ok=True,parents=True)
    pct,samples=int(args[1]),int(args[2])
    from hydrology import grade
    grade()
    from foundations import footings
    footings()
    for k,o in groups.items():
        if k in ('01','02','24','31'):
            o.visible_shadow=False
            o.visible_glossy=k in ('01','02')
            if k in ('01','02'):
                radiance=next(n for n in o.data.materials[0].node_tree.nodes if n.type=='EMISSION')
                radiance.inputs['Strength'].default_value=1.72 if k=='02' else 1.43
            continue
        make_material(o,k)
    for o in scene.objects:
        if o.name.startswith('Relief |'):o.visible_shadow=False
        if o.type=='CAMERA':o.data.clip_start=.8
    scene.unit_settings.system='METRIC'
    scene.unit_settings.scale_length=1
    scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.65,.74,1,1)
    scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.77
    sun=bpy.data.lights.new('LGT_Key_Morning','SUN')
    sun.energy=4.26;sun.color=(1,.853,.714);sun.angle=math.radians(4.5)
    obj=bpy.data.objects.new(sun.name,sun)
    col=bpy.data.collections.new('COL_Lights');scene.collection.children.link(col);col.objects.link(obj)
    obj.location=(-93,143,177)
    toward_light=V((-.56,-.31,.76))
    if '--side' in args:toward_light=V((.82,-.39,.44))
    obj.rotation_euler=(-toward_light).to_track_quat('-Z','Y').to_euler()
    scene.cycles.max_bounces=2
    scene.cycles.diffuse_bounces=1;scene.cycles.glossy_bounces=2
    scene.cycles.sample_clamp_indirect=3.1
    scene.cycles.samples=samples
    scene.cycles.adaptive_min_samples=min(6,samples)
    scene.cycles.adaptive_threshold=.026
    scene.cycles.use_denoising=True
    scene.render.resolution_percentage=pct
    scene.render.filepath='//A01.png'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=.36
    sky=groups['01'].data
    ink=column(sky.color_attributes['Pigment'].data,'color',4)
    ink[:,:3]**=1.42
    ink[:,:3]*=(1.08,.9,1.06)
    # High rose light from the two rifts in the cloud bank. The source
    # vault stays at its original radius and is visible to reflection rays.
    coords=column(sky.vertices,'co',3)
    for anchor in [pos(470,50,1)-eye,pos(1050,97,1)-eye]:
        d=(coords-np.asarray(eye)) @ np.asarray(anchor.normalized())/3160
        ink[:,:3]+=np.exp(80*(d-1))[:,None]*np.array([.52,.20,.17])
    sky.color_attributes['Pigment'].data.foreach_set('color',ink.ravel())
    sky.update()
    for n in scene.compositing_node_group.nodes:
        if n.bl_idname=='CompositorNodeHueSat':
            n.inputs['Saturation'].default_value=1.182
        if n.bl_idname=='CompositorNodeGlare':
            n.inputs['Threshold'].default_value=1.18
            n.inputs['Strength'].default_value=.215
    if '--neutral' in args:
        scene.render.use_compositing=False
        for o in scene.objects:
            if o.name.startswith(('24 ','31 ','Atmosphere |')):o.hide_render=True
        sun.color=(1,1,1)
        scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.78,.78,.78,1)
    if '--save' in args:
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(dest/'A01.blend'),compress=True)
    if '--no-render' not in args:
        scene.render.filepath=str(dest/'A01.png')
        bpy.ops.render.render(write_still=True)
run()
