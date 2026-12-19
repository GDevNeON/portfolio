"""Blender 5.x | non-destructive detail and lighting pass for nine survey cameras.
From workspace: blender -b --factory-startup --disable-autoexec --python-exit-code 1
-P portfolio/tools/atelier/finish.py -- <destination> <percent> <samples> 1 2 ... 9
No reads from reference imagery. Material detail stays in object/world coordinates.
"""
import bpy, math, random, sys, json, time
import numpy as np
from mathutils import Vector
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]/'art-source/revisions/source-fidelity-v2'
FILES = ['A01-r6','A02-r6','A03-r6','A04-r5','contact-fit-v1/A05-fit-r07',
         'contact-fit-v1/r06','source-match','contact-fit-v1/r07','contact-fit-v1/r04']
# Mesh groups. Never extend silhouettes of figures or sensitive foliage.
RELIEF = {
 1: ('05 •','06b •','09 •','14 •','15 •','22 •','28 •'),
 2: ('02 •','04 •','05 •','06 •','07 •','09 •','13 •'),
 3: ('07 •','08 •','09 •','10 •','10a •','20a •'),
 4: ('12 •','13 •','14 •'),
 5: ('07 •','08 •','22 •','23 •','27 •','33 •','40 •','47 •'),
 6: ('02 | Port','02 | Starboard','04 | Basalt','06 | Jaw','07 | East'),
 7: ('04 | Meridian','05 | Below','06 | The promenade','12 | South current | outer'),
 8: ('03 | Broken','05 | Outfall | leaning','05 | Quartz garden','05 | East | great','05 | Gallery'),
 9: ('05 | Great keep','11 | Return','12 | Lane | turf','13 | East wall | glazed','13 | Retreat | old')
}
# Centres and half extents for local weather, in the survey's film coordinates.
# Depth comes from the actual intersected scene. Volumes stay put in the second view.
WEATHER = {
 1:[(1026,64,82,83,1.45),(1142,95,72,50,.96),(465,46,112,98,1.2),(1454,450,104,56,.8)],
 2:[(309,798,102,58,.22)],
 3:[(463,436,145,188,.52),(708,408,171,101,.38)],
 4:[(513,526,166,128,1.55),(673,574,158,93,.85),(713,939,173,176,.6),(319,1078,195,137,.87),(953,1347,165,90,.57)],
 5:[(331,167,85,88,.44),(843,187,117,79,.36)],
 6:[(229,386,208,59,.46),(847,391,162,63,.51)],
 7:[(557,132,140,127,1.36),(474,215,115,68,.56),(938,304,87,35,.83),(642,808,204,143,.9),(978,895,153,109,.81),(1254,783,131,68,.62)],
 8:[(1545,104,162,85,.9),(1536,475,113,86,.22),(1269,577,137,88,.33),(399,492,75,64,.42)],
 9:[(573,645,240,78,.49),(1271,597,191,85,.49)]
}
WARM = [(1.12,.84,.86),(1,.94,.81),(.72,.93,1),(.97,1,1),(.91,.98,1),
        (1,.94,.88),(.92,.96,1),(.82,.92,1),(.7,.94,1)]

def node(t, kind, x, y):
    n=t.nodes.new(kind)
    n.location=(x,y)
    return n

