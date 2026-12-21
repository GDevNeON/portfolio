"""Read the same local, tightly-packed GLB used in the orbit study. Blender 5.3."""
import bpy, numpy as np, json, sys, struct, hashlib, math, tempfile
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
root=Path(args[0]).resolve()
width,samples=int(args[1]),int(args[2])
shots=list(map(int,args[3:]))
settings=json.loads((root/'geometry.json').read_text())
name=settings.get('id','River')
finish=settings.get('finish')=='mineral-1'
valley=name=='A01' and 'sail' in settings
if 'id' in settings:assert shots==[0], 'One source camera only'
file=(root/(name+'.glb')).read_bytes()
digest=hashlib.sha256(file).hexdigest()
assert digest==json.loads((root/'geometry.json').read_text())['hash']
magic,ver,total,sz,mark=struct.unpack_from('<4sIII4s',file)
assert (magic,ver,total,mark)==(b'glTF',2,len(file),b'JSON')
doc=json.loads(file[20:20+sz])
assert struct.unpack_from('<I4s',file,20+sz)==(len(file)-28-sz,b'BIN\x00')
blob=memoryview(file)[28+sz:]
def view(i):
    v=doc['bufferViews'][i]
    assert v['buffer']==0 and 'byteStride' not in v
    return blob[v['byteOffset']:v['byteOffset']+v['byteLength']]