def cloud(sc, coords, tint, index):
    x,y,rx,ry,tau=coords
    cam=sc.camera
    frame=cam.data.view_frame(scene=sc)
    u,v=x/sc.render.resolution_x,1-y/sc.render.resolution_y
    p=frame[2].lerp(frame[1],u).lerp(frame[3].lerp(frame[0],u),v)
    ray=cam.matrix_world.to_quaternion() @ p.normalized()
    ok,hit,*_=sc.ray_cast(bpy.context.evaluated_depsgraph_get(),cam.location,ray)
    if not ok: return
    d=(hit-cam.location).length
    unit=d*(frame[1]-frame[2]).length/(sc.render.resolution_x*p.length)
    thickness=min(d*.055,ry*unit*.54)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=hit-ray*thickness*1.12)
    o=bpy.context.object
    o.name='Atmosphere | %02d'%index
    o.scale=(rx*unit,thickness,ry*unit)
    o.rotation_euler.z=math.atan2(-ray.x,ray.y)
    o.visible_shadow=False
    mat=bpy.data.materials.new(o.name)
    mat.use_nodes=True
    o.data.materials.append(mat)
    t=mat.node_tree
    t.nodes.clear()
    link=t.links.new
    pos=node(t,'ShaderNodeTexCoord',-1050,0).outputs['Object']
    noise=node(t,'ShaderNodeTexNoise',-820,230)
    link(pos,noise.inputs[0])
    noise.inputs['Scale'].default_value=2.65
    noise.inputs['Detail'].default_value=4
    noise.inputs['Roughness'].default_value=.63
    radius=node(t,'ShaderNodeVectorMath',-820,-150)
    radius.operation='LENGTH'
    link(pos,radius.inputs[0])
    def op(mode,a,b,x,y):
        n=node(t,'ShaderNodeMath',x,y)
        n.operation=mode
        link(a,n.inputs[0])
        if isinstance(b,(int,float)): n.inputs[1].default_value=b
        else: link(b,n.inputs[1])
        return n.outputs[0]
    boundary=op('MULTIPLY',radius.outputs['Value'],.64,-610,-150)
    core=op('SUBTRACT',noise.outputs[0],boundary,-397,86)
    density=op('MULTIPLY',op('MAXIMUM',core,0,-177,86),tau*1.92/thickness,35,86)
    # Equal extinction and radiance profiles, so detail survives through thin edges.
    absorption=node(t,'ShaderNodeVolumeAbsorption',252,-100)
    absorption.inputs[0].default_value=(0,0,0,1)
    link(density,absorption.inputs[1])
    light=node(t,'ShaderNodeEmission',252,165)
    light.inputs[0].default_value=(*tint,1)
    link(density,light.inputs[1])
    union=node(t,'ShaderNodeAddShader',500,60)
    link(light.outputs[0],union.inputs[0])
    link(absorption.outputs[0],union.inputs[1])
    link(union.outputs[0],node(t,'ShaderNodeOutputMaterial',720,60).inputs['Volume'])
    if hasattr(mat.cycles,'volume_step_rate'): mat.cycles.volume_step_rate=.15

def relief(sc, o, rng, scene):
    """Split selected long facets into irregular triangular bevels with buried roots.
    Work in local space, sampling the inherited corner colour. No loose decals."""
    mesh=o.data
    if not mesh.color_attributes: return 0
    attr=mesh.color_attributes[0]
    verts=[]; faces=[]; colors=[]
    cam=o.matrix_world.inverted() @ sc.camera.location
    lens=sc.camera.data
    focal=lens.lens*(sc.render.resolution_y/lens.sensor_height if lens.sensor_fit=='VERTICAL' else sc.render.resolution_x/lens.sensor_width)
    order=list(range(len(mesh.polygons)))
    rng.shuffle(order)
    for ix in order[:6500]:
        face=mesh.polygons[ix]
        toward=cam-face.center
        normal=face.normal.copy()
        if normal.dot(toward)<0: normal.negate()
        if normal.dot(toward)<.16*toward.length: continue
        pixel=toward.length/focal
        if face.area<4.5*pixel**2: continue
        a,b,c=[mesh.vertices[i].co.copy() for i in face.vertices[:3]]
        a,b,c=max(((a,b,c),(b,c,a),(c,a,b)),key=lambda s:(s[1]-s[0]).length_squared)
        size=(b-a).length/pixel
        if size<3 or size>155: continue
        col=attr.data[face.loop_start if attr.domain=='CORNER' else face.vertices[0]].color
        color=Vector(col[:3])
        if color.length<.042: continue
        lift=normal*pixel*min(1.55,size*.064)*rng.uniform(.58,1.12)
        p=a.lerp(b,rng.uniform(.04,.31))
        q=a.lerp(b,rng.uniform(.64,.96))
        r=p.lerp(c,rng.uniform(.26,.65))
        s=q.lerp(c,rng.uniform(.13,.44))
        mid=(p+q+s+r)*.25
        k=len(verts)
        verts.extend([p-lift*.14,q-lift*.14,s-lift*.19,r-lift*.21,mid+lift,mid-lift])
        for i in range(4):
            j=(i+1)%4
            faces.extend([(k+i,k+j,k+4),(k+j,k+i,k+5)])
            edge=(verts[k+j]-verts[k+i]).normalized()
            shade=max(.48,1.04+edge.cross(normal).dot(Vector((-.57,-.24,.78)))*.49)
            hue=Vector((1.07,.99,1.02)) if shade>1 else Vector((.86,.93,1.06))
            colors.extend([(*(color*shade*1.0 * hue),1),(*(color*.62),1)])
        if len(verts)>=2400: break
    if not faces: return 0
    data=bpy.data.meshes.new('Cut returns')
    data.from_pydata(verts,[],faces)
    ink=data.color_attributes.new(name='Cut',type='FLOAT_COLOR',domain='CORNER')
    ink.data.foreach_set('color',[v for color in colors for _ in range(3) for v in color])
    m=bpy.data.materials.get('Hewn | facet return')
    if not m:
        m=bpy.data.materials.new('Hewn | facet return')
        m.use_nodes=True
        t=m.node_tree
        t.nodes.clear()
        n=node(t,'ShaderNodeVertexColor',-450,0)
        n.layer_name='Cut'
        e=node(t,'ShaderNodeEmission',-200,0)
        t.links.new(n.outputs[0],e.inputs[0])
        t.links.new(e.outputs[0],node(t,'ShaderNodeOutputMaterial',60,0).inputs[0])
    data.materials.append(m)
    child=bpy.data.objects.new('Relief | '+o.name,data)
    sc.collection.objects.link(child)
    child.parent=o
    return len(verts)//6

def eaves(sc,rng):
    """Stepped, stagger-bond slate roof over the eastern return.
    Survey coordinates use positive optical depth along the fixed camera axis.
    Each roof course overhangs the timber beam and beds into the next."""
    cam=sc.camera
    frame=cam.data.view_frame(scene=sc)
    def world(x,y,d):
        u,v=x/1920,1-y/476
        p=frame[2].lerp(frame[1],u).lerp(frame[3].lerp(frame[0],u),v)
        return cam.matrix_world @ (p*(-d/p.z))
    verts=[]; faces=[]; colors=[]
    def beam(quad,depth,color):
        i=len(verts)
        verts.extend(world(*p) for p in quad)
        verts.extend(world(x,y+depth*.68,d+depth) for x,y,d in quad)
        for indices,value in [((0,1,2,3),1),((7,6,5,4),.43),((0,4,5,1),.27),
                              ((1,5,6,2),.35),((2,6,7,3),.42),((3,7,4,0),1.38)]:
            faces.append(tuple(i+j for j in indices))
            colors.extend([(*(Vector(color)*value),1)]*4)
    # A deep wall plate meets the gallery, with two projecting brackets.
    beam([(1812,276,98),(1973,286,100),(1975,301,100),(1812,290,98)],20,(.021,.029,.037))
    for x in (1823,1881,1938):
        beam([(x,288,98),(x+12,289,98),(x+8,314,108),(x-3,311,108)],10,(.032,.04,.049))
    def roof(u,v):
        return (1810+114*v+u*(172-89*v),275-75*v+u*10+3*v*v,96+14*v+2*u)
    beam([roof(0,0),roof(1,0),roof(1,1),roof(0,1)],4,(.009,.014,.018))
    for j in range(12):
        n=14-j//2
        for k in range(n+1):
            u=max(0,(k-.5*(j%2))/n)
            end=min(1,u+.986/n)
            if k==0 and j%2: end=.489/n
            if u>=end: continue
            v=(j-.18)/12
            quad=[roof(u,v),roof(end,v),roof(end,v+.102),roof(u,v+.102)]
            tone=rng.uniform(.75,1.24)*(.93+.18*j/12)
            beam([(x,y-.82,d-(1.32 if i<2 else .41)) for i,(x,y,d) in enumerate(quad)],
                 1.32,(.017*tone,.033*tone,.041*tone))
    data=bpy.data.meshes.new('East gallery | slate and timber')
    data.from_pydata(verts,[],faces)
    attr=data.color_attributes.new(name='Cut',type='FLOAT_COLOR',domain='CORNER')
    attr.data.foreach_set('color',[c for color in colors for c in color])
    data.materials.append(bpy.data.materials['Hewn | facet return'])
    obj=bpy.data.objects.new(data.name,data)
    sc.collection.objects.link(obj)