def array(i):
    a=doc['accessors'][i]
    assert not a.get('byteOffset')
    data=np.frombuffer(view(a['bufferView']),dtype={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']])
    return data.reshape(a['count'],-1)
def xyz(p):return Vector((p[0],-p[2],p[1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.unit_settings.system='METRIC'
sc['GLB digest']=digest
sc['Design']=settings.get('title','River camera and material experiment')
sc.render.engine='CYCLES'
sc.cycles.device='CPU'
sc.cycles.samples=samples
sc.cycles.use_denoising=True
sc.cycles.denoiser='OPENIMAGEDENOISE'
sc.cycles.denoising_use_gpu=False
sc.cycles.max_bounces=5
sc.cycles.diffuse_bounces=2
sc.cycles.glossy_bounces=3
sc.cycles.transmission_bounces=4
sc.cycles.volume_bounces=0
if finish and (valley or name=='A04'):
    sc.cycles.volume_bounces=2
    sc.cycles.volume_max_steps=48
    sc.cycles.transparent_max_bounces=32
sc.cycles.sample_clamp_indirect=4.0
sc.cycles.use_adaptive_sampling=True
sc.cycles.adaptive_threshold=.031 if finish else .039
sc.cycles.adaptive_min_samples=min(5,samples)
sc.render.resolution_x=width
sc.render.resolution_y=round(width/settings.get('aspect',1280/729))
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGB'
sc.view_settings.view_transform='AgX'
# Preserve floor detail under the eaves without bringing back blown highlights.
sc.view_settings.look='AgX - Base Contrast' if finish else 'AgX - Medium High Contrast'
if valley:
    sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=settings.get('exposure',-.23)
sc.render.use_persistent_data=len(shots)>1
sc.render.use_file_extension=True
sc.render.film_transparent=False
sc.world=bpy.data.worlds.new('Morning sky')
sc.world.use_nodes=True
t=sc.world.node_tree
def node(typ,x,y):
    n=t.nodes.new(typ)
    n.location=(x,y)
    return n
def put(n,key,value):
    if isinstance(value,bpy.types.NodeSocket):t.links.new(value,n.inputs[key])
    else:n.inputs[key].default_value=value
    return n
def rgb(v):return (v,v,v,1)
def mix(x,y,f,a,b,mode='MIX'):
    n=node('ShaderNodeMixRGB',x,y)
    n.blend_type=mode
    put(n,0,f);put(n,1,a);put(n,2,b)
    return n.outputs[0]
def noise(x,y,p,scale,detail=5,rough=.62,distortion=.26):
    n=node('ShaderNodeTexNoise',x,y)
    for k,v in [('Vector',p),('Scale',scale),('Detail',detail),('Roughness',rough),('Distortion',distortion)]:put(n,k,v)
    return n.outputs['Fac']
def remap(x,y,f,a,b,c,d):
    n=node('ShaderNodeMapRange',x,y)
    n.clamp=True
    for i,v in enumerate([f,a,b,c,d]):put(n,i,v)
    return n.outputs[0]
def op(x,y,k,a,b):
    n=node('ShaderNodeMath',x,y)
    n.operation=k;put(n,0,a);put(n,1,b)
    return n.outputs[0]
def bump(x,y,s,d,h,normal=None):
    n=node('ShaderNodeBump',x,y)
    put(n,'Strength',s);put(n,'Distance',d);put(n,'Height',h)
    if normal is not None:put(n,'Normal',normal)
    return n.outputs['Normal']
sun=xyz(doc['extras']['sun']).normalized()
sky=node('ShaderNodeTexSky',-530,100)
for kind in ('MULTIPLE_SCATTERING','NISHITA','SINGLE_SCATTERING'):
    try:sky.sky_type=kind;break
    except TypeError:pass
if hasattr(sky,'sun_elevation'):
    sky.sun_elevation=math.asin(sun.z)
    sky.sun_rotation=math.atan2(sun.x,sun.y)
    sky.sun_disc=False
    sky.air_density=1.0
    if hasattr(sky,'dust_density'):sky.dust_density=1.3
bg=t.nodes.get('Background')
put(bg,0,sky.outputs[0]);put(bg,1,.34)
if 'zenith' in settings:
    # Angular sky radiance, with a brighter horizon. Never a screen rectangle.
    coord=node('ShaderNodeTexCoord',-1560,-410).outputs['Generated']
    axis=node('ShaderNodeSeparateXYZ',-1240,-180)
    put(axis,0,coord)
    elevation=op(-1010,-180,'MULTIPLY',axis.outputs[2],settings.get('skySign',-1.))
    weather=coord
    if valley:
        wind=node('ShaderNodeVectorMath',-1450,-680)
        wind.operation='MULTIPLY'
        put(wind,0,coord)
        put(wind,1,(1.87,1.71,11.8))
        weather=wind.outputs[0]
    coverage=noise(-1240,-580,weather,6.5,6,.6,.28)
    fine=noise(-1250,-990,weather,26.,4,.58,.18)
    vapor=op(-820,-580,'ADD',coverage,op(-1030,-780,'MULTIPLY',fine,.22))
    band=remap(-620,-580,vapor,.588,.837,0.,settings.get('cloudStrength',.7))
    grad=remap(-760,-180,elevation,-.015,settings.get('skyHeight',.39),0.,1.)
    skycolor=mix(-440,-180,grad,(*settings['horizon'],1),(*settings['zenith'],1))
    domelight=mix(-150,-150,band,skycolor,(*settings.get('cloud',[2.9,2.81,3.12]),1))
    if valley:
        # Fine high-altitude cloud streets follow the wind in angular space.
        high=node('ShaderNodeVectorMath',-1530,-1270)
        high.operation='MULTIPLY'
        # Shear cirrus along the prevailing wind, in world direction space.
        if settings.get('canopyHeight'):
            flow=node('ShaderNodeCombineXYZ',-1880,-1270)
            put(flow,0,axis.outputs[0])
            put(flow,1,axis.outputs[1])
            put(flow,2,op(-2170,-1380,'SUBTRACT',axis.outputs[2],op(-2430,-1360,'MULTIPLY',axis.outputs[0],.194)))
            put(high,0,flow.outputs[0])
        else:
            put(high,0,coord)
        put(high,1,(2.9,2.6,28.))
        high_noise=noise(-1170,-1270,high.outputs[0],12.2,5,.64,.19)
        wisps=remap(-880,-1290,high_noise,.49,.695,0.,.27) if settings.get('canopyHeight') else remap(-880,-1290,high_noise,.45,.68,0.,.195)
        domelight=mix(-480,-1220,wisps,domelight,(4.68,2.32,4.79,1.))
    put(bg,0,domelight);put(bg,1,settings.get('skylight',.67))
    if finish and name in ('A01','A03','A04','A07','A09'):
        # Set diffuse fill independently of camera-visible sky luminance.
        path=node('ShaderNodeLightPath',-400,-820)
        fill={'A01':.448 if valley else 1.52,'A03':1.94,'A04':1.8,'A07':1.16,'A09':1.68}[name]
        indirect=path.outputs['Is Diffuse Ray']
        if name=='A04':
            indirect=op(-200,-1040,'MAXIMUM',indirect,path.outputs['Is Volume Scatter Ray'])
        put(bg,1,remap(-100,-760,indirect,0.,1.,settings['skylight'],settings['skylight']*fill))
        if name=='A04':
            put(bg,0,mix(-160,-1240,path.outputs['Is Volume Scatter Ray'],domelight,(1.14,1.52,2.1,1)))
for i,source in enumerate(settings.get('lights',[])):
    bulb=bpy.data.lights.new('Practical '+str(i),'POINT')
    bulb.energy=source[3];bulb.color=source[4:7];bulb.shadow_soft_size=source[7]
    anchor=bpy.data.objects.new(bulb.name,bulb)
    anchor.location=xyz(source[:3])
    sc.collection.objects.link(anchor)
if finish and name=='A09':
    # Broad, low-intensity bounce from the open side of the bay.
    for side in (-1,1):
        panel=bpy.data.lights.new('Bay bounce','AREA')
        panel.energy=1680
        panel.color=(.78,.89,1.)
        panel.shape='DISK'
        panel.size=10.
        obj=bpy.data.objects.new(panel.name,panel)
        obj.location=xyz((side*5.8,5.6,12.5))
        obj.rotation_euler=(xyz((side*10,3.,6.))-obj.location).to_track_quat('-Z','Y').to_euler()
        sc.collection.objects.link(obj)
light=bpy.data.lights.new('Morning key','SUN')
light.energy=settings.get('energy',7.15)
light.angle=.078 if finish else .028
light.color=(1.,.91,.71) if valley else (1.,.82,.61)
sunObj=bpy.data.objects.new('Morning key',light)
sc.collection.objects.link(sunObj)
sunObj.rotation_euler=(-sun).to_track_quat('-Z','Y').to_euler()
# Keep every texture self-contained and independent of the input folder.
images={}
with tempfile.TemporaryDirectory() as tmp:
    for i,image in enumerate(doc['images']):
        f=Path(tmp)/(image['name']+'.png')
        f.write_bytes(view(image['bufferView']))
        im=bpy.data.images.load(str(f),check_existing=False)
        if not image['name'].startswith('albedo'):im.colorspace_settings.name='Non-Color'
        if image['name']=='A01-pigment':im.alpha_mode='CHANNEL_PACKED'
        im.pack();im.filepath='//'+f.name
        im.use_fake_user=True
        images[i]=im
# Approximate single scattering in thin mist around local lights. Integrate a
# Gaussian along the visible ray. The truncated linear CDF keeps the halo behind
# nearer surfaces. Use the same sources and distances as the WebGL cloud pass.
def halo_vector(x,y,mode,a,b):
    n=node('ShaderNodeVectorMath',x,y)
    n.operation=mode
    put(n,0,a);put(n,'Scale' if mode=='SCALE' else 1,b)
    return n.outputs['Value' if mode=='DOT_PRODUCT' else 'Vector']

# The village roofs have a quieter glaze than the sunlit dome.
def glaze(bs,pos):
    q=halo_vector(-1800,-6870,'SUBTRACT',pos,xyz((39.42,19.82,5.27)))
    loc=halo_vector(-1540,-6700,'MULTIPLY',q,(.207,.099,.186))
    mask=remap(-1110,-6750,halo_vector(-1320,-6740,'DOT_PRODUCT',loc,loc),1.02,1.34,1.,0.)
    source=bs.inputs['Base Color'].links[0].from_socket
    roughness=bs.inputs['Roughness'].links[0].from_socket
    put(bs,'Base Color',mix(723,-6350,mask,source,(1.04,1.091,1.084,1.),'MULTIPLY'))
    put(bs,'Specular IOR Level',remap(535,-6850,mask,0.,1.,bs.inputs['Specular IOR Level'].default_value,.048))
    put(bs,'Roughness',op(543,-6480,'ADD',roughness,op(290,-6540,'MULTIPLY',mask,.144)))

def mist_light():
    global t
    t=bpy.data.node_groups.new('A01 · Illuminated air','ShaderNodeTree')
    t.interface.new_socket(name='Radiance',in_out='OUTPUT',socket_type='NodeSocketColor')
    vector=halo_vector
    mist=settings.get('gorgeMist')
    origin=node('ShaderNodeVectorTransform',-1620,300)
    origin.vector_type='POINT'
    origin.convert_from='CAMERA'
    origin.convert_to='WORLD'
    inc=node('ShaderNodeNewGeometry',-1620,-10).outputs['Incoming']
    path=node('ShaderNodeLightPath',-1620,-520)
    combined=(0.,0.,0.,1.)
    for i,(index,radius,red,green,blue) in enumerate(settings['halo']):
        if mist and index in mist['lamps']:continue
        y=300-670*i
        lamp=xyz(settings['lights'][index])
        delta=vector(-1310,y,'SUBTRACT',origin.outputs[0],lamp)
        d=vector(-1080,y,'CROSS_PRODUCT',delta,inc)
        d2=vector(-865,y,'DOT_PRODUCT',d,d)
        ray=vector(-1080,y-260,'DOT_PRODUCT',delta,inc)
        stop=op(-848,y-230,'SUBTRACT',path.outputs['Ray Length'],ray)
        front=remap(-632,y-230,stop,-radius,radius,0.,1.)
        back=remap(-632,y-491,ray,-radius,radius,0.,1.)
        fraction=op(-382,y-240,'MULTIPLY',front,back)
        exponent=op(-621,y,'MULTIPLY',d2,-2./(radius*radius))
        density=op(-358,y,'POWER',math.e,exponent)
        beam=op(-95,y,'MULTIPLY',density,fraction)
        combined=mix(180,y,beam,combined,(red,green,blue,1.),'ADD')
    if mist:
        # Analytic integral of each truncated lobe. Displace density at
        # closest approach in world space. Suppress occluded portions.
        for k,(x,y,z,r,power) in enumerate(mist['lobes']):
            b=-8500-k*1130
            delta=halo_vector(-2420,b,'SUBTRACT',origin.outputs[0],xyz((x,y,z)))
            ray=halo_vector(-2170,b-370,'DOT_PRODUCT',delta,inc)
            offset=halo_vector(-1950,b-310,'SCALE',inc,ray)
            closest=halo_vector(-1740,b,'SUBTRACT',delta,offset)
            d2=halo_vector(-1470,b,'DOT_PRODUCT',closest,closest)
            chord=op(-1840,b-585,'SUBTRACT',path.outputs['Ray Length'],ray)
            front=remap(-1580,b-530,chord,-r,r,0.,1.)
            back=remap(-1580,b-800,ray,-r,r,0.,1.)
            fraction=op(-1270,b-610,'MULTIPLY',front,back)
            slant=halo_vector(-1770,b-775,'CROSS_PRODUCT',closest,(.59,.09,.37))
            wave=halo_vector(-1680,b-980,'SCALE',closest,.392)
            warp=halo_vector(-1560,b-790,'ADD',slant,wave)
            field=halo_vector(-1490,b-215,'MULTIPLY',warp,(2.61,1.83,1.89))
            f=noise(-1240,b-180,field,.844,4,.666,.411)
            radius=remap(-970,b-180,f,.336,.665,1.92,.421)
            value=remap(-970,b-490,f,.369,.663,.175,1.72)
            falloff=op(-938,b,'MULTIPLY',d2,-2./(r*r))
            atten=op(-689,b,'MULTIPLY',falloff,radius)
            density=op(-479,b,'POWER',math.e,atten)
            weight=op(-493,b-344,'MULTIPLY',value,fraction)
            amount=op(-245,b,'MULTIPLY',weight,density)
            combined=mix(53,b,amount,combined,(power,.611*power,.535*power,1.),'ADD')
    masked=mix(460,30,path.outputs['Is Camera Ray'],(0.,0.,0.,1.),combined)
    put(node('NodeGroupOutput',740,30),0,masked)
    return t

def atmosphere(x,y):
    n=node('ShaderNodeGroup',x,y)
    n.node_tree=halos
    return n.outputs[0]

if settings.get('halo'):
    halos=mist_light()
    t=sc.world.node_tree
    # Sky rays have no intervening surface.
    sky_input=bg.inputs[0].links[0].from_socket
    put(bg,0,mix(390,-480,1.,sky_input,atmosphere(50,-680),'ADD'))

# Fixed homogeneous coordinates on the original mesh. Unlike a screen
# overlay, the paint moves with the object and is shaded by its actual BSDF.
def brush_layers(bs):
    def affine(x,y,value,a,b):
        out=op(x,y,'MULTIPLY_ADD',value,a)
        out.node.inputs[2].default_value=b
        return out
    uvw=node('ShaderNodeAttribute',-1980,2140)
    uvw.attribute_name='BrushUVQ'
    split=node('ShaderNodeSeparateXYZ',-1740,2140)
    put(split,0,uvw.outputs['Vector'])
    x,y,d=split.outputs
    u=op(-1510,2200,'DIVIDE',x,d)
    v=op(-1510,2050,'DIVIDE',y,d)
    right=op(-1310,2430,'GREATER_THAN',u,-.000001)
    a=op(-860,2440,'SUBTRACT',u,op(-1090,2380,'MULTIPLY',right,1920.))
    b=op(-860,2200,'ADD',v,op(-1090,2200,'MULTIPLY',right,1024.))
    coord=node('ShaderNodeCombineXYZ',-400,2390)
    put(coord,0,affine(-640,2440,a,1./2048.,1984./2048.))
    put(coord,1,affine(-640,2200,b,-1./2048.,1.-512./2048.))
    tex=node('ShaderNodeTexImage',-190,2400)
    tex.image=images[doc['textures'][settings['pigment']['texture']]['source']]
    tex.interpolation='Closest'
    tex.extension='CLIP'
    put(tex,'Vector',coord.outputs[0])
    # Reject hidden faces, including the ones behind the hull.
    code=op(-1190,1830,'LOGARITHM',op(-1460,1830,'MAXIMUM',d,1.),2.)
    code=affine(-935,1810,code,48.,-191.)
    actual=op(120,1990,'MULTIPLY',tex.outputs['Alpha'],255.)
    delta=op(340,1920,'ABSOLUTE',op(120,1790,'SUBTRACT',code,actual),0.)
    visible=remap(570,1990,delta,.54,1.28,1.,0.)
    inside=op(-840,1470,'LESS_THAN',op(-1060,1470,'ABSOLUTE',v,0.),476.)
    mask=op(790,1920,'MULTIPLY',visible,inside)
    mask=op(990,1920,'MULTIPLY',mask,op(700,1660,'GREATER_THAN',actual,.5))
    rgb_parts=node('ShaderNodeSeparateXYZ',145,2550)
    put(rgb_parts,0,tex.outputs['Color'])
    colour=node('ShaderNodeCombineXYZ',904,2550)
    for i in range(3):
        k=affine(364,2860-i*185,rgb_parts.outputs[i],255./42.,-128./42.)
        put(colour,i,op(614,2860-i*185,'POWER',2.,k))
    previous=bs.inputs['Base Color'].links[0].from_socket
    put(bs,'Base Color',mix(1260,2180,mask,previous,colour.outputs[0],'MULTIPLY'))

materials={}
def material(kind,source):
    global t
    token=(kind,'normalTexture' in source,'metallicRoughnessTexture' in source['pbrMetallicRoughness'])
    if token in materials:return materials[token]
    m=bpy.data.materials.new(kind)
    m.use_nodes=True
    t=m.node_tree
    t.nodes.clear()
    out=node('ShaderNodeOutputMaterial',1250,100)
    pos=node('ShaderNodeNewGeometry',-1610,-40).outputs['Position']
    if finish and (valley or name=='A04') and kind=='Cloud':
        # Each closed lobe bounds a participating medium. Separate objects prevent
        # an exit from one overlapping lobe from ending the entire cloud.
        # Homogeneous per lobe. Optical depth still varies with the chord
        # through each individual mesh and local overlap, without noise marching.
        scatter=node('ShaderNodeVolumeScatter',65,100)
        put(scatter,'Density',settings.get('cloudDensity',.045) if valley else .124)
        put(scatter,'Color',(.99,.994,1.,1.))
        put(scatter,'Anisotropy',.425 if valley else .18)
        put(out,'Volume',scatter.outputs[0])
        out.location=(440,95)
        materials[token]=m
        return m
    bs=node('ShaderNodeBsdfPrincipled',935,100)
    put(out,'Surface',bs.outputs[0])
    ink=node('ShaderNodeVertexColor',-1260,760)
    ink.layer_name='Pigment'
    base=ink.outputs[0]
    pbr=source['pbrMetallicRoughness']
    def image_map(slot,x,y):
        tex=node('ShaderNodeTexImage',x,y)
        tex.image=images[doc['textures'][slot['index']]['source']]
        return tex.outputs['Color']
    normal=None
    if 'normalTexture' in source:
        norm=node('ShaderNodeNormalMap',-225,-1560)
        put(norm,'Strength',.14 if kind=='River' else .29)
        put(norm,'Color',image_map(source['normalTexture'],-650,-1560))
        normal=norm.outputs['Normal']
    wood=kind in ['Bark','Timber']
    veg=kind in ['Pine','Grass','Hedge','Leaves','Petal','Fin']
    if kind=='River':
        stretch=node('ShaderNodeVectorMath',-1240,60)
        stretch.operation='MULTIPLY';put(stretch,0,pos);put(stretch,1,(1.6,.54,1))
        long=noise(-940,60,stretch.outputs[0],2.4,4,.52,.29)
        short=noise(-940,-320,pos,23,3,.56,.16)
        h=op(-330,-120,'ADD',long,op(-640,-200,'MULTIPLY',short,.19))
        put(bs,'Base Color',(*((settings.get('water') or {}).get('tint',[.036,.29,.226])),1))
        put(bs,'Roughness',pbr['roughnessFactor'] if finish else .047);put(bs,'IOR',1.333)
        put(bs,'Transmission Weight',.24 if valley else .63)
        if valley:
            # Deep water beyond the shadow of the headland.
            shoal=node('ShaderNodeSeparateXYZ',-980,-920)
            put(shoal,0,pos)
            tint=(*settings['water']['tint'],1.)
            outer=remap(-750,-910,shoal.outputs[0],-63.,-32.,1.,0.)
            put(bs,'Specular IOR Level',remap(310,-990,outer,0.,1.,.021,.003))
            put(bs,'Roughness',remap(330,-1180,outer,0.,1.,.24,.46))
            put(bs,'Transmission Weight',remap(340,-1350,outer,0.,1.,.074,.013))
            # Reduce the reflected horizon in deep water. Retain surface
            # structure from the current and the normal map.
            pool=remap(-280,-1040,noise(-600,-1310,pos,.165,5,.68,.46),.394,.608,.19,2.11)
            base_water=mix(-150,-790,outer,tint,(.006,.031,.088,1))
            # Break the river reflection into short blue-green ripples.
            bed_grain=noise(-640,-1580,stretch.outputs[0],.43,4,.63,.24)
            glitter=remap(-80,-1530,bed_grain,.355,.63,.51,1.53)
            local=mix(120,-810,1.,base_water,pool,'MULTIPLY')
            put(bs,'Base Color',mix(390,-860,.71,local,glitter,'MULTIPLY'))
        put(bs,'Normal',bump(140,0,.74,.069,h,normal))
    else:
        big=noise(-1300,350,pos,.49 if not veg else 3.,6,.63,.42)
        grain_position=pos
        if finish and wood:
            fibres=node('ShaderNodeVectorMath',-1700,-420)
            fibres.operation='MULTIPLY'
            put(fibres,0,pos);put(fibres,1,(2.1,2.1,.18))
            grain_position=fibres.outputs[0]
        grain=noise(-1300,-40,grain_position,6 if not wood else 12,5,.62,.19)
        fine=noise(-1300,-430,pos,86.,3,.68,.13)
        stain=remap(-910,470,big,.32,.69,.49,1.15)
        pock=remap(-920,15,grain,.32,.67,.62,1.22)
        paint=mix(-630,675,1.,base,stain,'MULTIPLY')
        paint=mix(-390,610,.87,paint,pock,'MULTIPLY')
        if 'baseColorTexture' in pbr:
            texture=node('ShaderNodeTexImage',-675,1040)
            texture.image=images[doc['textures'][pbr['baseColorTexture']['index']]['source']]
            paint=mix(-110,790,.55,paint,texture.outputs[0],'MULTIPLY')
        separate=node('ShaderNodeSeparateXYZ',-910,-720)
        put(separate,0,pos)
        level=(settings.get('water') or {}).get('level',0.) if finish else 0.
        wet=remap(-325,-610,op(-610,-645,'ADD',separate.outputs[2],grain),level+.65,level+1.65,1.,0.)
        if not veg and settings.get('water',True) and (not finish or kind in ('Land','Rock','Masonry','Limestone')):
            paint=mix(245,515,wet,paint,(.26,.42,.25,1),'MULTIPLY')
        if 'id' in settings:
            paint=mix(405,1100,.12 if finish else .26,paint,base)
        if kind in ('Rock','Ridge','Limestone'):
            # Narrow seams and iron staining vary with altitude and geological scale.
            vein=node('ShaderNodeTexVoronoi',-1110,-1040)
            vein.feature='DISTANCE_TO_EDGE'
            put(vein,'Vector',pos)
            put(vein,'Scale',.36 if kind=='Ridge' else 1.3 if kind=='Rock' else 3.)
            put(vein,'Randomness',.93)
            lines=remap(-630,-1030,vein.outputs[0],.001,.022,.178,1.)
            paint=mix(445,850,.59 if kind!='Limestone' else .23,paint,lines,'MULTIPLY')
            if kind=='Ridge':
                snowHeight=op(-100,-930,'ADD',separate.outputs[2],op(-260,-1170,'MULTIPLY',big,12.))
                snow=remap(160,-1030,snowHeight,56.,78.,0.,1.)
                paint=mix(685,500,snow,paint,(.75,.835,.925,1))
        if kind in ('Land','Rock','Plaster','Limestone','Ridge'):
            stain=remap(-800,1390,noise(-1180,1390,pos,1.86,5,.66,.42),.35,.66,.12,1.22)
            paint=mix(450,1240,.39,paint,stain,'MULTIPLY')
        if valley and kind in ('Land','Rock','Glacier'):
            # Striations follow the bedding plane. Break the grain at
            # several scales instead of subdividing the solid.
            field=node('ShaderNodeVectorMath',-1690,-2740)
            field.operation='MULTIPLY'
            put(field,0,pos)
            put(field,1,(.41,2.7,.91) if kind=='Land' else (1.59,1.33,.24))
            cuts=noise(-1350,-2740,field.outputs[0],1.32,5,.59,.27)
            marked=remap(-990,-2740,cuts,.39,.61,.36,1.41)
            paint=mix(585,1620,.57,paint,marked,'MULTIPLY')
        if valley and kind in ('Bark','Plaster','Limestone','Azure','Rock','Glacier','Cloth'):
            # Restrict modulation to spatial frequency bands suited to the material.
            # For the oak, rings turn from vertical trunk to horizontal limbs.
            stretch=node('ShaderNodeVectorMath',-1670,-3510)
            stretch.operation='MULTIPLY'
            put(stretch,0,pos)
            axes={'Bark':(.32,3.41,4.79),'Plaster':(1.33,1.31,4.62),'Azure':(1.39,1.42,6.41),
                  'Rock':(1.54,1.37,.36),'Glacier':(1.76,1.34,.52),'Cloth':(2.73,2.84,1.22)}
            put(stretch,1,axes.get(kind,(2.41,2.62,1.79)))
            flake=noise(-1400,-3560,stretch.outputs[0],5.62,4,.53,.31)
            stain=remap(-1060,-3540,flake,.29,.67,.51,1.36)
            paint=mix(820,1760,.69 if kind=='Bark' else .44,paint,stain,'MULTIPLY')
        put(bs,'Base Color',paint)
        rough=remap(140,40,grain,.26,.64,.55,.96)
        if 'metallicRoughnessTexture' in pbr:
            packed=image_map(pbr['metallicRoughnessTexture'],-540,-1990)
            green=node('ShaderNodeSeparateColor',-160,-1990)
            put(green,0,packed)
            rough=op(335,40,'MULTIPLY',rough,remap(55,-1990,green.outputs[1],.4,1.,.67,1.))
        if finish:
            # Drive roughness and reflectance from the same material profile as the GLB.
            profile=source['extras']
            put(bs,'Specular IOR Level',profile['specular'])
            if valley and kind=='Rock' and settings.get('mineralBeds'):
                # Both exposed sod and polished stone use Rock in the GLB.
                # The two local unwrap ranges stay attached to their meshes.
                chart=node('ShaderNodeUVMap',-1770,-5080)
                chart.uv_map='Unwrap'
                split=node('ShaderNodeSeparateXYZ',-1540,-5060)
                put(split,0,chart.outputs[0])
                u=split.outputs[0]
                bank=op(-1260,-5250,'COMPARE',u,72.5)
                bank.node.inputs[2].default_value=.55
                blade=op(-1260,-4980,'COMPARE',u,64.5)
                blade.node.inputs[2].default_value=.55
                # Falloff across the tip keeps the chipped mineral fibres
                # narrower than the broad planes of the folded ridge.
                stretch=node('ShaderNodeVectorMath',-1180,-5480)
                stretch.operation='MULTIPLY'
                put(stretch,0,chart.outputs[0]);put(stretch,1,(15.,108.,1.))
                marked=remap(-580,-5300,noise(-880,-5300,stretch.outputs[0],1.08,3,.53,.24),.33,.69,.61,1.39)
                paint=mix(780,1960,blade,paint,marked,'MULTIPLY')
                cliff=op(-1360,-5930,'COMPARE',u,84.5)
                cliff.node.inputs[2].default_value=.56
                joint=node('ShaderNodeVectorMath',-1550,-6280)
                joint.operation='MULTIPLY'
                put(joint,0,pos)
                put(joint,1,(2.9,3.7,.13))
                cracks=noise(-1140,-6210,joint.outputs[0],1.91,4,.63,.17)
                marked=remap(-790,-6170,cracks,.364,.655,.302,1.41)
                paint=mix(770,2250,cliff,paint,marked,'MULTIPLY')
                # Matte turf receives the cool open-sky fill. Limit the
                # white grazing reflection to keep it out of the grooves.
                put(bs,'Specular IOR Level',remap(640,-5130,bank,0.,1.,profile['specular'],.012))
                put(bs,'Base Color',paint)
            centre,spread=pbr['roughnessFactor'],profile['variation']
            texture_field=op(-280,-2020,'ADD',op(-540,-2130,'MULTIPLY',grain,.66),
                             op(-540,-2310,'MULTIPLY',big,.34))
            rough=remap(55,-2160,texture_field,.316,.68,centre-spread,centre+spread)
            if 'metallicRoughnessTexture' in pbr:
                rough=op(220,-2160,'MULTIPLY',rough,remap(45,-2360,green.outputs[1],.4,1.,.9,1.03))
            if kind in ('Land','Rock','Masonry','Limestone') and settings.get('water'):
                rough=op(415,-1850,'SUBTRACT',rough,op(100,-1900,'MULTIPLY',wet,.21))
            put(bs,'Roughness',rough)
            put(bs,'Metallic',pbr['metallicFactor'])
            if kind in ('Crystal','Glacier','Azure','Shell'):
                # Frost and inclusions interrupt reflections, enamel stays opaque.
                frost=remap(-910,-2500,grain,.38,.64,.65,1.05)
                pigment=mix(308,1370,.62,base,paint)
                put(bs,'Base Color',mix(601,1360,.57,pigment,frost,'MULTIPLY'))
                put(bs,'IOR',{'Crystal':1.49,'Glacier':1.33,'Azure':1.48,'Shell':1.4}[kind])
                put(bs,'Transmission Weight',{'Crystal':.37,'Glacier':.16,'Azure':0.,'Shell':0.}[kind])
                put(bs,'Normal',bump(570,-665,.38,.006 if kind=='Shell' else .003,grain))
                if valley and kind=='Glacier' and settings.get('springWater'):
                    # The horizontal pools hold a matte layer of suspended
                    # carbonate. The falls retain their higher reflectance.
                    chart=node('ShaderNodeUVMap',-1800,-4800)
                    chart.uv_map='Unwrap'
                    split=node('ShaderNodeSeparateXYZ',-1510,-4810)
                    put(split,0,chart.outputs[0])
                    lake=op(-1220,-4780,'COMPARE',split.outputs[0],80.5)
                    lake.node.inputs[2].default_value=.55
                    put(bs,'Specular IOR Level',remap(600,-4770,lake,0.,1.,profile['specular'],.024))
                    put(bs,'Roughness',op(600,-4540,'ADD',rough,op(300,-4390,'MULTIPLY',lake,.137)))
                    field=node('ShaderNodeVectorMath',-1170,-5150)
                    field.operation='MULTIPLY'
                    put(field,0,pos)
                    put(field,1,(1.21,3.89,.62))
                    ripples=noise(-915,-5060,field.outputs[0],5.3,3,.53,.22)
                    marked=remap(-620,-5150,ripples,.32,.669,.36,1.54)
                    previous=bs.inputs['Base Color'].links[0].from_socket
                    put(bs,'Base Color',mix(680,-4970,lake,previous,marked,'MULTIPLY'))
            elif kind in ('Glow','Foam','Cloud'):
                if kind=='Cloud':
                    billow=noise(-820,-2510,pos,.23,5,.61,.35)
                    depth=remap(-425,-2490,billow,.29,.71,.65,1.02)
                    put(bs,'Base Color',mix(650,1320,1.,base,depth,'MULTIPLY'))
                    put(bs,'Normal',bump(432,-1160,.18,.41,billow))
                    # A soft diffuse floor represents light scattered through the cloud.
                    through=node('ShaderNodeBsdfTranslucent',810,-790)
                    put(through,0,mix(461,-880,.65,base,(.57,.72,.94,1)))
                    scatter=node('ShaderNodeMixShader',1190,-280)
                    put(scatter,0,.21);put(scatter,1,bs.outputs[0]);put(scatter,2,through.outputs[0])
                    if name=='A07':
                        # Thin cloud lobes transmit a portion of the light to adjacent lobes.
                        # Do not add emission or change alpha for primary or mirror rays.
                        ray=node('ShaderNodeLightPath',-320,-2870)
                        pass_light=op(10,-2820,'MAXIMUM',ray.outputs['Is Shadow Ray'],ray.outputs['Is Diffuse Ray'])
                        tint=mix(180,-2550,.14,depth,(.56,.79,1.,1))
                        veil=node('ShaderNodeBsdfTransparent',550,-2520)
                        put(veil,0,tint)
                        scatter_mix=node('ShaderNodeMixShader',1320,-620)
                        put(scatter_mix,0,op(810,-2320,'MULTIPLY',pass_light,.68))
                        put(scatter_mix,1,scatter.outputs[0]);put(scatter_mix,2,veil.outputs[0])
                        put(out,'Surface',scatter_mix.outputs[0])
                    else:
                        put(out,'Surface',scatter.outputs[0])
                else:
                    put(bs,'Emission Color',base)
                    put(bs,'Emission Strength',1.42 if kind=='Glow' else .105)
            elif veg:
                trans=node('ShaderNodeBsdfTranslucent',880,-580)
                if name=='A09' and kind in ('Leaves','Grass'):
                    # A thin leaf transmits a less saturated green than its upper cuticle.
                    chlorophyll=mix(480,-2740,.12 if kind=='Leaves' else .08,paint,(.18,.38,.23,1))
                    put(trans,0,chlorophyll)
                    put(bs,'Base Color',mix(695,1410,.37,paint,chlorophyll))
                else:
                    put(trans,0,paint)
                blend=node('ShaderNodeMixShader',1190,-210)
                put(blend,0,.16 if kind=='Fin' else .38 if name=='A09' else .25)
                put(blend,1,bs.outputs[0]);put(blend,2,trans.outputs[0]);put(out,'Surface',blend.outputs[0])
                if name=='A09' and kind in ('Leaves','Grass'):
                    ray=node('ShaderNodeLightPath',-240,-3090)
                    partial=node('ShaderNodeBsdfTransparent',490,-3170)
                    put(partial,0,(.55,.82,.63,1.))
                    leaf=node('ShaderNodeMixShader',1350,-860)
                    put(leaf,0,op(760,-3150,'MULTIPLY',ray.outputs['Is Shadow Ray'],.54))
                    put(leaf,1,blend.outputs[0]);put(leaf,2,partial.outputs[0])
                    put(out,'Surface',leaf.outputs[0])
                put(bs,'Normal',bump(343,-1220,.33,.004,fine))
            elif kind=='Glass':
                put(bs,'Base Color',(.053,.094,.13,1))
                put(bs,'IOR',1.5)
                put(bs,'Transmission Weight',.24)
            else:
                if kind=='Cloth':
                    put(bs,'Sheen Weight',.13)
                    put(bs,'Sheen Roughness',.82)
                if kind=='Copper':
                    oxide=remap(-710,-2640,big,.51,.695,0.,.65)
                    put(bs,'Base Color',mix(610,1540,oxide,paint,(.073,.129,.097,1)))
                    put(bs,'Metallic',remap(405,-2660,oxide,0.,.65,.93,.22))
                relief=op(-315,-150,'ADD',fine,op(-615,-70,'MULTIPLY',grain,3.1))
                if kind in ('Rock','Ridge','Limestone'):
                    relief=op(-25,-230,'ADD',lines,relief)
                strength={'Land':.023,'Rock':.031,'Ridge':.22,'Limestone':.012,'Bark':.019,
                          'Timber':.009,'Plaster':.008,'Masonry':.014,'Cloth':.002,'Copper':.003}
                put(bs,'Normal',bump(420,-510,.68,strength.get(kind,.003),relief,normal))
        elif kind in ('Crystal','Glacier','Azure','Shell'):
            put(bs,'Base Color',mix(725,1170,.31,base,paint))
            put(bs,'Roughness',remap(632,-120,grain,.31,.71,.081,.29))
            put(bs,'IOR',1.48)
            put(bs,'Transmission Weight',{'Crystal':.47,'Glacier':.21,'Azure':.06,'Shell':.08}[kind])
            put(bs,'Metallic',.21 if kind=='Azure' else .038)
            put(bs,'Coat Weight',.47)
            put(bs,'Normal',bump(405,-655,.31,.003,fine))
        elif kind in ('Glow','Foam','Cloud'):
            put(bs,'Emission Color',base)
            put(bs,'Emission Strength',{'Glow':3.84,'Foam':.62,'Cloud':.46}[kind])
            put(bs,'Roughness',.61)
        elif veg:
            trans=node('ShaderNodeBsdfTranslucent',880,-580)
            put(trans,0,paint)
            blend=node('ShaderNodeMixShader',1190,-210)
            put(blend,0,.32);put(blend,1,bs.outputs[0]);put(blend,2,trans.outputs[0]);put(out,'Surface',blend.outputs[0])
            put(bs,'Roughness',.75)
        elif kind=='Copper':
            put(bs,'Metallic',.68);put(bs,'Roughness',.37)
        elif kind=='Glass':
            put(bs,'Base Color',(.055,.091,.112,1));put(bs,'Roughness',.13);put(bs,'Metallic',.43)
        else:
            put(bs,'Roughness',op(590,-135,'SUBTRACT',rough,op(205,-360,'MULTIPLY',wet,.25)))
            relief=op(-315,-150,'ADD',fine,op(-615,-70,'MULTIPLY',grain,3.1))
            if kind in ('Rock','Ridge','Limestone'):
                relief=op(-25,-230,'ADD',lines,relief)
            strength={'Land':.014,'Rock':.018,'Ridge':.21,'Limestone':.006,'Bark':.009,'Masonry':.006}
            put(bs,'Normal',bump(420,-510,.72,strength.get(kind,.0023),relief,normal))
    if valley and settings.get('canopyHeight') and kind in ('Azure','Limestone','Plaster','Bark','Masonry'):
        # Stippled diffuse bounce under the oak. Project through the canopy
        # along the sun direction. Positions in Blender use Z as up.
        height=settings['canopyHeight']
        uv=node('ShaderNodeSeparateXYZ',-1720,-4250)
        put(uv,0,pos)
        x,y,z=uv.outputs
        zone=op(-1120,-4460,'MULTIPLY',remap(-1470,-4390,x,43.,48.,0.,1.),
                remap(-1470,-4630,z,21.,29.,0.,1.))
        zone=op(-910,-4390,'MULTIPLY',zone,remap(-1470,-4870,y,6.,17.,1.,0.))
        plane=node('ShaderNodeCombineXYZ',-765,-3890)
        dz=op(-1500,-3820,'SUBTRACT',height,z)
        for i,value in enumerate([x,y]):
            delta=op(-1250,-3730-170*i,'MULTIPLY',dz,sun[i]/sun.z)
            put(plane,i,op(-1020,-3730-170*i,'ADD',value,delta))
        canopy=plane.outputs[0]
        gaps=remap(-15,-4000,noise(-460,-3990,canopy,3.36,3,.54,.18),.581,.631,0.,1.)
        lit=remap(-15,-4370,noise(-460,-4340,canopy,.68,3,.51,.13),.439,.56,0.,1.)
        weight=op(430,-3860,'MULTIPLY',zone,op(209,-4000,'MULTIPLY',gaps,lit))
        warmth=(.35,.191,.028,1.) if kind=='Bark' else (.31,.236,.179,1.)
        colour=bs.inputs['Base Color'].links[0].from_socket
        put(bs,'Base Color',mix(983,1050,weight,colour,warmth,'ADD'))
    if settings.get('pigment') and kind not in ('Cloud','River','Glow','Foam','Copper'):
        brush_layers(bs)
    if kind=='Azure' and settings.get('gorgeMist'):
        glaze(bs,pos)
    if settings.get('halo'):
        # Camera-only air is not a mesh light. Do not build a light tree
        # for millions of otherwise non-emissive triangles.
        if kind not in ('Glow','Foam'):m.cycles.emission_sampling='NONE'
        surface=out.inputs['Surface'].links[0].from_socket
        emission=node('ShaderNodeEmission',1260,-810)
        put(emission,0,atmosphere(970,-1010))
        add=node('ShaderNodeAddShader',1620,20)
        put(add,0,surface)
        put(add,1,emission.outputs[0])
        out.location=(1870,20)
        put(out,'Surface',add.outputs[0])
    materials[token]=m
    return m
collections={}
def collection(key):
    if key not in collections:
        group=bpy.data.collections.new(key)
        sc.collection.children.link(group)
        collections[key]=group
    return collections[key]
def matrix(rot):
    x,y,z,w=rot.T
    return np.stack([1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),
        2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),
        2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)],axis=1).reshape((-1,3,3))
converted=0
def readmesh(obj):
    global converted
    primitive=doc['meshes'][obj['mesh']]['primitives'][0]
    source=doc['materials'][primitive['material']]
    kind=source['name']
    attrs=primitive['attributes']
    positions=array(attrs['POSITION'])
    col=array(attrs['COLOR_0']) if 'COLOR_0' in attrs else np.ones((len(positions),3),np.float32)
    col=col*np.array(source['pbrMetallicRoughness']['baseColorFactor'][:3],np.float32)
    norm=array(attrs['NORMAL'])
    uv=array(attrs['TEXCOORD_0']) if 'TEXCOORD_0' in attrs else None
    tris=(array(primitive['indices']).astype(np.int32) if 'indices' in primitive else np.arange(len(positions),dtype=np.int32)).reshape(-1,3)
    if 'extensions' in obj:
        ext=obj['extensions']['EXT_mesh_gpu_instancing']['attributes']
        offsets=array(ext['TRANSLATION']);rotate=matrix(array(ext['ROTATION']))
        sizes=array(ext['SCALE'])
        tint=array(ext['_COLOR_0'])
    else:
        offsets=np.zeros((1,3),np.float32);rotate=np.eye(3,dtype=np.float32)[None]
        sizes=np.ones((1,3),np.float32);tint=sizes
    batch=1 if finish and (valley or name=='A04') and kind=='Cloud' else max(1,175000//len(positions))
    for i in range(0,len(offsets),batch):
        sl=slice(i,i+batch)
        mats=rotate[sl].transpose((0,2,1))
        coords=(positions[None,:,:]*sizes[sl,None,:])@mats+offsets[sl,None,:]
        normals=(norm[None,:,:]/sizes[sl,None,:])@mats
        normals/=np.maximum(np.linalg.norm(normals,axis=2)[:,:,None],1.e-12)
        n=len(coords)
        def orient(a):
            q=np.ascontiguousarray(a.reshape(-1,3)[:,[0,2,1]])
            q[:,1]*=-1
            return q
        pts=orient(coords);normals=orient(normals)
        assert np.isfinite(pts).all()
        indices=(tris[None,:,:]+np.arange(n,dtype=np.int32)[:,None,None]*len(positions)).ravel()
        N=len(indices)//3
        mesh=bpy.data.meshes.new(obj['name'])
        mesh.vertices.add(len(pts));mesh.loops.add(len(indices));mesh.polygons.add(N)
        mesh.vertices.foreach_set('co',pts.ravel())
        mesh.loops.foreach_set('vertex_index',indices)
        mesh.polygons.foreach_set('loop_start',np.arange(0,len(indices),3,dtype=np.int32))
        mesh.polygons.foreach_set('use_smooth',np.ones(N,dtype=bool))
        mesh.update(calc_edges=True)
        if uv is not None:
            tex=mesh.uv_layers.new(name='Unwrap')
            values=uv[indices%len(positions)].copy()
            values[:,1]=1.-values[:,1]
            tex.uv.foreach_set('vector',values.ravel())
        if settings.get('pigment') and kind not in ('Cloud','River','Glow','Foam','Copper'):
            q=coords.reshape(-1,3)
            y=q[:,1]-31.
            z=80.-q[:,2]
            slope=4.4/60.
            c=1./math.hypot(1.,slope)
            uvq=np.stack([1890.*q[:,0],-1890.*(y+slope*z)*c,(z-slope*y)*c],axis=1)
            brush=mesh.attributes.new(name='BrushUVQ',type='FLOAT_VECTOR',domain='POINT')
            brush.data.foreach_set('vector',uvq.astype(np.float32,copy=False).ravel())
        pig=mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        rgba=np.ones((len(pts),4),np.float32)
        rgba[:,:3]=(col[None,:,:]*tint[sl,None,:]).reshape(-1,3)
        pig.data.foreach_set('color',rgba.ravel())
        if kind not in ('Pine','Grass'):
            mesh.normals_split_custom_set_from_vertices(normals)
        mesh.materials.append(material(kind,source))
        o=bpy.data.objects.new(obj['name'],mesh)
        collection(kind).objects.link(o)
        converted+=N
for obj in doc['nodes']:readmesh(obj)
assert converted==doc['extras']['triangles']
print('Scene built',converted,flush=True)
sc['Triangles']=converted
cams={}
for row in doc['extras']['views']:
    key=row['n']
    data=bpy.data.cameras.new(name+' %04d'%key)
    data.sensor_fit='VERTICAL'; data.sensor_height=24.
    data.lens=12/math.tan(math.radians(doc['extras']['fov']/2))
    data.clip_start=settings.get('near',.16);data.clip_end=settings.get('far',690)
    cam=bpy.data.objects.new(data.name,data)
    cam.location=xyz(row['eye'])
    cam.rotation_euler=(xyz(row['target'])-cam.location).to_track_quat('-Z','Y').to_euler()
    collection('Cameras').objects.link(cam)
    cams[key]=cam
sc.camera=cams[0]
if valley:
    # Open the review file on its source camera with the embedded pigments.
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D':continue
            space=area.spaces.active
            space.camera=sc.camera
            space.region_3d.view_perspective='CAMERA'
            space.region_3d.view_camera_zoom=15
            space.shading.type='SOLID'
            space.shading.color_type='VERTEX'
            space.overlay.show_overlays=False
            space.clip_end=1600
sc.view_layers[0].use_pass_mist=True
sc.world.mist_settings.start=settings.get('mist',[24.,226.])[0]
sc.world.mist_settings.depth=settings.get('mist',[24.,226.])[1]
sc.world.mist_settings.falloff='LINEAR'
sc.render.use_compositing=True
t=bpy.data.node_groups.new('Atmospheric perspective','CompositorNodeTree')
sc.compositing_node_group=t
t.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
layers=node('CompositorNodeRLayers',-720,220)
atmos=node('ShaderNodeMix',-370,80)
atmos.data_type='RGBA'
blurDistance=remap(-555,-115,layers.outputs['Mist'],0.,1.,0.,settings.get('haze',.64))
put(atmos,0,blurDistance)
put(atmos,6,layers.outputs['Image'])
put(atmos,7,(*settings.get('air',[1.01,1.27,1.61]),1))
bloom=node('CompositorNodeGlare',-120,80)
put(bloom,'Type','Fog Glow')
put(bloom,'Quality','High')
put(bloom,'Threshold',1.68 if valley else 2.65 if finish else 1.7)
put(bloom,'Strength',settings.get('bloom',.12))
put(bloom,'Image',atmos.outputs[2])
image=bloom.outputs[0]
if valley:
    hue=node('CompositorNodeHueSat',160,80)
    put(hue,'Image',image)
    put(hue,'Saturation',1.114)
    image=hue.outputs[0]
put(node('NodeGroupOutput',420,80),0,image)
sc.render.filepath='//'+name+'.png'
sc.render.use_persistent_data=False
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/(name+'.blend')),compress=True)
sc.render.use_persistent_data=len(shots)>1
for key in shots:
    sc.camera=cams[key]
    sc.render.filepath=str(root/((name if 'id' in settings else '%04d'%key)+'.png'))
    bpy.ops.render.render(write_still=True)
    print('Saved',key,flush=True)