def bend_shale(sc,meshes):
    # Continuous shear with compact support, so both banks stay attached.
    cam=sc.camera
    focal=cam.data.lens*sc.render.resolution_y/cam.data.sensor_height
    for o in meshes:
        if not o.name.startswith(('08 •','09 •','10 •','10a •','23 •')): continue
        local=cam.matrix_world.inverted() @ o.matrix_world
        inv=local.inverted()
        for vertex in o.data.vertices:
            point=local @ vertex.co
            if point.z>=0: continue
            pixel=-point.z/focal
            x=500+point.x/pixel
            y=666.5-point.y/pixel
            if not (535<x<750 and 794<y<1002): continue
            w=math.sin(math.pi*(x-535)/215)**2*math.sin(math.pi*(y-794)/208)**2
            point.y+=pixel*18*w
            point.x+=pixel*22*w
            point.z-=.25*w
            vertex.co=inv @ point
        o.data.update()

def arcade(sc):
    """Two recessed rows of solid voussoirs following the original masonry."""
    verts=[]; faces=[]; colours=[]
    for cx,cy,rx,ry,d,count in [(1443,817,29,19,-269,17),(1447,819,16,14,-280,11)]:
        def stone(t,r,depth):
            k=(1+depth/2880)*.01
            return ((cx+(rx+r)*math.cos(t)-960)*k,depth*.01,
                    (471.5-cy+(ry+r)*math.sin(t))*k)
        for j in range(count):
            t0=(j+.028)*math.pi/count
            t1=(j+.983)*math.pi/count
            i=len(verts)
            cap=3.1 if j==count//2 else 1.83
            for depth in [d,d+11]:
                for t,r in [(t0,-2.3),(t1,-2.3),(t1,cap),(t0,cap)]:
                    verts.append(stone(t,r,depth))
            key=(.84+.33*math.cos(t0)+.1*math.sin(j*12.1))*(1 if rx>20 else .6)
            for corners,f in [((0,1,2,3),1),((4,7,6,5),.4),((0,4,5,1),.28),
                              ((1,5,6,2),.43),((2,6,7,3),1.2),((3,7,4,0),.69)]:
                faces.append(tuple(i+v for v in corners))
                colours.extend([(.39*key*f,.38*key*f,.31*key*f,1)]*4)
    data=bpy.data.meshes.new('Arcade | recessed voussoirs')
    data.from_pydata(verts,[],faces)
    attr=data.color_attributes.new(name='Cut',type='FLOAT_COLOR',domain='CORNER')
    attr.data.foreach_set('color',[v for c in colours for v in c])
    data.materials.append(bpy.data.materials['Hewn | facet return'])
    sc.collection.objects.link(bpy.data.objects.new(data.name,data))

def local_colour(meshes,scene):
    """Retain the commissioned pigments. Break uniform bands on specific solids.
    Work per corner so hard edges retain distinct front and return colours."""
    targets={
        5: ('22 •','24 •','27 •','33 •','47 •','65 |'),
        6: ('03 | Tail vanes','06 | Aureole'),
        7: ('07 | High current','10 | Near sea','04 | Meridian'),
        8: ('12 | White valley','01 | Shaped upper','06 | Outfall | two curtains','08 | Western spray'),
        9: ('13 | East wall | glazed','11 | Return','11 | Hillside lodges | tucked','05 | Great keep | cold wall'),
    }
    for o in meshes:
        if not o.name.startswith(targets.get(scene,())): continue
        mesh=o.data
        attr=mesh.color_attributes[0]
        def read(data,field,width):
            values=np.empty(len(data)*width,dtype=np.float32)
            data.foreach_get(field,values)
            return values.reshape((-1,width))
        positions=read(mesh.vertices,'co',3)
        normals=read(mesh.vertices,'normal',3)
        if attr.domain=='CORNER':
            ix=np.empty(len(mesh.loops),dtype=np.int32)
            mesh.loops.foreach_get('vertex_index',ix)
            positions=positions[ix]
            normals=normals[ix]
        pigment=read(attr.data,'color',4)
        rgb=pigment[:,:3]
        # Object-space turbulence. Directional features follow the geometry
        # through parallax, with no camera-coordinate masks.
        x,y,z=(positions-np.min(positions,axis=0)).T/np.maximum(np.ptp(positions,axis=0)[:,None],.001)
        key=np.clip(normals@np.array([-.54,-.21,.81]),0,1)
        flow=np.sin(x*39+y*17+z*23+1.71*np.sin(y*37-z*12))
        fissures=np.sin(x*89-z*32+flow*2.8)
        if scene==5:
            moss=np.clip((rgb[:,1]-rgb[:,2])*7,0,1)
            exposed=np.clip(.67-flow*.53+fissures*.26-key*.39,0,1)*moss
            rgb[:]*=1-exposed[:,None]*np.array([.59,.64,.09])
            rgb[:]+=exposed[:,None]*np.array([.012,.016,.033])
        elif scene==6:
            if 'Aureole' in o.name:
                rgb[:]*=(.61+.16*key+.13*z)[:,None]*np.array([1,1.02,1.23])
            else:
                rgb[:]*=(.78+.18*key+.09*z+.035*flow)[:,None]
                rgb[:]+=np.array([.045,.051,.063])
        elif scene==7:
            if 'Meridian' in o.name:
                rgb[:]*=np.array([1.08,.94,.78])
            else:
                ridge=np.clip(.66*key+.24*flow+.17*fissures,0,1)
                rgb[:]*=(.84+.38*ridge+.11*z)[:,None]
                rgb[:]+=np.maximum(0,ridge-.42)[:,None]**2*np.array([.33,.31,.29])
        elif scene==8:
            if 'Outfall' in o.name:
                core=np.exp(-((x-.29+z*.064+flow*.025)/.205)**2)
                rgb[:]*=(.69+.47*core+.08*flow)[:,None]
                rgb[:]+=np.array([.016,.057,.11])
            else:
                shadow=np.clip(.78-.43*key-.52*z+.17*flow+.06*fissures,0,.87)
                rgb[:]*=1-shadow[:,None]*np.array([.46,.39,.105])
        elif scene==9:
            if 'urn' in o.name:
                # The wall and three vessels share one object. Select only the
                # two near the door, in the survey units from A09/lane.py.
                u=960+positions[:,0]*100/(1+positions[:,1]/28.8)
                for center,tint in [(1571,[.61,1.07,1.87]),(1595,[1.31,1.09,.82])]:
                    sel=np.abs(u-center)<12.4
                    rgb[sel]*=np.array(tint)*(.69+.29*z+.34*key)[sel,None]
            elif 'recess' in o.name or 'tucked' in o.name or 'alcove' in o.name:
                rgb[:]*=np.array([.62,.69,.79])
            else:
                rgb[:]*=(.87+.35*key+.06*flow)[:,None]
                rgb[:]+=key[:,None]**3*np.array([.08,.068,.056])
        attr.data.foreach_set('color',pigment.ravel())

def shade(m,scene):
    if not m.node_tree: return
    t=m.node_tree
    e=next((n for n in t.nodes if n.type=='EMISSION'),None)
    if not e or not e.inputs[0].links: return
    source=e.inputs[0].links[0].from_socket
    label=m.name.lower()
    air=any(key in label for key in ('cloud','mist','upper air','vapor','spindrift','wind shear','cumulus','spray','leeward','anvil','sun breaks','sea dust'))
    if 'sky' in label or 'upper air' in label or 'aura' in label: return
    rock=any(key in label for key in ('arch','basalt','shale','stone','quartz','crown','vug','keep','palace','gate','enamel','rift','gallery','chalk','scarp','aureole','strata','glass','shoulder','ravine'))
    sheen=any(key in label for key in ('wing','glass','crystal','salt','gold','keel','enamel','water','falls','gills','pearl','silk','fluting'))
    x=e.location.x
    y=e.location.y-970
    def add(kind,dx,dy): return node(t,'ShaderNode'+kind,x+dx,y+dy)
    link=t.links.new
    g=add('NewGeometry',-1450,0)
    normal=g.outputs['Normal']
    n=add('VectorMath',-1200,100)
    n.operation='DOT_PRODUCT'
    n.inputs[1].default_value=Vector((-.65 if scene!=2 else .6,-.12,.75)).normalized()
    link(normal,n.inputs[0])
    ramp=add('ValToRGB',-962,120)
    link(n.outputs['Value'],ramp.inputs[0])
    dark=(.74,.8,.94,1) if rock else (.85,.89,.98,1)
    light=(1.29,1.17,1.07,1) if rock else (1.15,1.11,1.04,1)
    if scene==1 and any(s in label for s in ('aureole','blue skirt','strata','fluting')):
        dark=(.93,.94,1.23,1); light=(1.59,1.29,1.45,1)
    if air:
        dark=(.79,.89,.99,1); light=(1.07,1.05,1.02,1)
    if scene==3 and 'scarp' in label: light=(.97,.89,1.06,1)
    if scene==5 and any(s in label for s in ('lichen','meadow','fern','verge','green stone')):
        dark=(.58,.66,.69,1);light=(1.13,1.11,1.08,1)
    ramp.color_ramp.elements[0].color=dark
    ramp.color_ramp.elements[1].color=light
    ramp.color_ramp.elements[1].position=.85
    def mix(mode,fac,a,b,dx,dy):
        z=add('MixRGB',dx,dy)
        z.blend_type=mode
        for i,inp in enumerate((fac,a,b)):
            if isinstance(inp,(float,int,tuple)): z.inputs[i].default_value=inp
            else: link(inp,z.inputs[i])
        return z.outputs[0]
    result=mix('MULTIPLY',.89,source,ramp.outputs[0],-619,370)
    if (rock or sheen or air) and not (scene==1 and ('palace road' in label or 'river terraces' in label)):
        tex=add('TexCoord',-1440,-430)
        scale=add('VectorMath',-1200,-430)
        scale.operation='MULTIPLY'
        scale.inputs[1].default_value=(1.35,1.3,.58) if sheen else (1,1,2.31)
        link(tex.outputs['Generated'],scale.inputs[0])
        noise=add('TexNoise',-980,-430)
        link(scale.outputs[0],noise.inputs[0])
        noise.inputs['Scale'].default_value=12 if air else (9 if scene==1 else 31)
        noise.inputs['Detail'].default_value=3.6
        noise.inputs['Distortion'].default_value=.24
        grain=add('ValToRGB',-720,-430)
        link(noise.outputs[0],grain.inputs[0])
        grain.color_ramp.elements[0].position=.34
        grain.color_ramp.elements[0].color=(.63,.73,.84,1) if rock else (.84,.9,.96,1)
        grain.color_ramp.elements[1].position=.66
        grain.color_ramp.elements[1].color=(1.32,1.21,1.13,1) if rock else (1.17,1.13,1.09,1)
        result=mix('MULTIPLY',.44 if scene==1 else .76,result,grain.outputs[0],-350,300)
        if scene==4 and air and not any(n.type=='BSDF_TRANSPARENT' for n in t.nodes):
            # Preserve the lit body. Only the grazing rim admits the blue behind.
            out=next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL')
            surface=out.inputs['Surface'].links[0].from_socket
            falloff=add('LayerWeight',-250,-615)
            falloff.inputs['Blend'].default_value=.35
            edge=add('Math',-30,-595)
            edge.operation='MULTIPLY'
            link(falloff.outputs['Facing'],edge.inputs[0])
            link(noise.outputs[0],edge.inputs[1])
            mixcloud=add('MixShader',470,700)
            link(edge.outputs[0],mixcloud.inputs[0])
            link(surface,mixcloud.inputs[1])
            link(add('BsdfTransparent',220,520).outputs[0],mixcloud.inputs[2])
            link(mixcloud.outputs[0],out.inputs['Surface'])
    if not air:
        ao=add('AmbientOcclusion',-340,-90)
        ao.samples=2
        ao.inputs['Distance'].default_value=[2.3,.47,.59,.32,.92,.22,.28,.36,.33][scene-1]
        result=mix('MULTIPLY',.31 if rock else .18,result,ao.outputs['AO'],-80,270)
    if sheen or (scene==1 and rock):
        fr=add('LayerWeight',-95,-220)
        fr.inputs[0].default_value=.38
        glow=(.042,.068,.072,1) if scene!=1 else (.105,.053,.071,1)
        result=mix('ADD',fr.outputs['Facing'],result,glow,122,250)
    link(result,e.inputs[0])

def composite(sc,scene):
    tree=bpy.data.node_groups.new('Light | highlight diffusion','CompositorNodeTree')
    sc.compositing_node_group=tree
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    render=node(tree,'CompositorNodeRLayers',-660,0)
    grade=node(tree,'CompositorNodeHueSat',-420,0)
    grade.inputs['Saturation'].default_value=[1.075,1.03,.96,1.02,.98,1.085,1.12,1.035,1.11][scene-1]
    grade.inputs['Value'].default_value=[1.012,1.02,1.018,1,1.04,1.02,1.01,1.03,1.04][scene-1]
    tree.links.new(render.outputs['Image'],grade.inputs['Image'])
    bloom=node(tree,'CompositorNodeGlare',-120,0)
    bloom.inputs['Type'].default_value='Fog Glow'
    bloom.inputs['Quality'].default_value='High'
    for key,value in [('Threshold',.79),('Strength',.095 if scene!=1 else .17),('Size',.29)]:
        if key in bloom.inputs: bloom.inputs[key].default_value=value
    tree.links.new(grade.outputs[0],bloom.inputs[0])
    tree.links.new(bloom.outputs[0],node(tree,'NodeGroupOutput',200,0).inputs[0])
    sc.render.use_compositing=True

def run(scene,dest,percent,samples):
    name='A0'+str(scene)
    start=time.time()
    src=BASE/name/(FILES[scene-1]+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(src),load_ui=False)
    sc=bpy.context.scene
    cam=sc.camera
    rng=random.Random(8203+scene)
    meshes=[o for o in sc.objects if o.type=='MESH' and not o.hide_render]
    for m in list(bpy.data.materials):
        if m.users: shade(m,scene)
    if scene==3: bend_shale(sc,meshes)
    local_colour(meshes,scene)
    facets={o.name:relief(sc,o,rng,scene) for o in meshes if o.name.startswith(RELIEF[scene])}
    if scene==1: eaves(sc,rng)
    if scene==9: arcade(sc)
    print(name,'relief',sum(facets.values()),flush=True)
    for i,coord in enumerate(WEATHER[scene]):
        cloud(sc,coord,WARM[scene-1],i)
    composite(sc,scene)
    sc.render.threads_mode='FIXED'
    sc.render.threads=5
    sc.render.resolution_percentage=percent
    sc.cycles.samples=samples
    sc.cycles.use_denoising=True
    sc.cycles.denoiser='OPENIMAGEDENOISE'
    sc.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
    sc.cycles.use_adaptive_sampling=True
    sc.cycles.adaptive_threshold=.028
    sc.cycles.adaptive_min_samples=min(6,samples)
    sc.cycles.volume_max_steps=48
    sc.cycles.volume_step_rate=1.5
    sc.render.image_settings.file_format='PNG'
    sc.render.filepath='//'+name+'.png'
    sc.render.use_border=False
    cam0=cam.matrix_world.copy()
    # A second physical camera with modest lateral travel, no hidden collections.
    oblique=cam.copy()
    oblique.data=cam.data.copy()
    oblique.name='Inspection | offset'
    sc.collection.objects.link(oblique)
    travel=[5.7,.52,.76,1.38,1.45,.99,1.37,1.42,1.27][scene-1]
    oblique.location.x+=travel
    target=cam0 @ Vector((0,0,-[205,16,16,51,45,27,39,41,39][scene-1]))
    oblique.rotation_euler=(target-oblique.location).to_track_quat('-Z','Y').to_euler()
    sc['Original file']=str(src.relative_to(BASE))
    sc['Review status']='Candidate | composition locked, detail unapproved'
    bpy.context.preferences.filepaths.save_version=0
    if percent==100:
        bpy.ops.wm.save_as_mainfile(filepath=str(dest/(name+'.blend')),compress=True)
    for angle,obj in [('front',cam),('offset',oblique)]:
        sc.camera=obj
        if angle=='offset':
            if percent<100: break
            sc.render.resolution_percentage=62
            sc.cycles.samples=5
        sc.render.filepath=str(dest/(name+('' if angle=='front' else '-offset')+'.png'))
        bpy.ops.render.render(write_still=True)
    data=dict(id=name,input=str(src.relative_to(BASE)),size=[sc.render.resolution_x,sc.render.resolution_y],
              frontSamples=samples,seconds=round(time.time()-start,1),meshCount=len(meshes),
              survey=list(cam.location),offset=list(oblique.location),facets=facets,weather=len(WEATHER[scene]))
    (dest/(name+'.json')).write_text(json.dumps(data,indent=2),encoding='utf8')
    print('DONE',name,data['seconds'],flush=True)

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    folder=Path(args[0]).resolve()
    folder.mkdir(exist_ok=True,parents=True)
    for number in args[3:]: run(int(number),folder,int(args[1]),int(args[2]))

