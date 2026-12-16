"""Painter's atelier for the A06-A09 still proposals. Blender 5.3, Z-up.
No source image or billboard is part of a scene. A projected design grid is used
only to block real objects in space. Side views use the same mesh, not a warp.
"""
import bpy
import numpy as np
import argparse
import hashlib
import json
import random
import sys
import time
from datetime import datetime, timezone
from functools import lru_cache
from math import atan2, cos, sin, sqrt, pi, tau, exp, degrees, atan, radians
from mathutils import Vector as V, Matrix
from pathlib import Path

D = 28.0
MID = 5.0
APP = Path(__file__).resolve().parents[3]
PAINT = {}
CURRENT = None
R = random.Random(0)
u = R.uniform
pick = R.choice


def sat(t):
    return min(1., max(0., t))


@lru_cache(None)
def rgb(code):
    if not isinstance(code, str):
        return code
    return tuple(int(code[k:k+2], 16) / 255 for k in (0, 2, 4))


def tint(a, b, t):
    t = sat(t)
    return tuple(x + (y-x)*t for x,y in zip(rgb(a), rgb(b)))


def tone(col, base, t):
    return tuple(tint(c, base, t) for c in col) if is_duo(col) else tint(col, base, t)


def is_duo(col):
    return not isinstance(col, str) and len(col) == 2


def aim(x, depth, z):
    """3D offset for a mark in the undollied 20-wide composition."""
    s = 1 + depth/D
    return V((x*s, depth, MID+(z-MID)*s))


def sideway(start, end, f):
    return V(start).lerp(V(end),f)


def offset(p, x=0, y=0, z=0):
    return V(p)+V((x,y,z))


def group(name, surface="gouache", feature=False):
    global CURRENT
    CURRENT = (name,surface,feature)


def mesh(verts, faces, col, smooth=True, paints=None):
    """Batch only like elements. Preserve independently editable named groups."""
    v, f, inks, lights, soft = PAINT.setdefault(CURRENT, ([], [], [], [], []))
    n=len(v)
    v.extend(verts)
    f.extend(tuple(n+j for j in face) for face in faces)
    soft.extend([smooth]*len(faces))
    if paints is None:
        shadow, sun = col if is_duo(col) else (col, col)
        inks.extend([rgb(shadow)]*len(verts))
        lights.extend([rgb(sun)]*len(verts))
    else:
        for c in paints:
            a,b=c if is_duo(c) else (c,c)
            inks.append(rgb(a)); lights.append(rgb(b))


@lru_cache(None)
def circle(n):
    return tuple((cos(i*tau/n), sin(i*tau/n)) for i in range(n))


@lru_cache(None)
def rings(n, rows, cap=True):
    faces=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)
           for i in range(rows-1) for j in range(n)]
    if cap:
        faces.extend([tuple(reversed(range(n))),tuple(range(n*(rows-1),n*rows))])
    return faces


def shell(p, profile, col, n=28, turn=0., rough=0., smooth=True, paints=None, matrix=None):
    """Stack radial profiles: z, rx, ry, dx, dy, rotation. A profile need not be concentric."""
    pts=[]
    p=V(p)
    fac=[1+u(-rough,rough) for _ in range(n)] if rough else [1]*n
    for layer in profile:
        z, rx = layer[:2]
        ry=layer[2] if len(layer)>2 else rx
        dx,dy=layer[3:5] if len(layer)>4 else (0,0)
        a=turn+(layer[5] if len(layer)>5 else 0)
        c,s=cos(a),sin(a)
        for j,(co,si) in enumerate(circle(n)):
            x=co*rx*fac[j]
            y=si*ry*fac[j]
            v=V((x*c-y*s+dx,y*c+x*s+dy,z))
            pts.append(p+(matrix@v if matrix is not None else v))
    mesh(pts,rings(n,len(profile)),col,smooth,
         None if paints is None else [color for color in paints for _ in range(n)])


def orb(p,r,col,n=16,m=10,rough=0.,rot=None,shade=None):
    r=(r,r,r) if isinstance(r,(float,int)) else r
    pts=[]; colors=[]
    p=V(p)
    phase=u(0.,tau) if rough else 0.
    for j in range(m+1):
        lat=pi*(j/m-.5)
        sine=sin(lat); width=max(.0005,cos(lat))
        for i,(co,si) in enumerate(circle(n)):
            x,y,z=width*co,width*si,sine
            h=1
            if rough:
                h+=rough*(.6*sin(6*x+2*y+phase)*sin(5*z-4*y)+
                          .3*sin(10*z+phase-7*x+6*y)+.1*sin(17*x+14*y-13*z))
            pt=V((x*r[0]*h,y*r[1]*h,z*r[2]*h))
            pts.append(p+(rot@pt if rot is not None else pt))
            if shade: colors.append(shade(x,y,z,h))
    mesh(pts,rings(n,m+1),col,True,colors if shade else None)


def curve(points, steps):
    pts=[V(p) for p in points]
    if steps<=1 or len(pts)<3:
        return pts
    out=[]
    for j in range(len(pts)-1):
        a,b,c,d=pts[max(0,j-1)],pts[j],pts[j+1],pts[min(len(pts)-1,j+2)]
        for i in range(steps):
            t=i/steps
            out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-3*c+d-a)*(t**3)))
    return out+[pts[-1]]


def ramp(a,t):
    f=sat(t)*(len(a)-1)
    j=min(int(f),len(a)-2)
    return a[j]+(a[j+1]-a[j])*(f-j)


def stroke(path, radius, col, n=7, steps=1, squash=1., axis=None, smooth=True, paints=None):
    """Transport a cross-section along a spine. Both end caps close the volume."""
    path=curve(path,steps); width=radius
    if isinstance(radius,(float,int)): width=(radius,radius)
    pts=[]; colors=[]
    ex=V(axis) if axis else None
    for j,p in enumerate(path):
        t=j/(len(path)-1); tangent=(path[min(j+1,len(path)-1)]-path[max(0,j-1)]).normalized()
        if ex is None or abs(ex.normalized().dot(tangent))>.999:
            ex=V((0.,0.,1.)) if abs(tangent.z)<.87 else V((1.,0.,0.))
        ex=(ex-tangent*ex.dot(tangent)).normalized()
        ey=tangent.cross(ex)
        r=max(.00002,ramp(width,t))
        for c,s in circle(n):
            pts.append(p+r*(c*ex+s*squash*ey))
            if paints: colors.append(paints(t,c,s))
    mesh(pts,rings(n,len(path)),col,smooth,colors if paints else None)


def band(p,rx,ry,r,col,start=0.,arc=tau,n=48,dip=0.,tilt=0.,sides=6):
    x,y,z=p
    path=[(x+rx*cos(a),y+ry*sin(a)*cos(tilt),z+ry*sin(a)*sin(tilt)+dip*cos(a))
          for a in (start+arc*i/n for i in range(n+1))]
    stroke(path,r,col,n=sides)


def curved_sail(span, width, points, col, paints, thick=.012):
    """Closed cambered membrane, ridged across each span; not a flat card."""
    verts=[]; faces=[]; colors=[]
    step=(width+1)*(span+1)
    for sign in (-1,1):
        for i in range(span+1):
            for j in range(width+1):
                s,t=i/span,j/width
                p=V(points(s,t)); p.z+=sign*thick*(.16+sin(pi*s)*sin(pi*t))
                verts.append(p); colors.append(paints(s,t,sign))
    for i in range(span):
        for j in range(width):
            k=i*(width+1)+j
            q=(k,k+width+1,k+width+2,k+1)
            faces.extend([tuple(reversed(q)),tuple(v+step for v in q)])
    ids=([i*(width+1) for i in range(span)]+list(range(span*(width+1),step-1))+
         [i*(width+1)+width for i in range(span,0,-1)]+list(range(width,0,-1)))
    for i,a in enumerate(ids):
        b=ids[(i+1)%len(ids)]; faces.append((a,b,b+step,a+step))
    mesh(verts,faces,col,True,colors)


def prism(p, size, col, ry=0., rz=0., bevel=.04):
    x,y,z=(j*.5 for j in size)
    e=min(x,y,z)*bevel
    mat=Matrix.Rotation(ry,3,'Y')@Matrix.Rotation(rz,3,'Z')
    path=[(-x+e,-y),(x-e,-y),(x,-y+e),(x,y-e),(x-e,y),(-x+e,y),(-x,y-e),(-x,-y+e)]
    pp=[V(p)+mat@V((a*k,b*k,h)) for h,k in [(-z,.975),(-z+e,1),(z-e,1),(z,.975)] for a,b in path]
    mesh(pp,rings(8,4),col,False)


def sunbeam(p,w,h,col):
    for dx,dz in ((w,0),(0,h)):
        stroke([offset(p,-dx,0,-dz),p,offset(p,dx,0,dz)],(.0001,.07*min(w,h),.0001),col,4)


def sculpt(name, vectors, polygons, ink, sun, soft, mat, feature):
    data=bpy.data.meshes.new(name)
    data.from_pydata(vectors,[],polygons)
    data.polygons.foreach_set("use_smooth",np.asarray(soft,dtype=np.bool_))
    for tag, colors in [('Pigment',ink),('Daylight',sun)]:
        attr=data.color_attributes.new(name=tag,type='BYTE_COLOR',domain='POINT')
        values=np.ones((len(vectors),4),dtype=np.float32)
        values[:,:3]=np.asarray(colors,dtype=np.float32)
        values=np.where(values <= .04045,values/12.92,((values+.055)/1.055)**2.4).astype(np.float32)
        attr.data.foreach_set("color",values.ravel())
    data.update()
    ob=bpy.data.objects.new(name,data)
    ob.data.materials.append(mat)
    # Pigment emits only to the camera. Prevent a second, noisy sky bounce.
    ob.visible_diffuse=False;ob.visible_glossy=False
    (EXTRA if feature else FORMS).objects.link(ob)
    if mat.name in ('Sky','Vapour','Halo'):
        ob.visible_shadow=False
    return ob


def pigment(style):
    """Ink in the occluded side, warm light on crests, counterstrokes in object space."""
    mat=bpy.data.materials.new(style.title())
    mat.use_nodes=True
    tree=mat.node_tree
    tree.nodes.clear()
    link=tree.links.new

    def node(kind,x,y):
        v=tree.nodes.new('ShaderNode'+kind); v.location=(x,y)
        return v

    def assign(input_socket,value):
        if isinstance(value,bpy.types.NodeSocket):
            link(value,input_socket)
        else:
            input_socket.default_value=value

    def mathnode(op,a,b,x,y):
        nd=node('Math',x,y); nd.operation=op
        assign(nd.inputs[0],a); assign(nd.inputs[1],b)
        return nd.outputs[0]

    def mix(mode,fac,a,b,x,y):
        m=node('Mix',x,y); m.data_type='RGBA'; m.blend_type=mode
        for dst,src in zip((m.inputs['Factor'],m.inputs[6],m.inputs[7]),(fac,a,b)):assign(dst,src)
        return m.outputs[2]

    def noise(v,scale,detail,x,y):
        nd=node('TexNoise',x,y); nd.noise_dimensions='3D'
        link(v,nd.inputs['Vector'])
        nd.inputs['Scale'].default_value=scale
        nd.inputs['Detail'].default_value=detail
        nd.inputs['Roughness'].default_value=.64
        nd.inputs['Distortion'].default_value=.27
        return nd.outputs['Fac']

    ink=node('Attribute',-290,650); ink.attribute_name='Pigment'
    sun=node('Attribute',-290,440); sun.attribute_name='Daylight'
    geom=node('NewGeometry',-1470,405)
    if style=='halo':
        color=ink.outputs['Color']
    else:
        mult=node('VectorMath',-1260,-100); mult.operation='MULTIPLY'
        link(geom.outputs['Position'],mult.inputs[0])
        mult.inputs[1].default_value={'sky':(.035,.04,.19),'vapour':(.91,1.12,1.4),
                                      'stone':(3.7,2.2,1.4),'grass':(4.,2.6,3.),
                                      'gold':(1.1,1.1,5.)}.get(style,(2.,2.4,3.7))
        broad=noise(mult.outputs[0],1.,3.5,-1040,-50)
        detail=noise(mult.outputs[0],5.5,2.5,-1040,-500)
        grain=mathnode('ADD',broad,detail,-800,-210)
        fleck=mathnode('SUBTRACT',grain,1.,-620,-210)
        weight={'sky':.16,'vapour':.30,'stone':.46,'grass':.57,'gold':.26}.get(style,.32)
        brush=mathnode('MULTIPLY',fleck,weight,-440,-220)
        gain=mathnode('ADD',brush,1.,-240,-220)
        dot=node('VectorMath',-1210,450); dot.operation='DOT_PRODUCT'
        link(geom.outputs['Normal'],dot.inputs[0]); dot.inputs[1].default_value=KEY
        t=mathnode('ADD',dot.outputs['Value'],brush,-890,410)
        t=mathnode('MULTIPLY',t,.5,-700,410)
        t=mathnode('ADD',t,.5,-525,410)
        grad=node('ValToRGB',-260,180)
        grad.color_ramp.interpolation='EASE'
        values={'gold':[(0.,.04),(.43,.115),(.55,.38),(.66,.46),(.78,.91),(.87,.66),(1.,1.)],
                'vapour':[(.0,.03),(.38,.23),(.59,.56),(.84,.95),(1.,1.)],
                'stone':[(.0,.015),(.4,.09),(.52,.21),(.66,.55),(.82,.85),(1.,1.)]
               }.get(style,[(0.,.02),(.38,.07),(.53,.27),(.64,.52),(.83,.91),(1.,1.)])
        elements=grad.color_ramp.elements
        for i,(position,val) in enumerate(values):
            e=elements[0] if i==0 else elements[-1] if i==len(values)-1 else elements.new(position)
            e.position=position; e.color=(val,val,val,1)
        link(t,grad.inputs['Fac'])
        selflit=style in ('sky','vapour','silk')
        m=mix('MIX',grad.outputs[0],ink.outputs['Color'],sun.outputs['Color'],75,495)
        if not selflit:
            m=mix('MIX',.225,m,ink.outputs['Color'],285,510)
        color=mix('MULTIPLY',1.,m,gain,500,510)
    emit=node('Emission',725,540)
    link(color,emit.inputs[0]); out=emit.outputs[0]
    if style not in ('sky','halo','silk','vapour'):
        diffuse=node('BsdfDiffuse',740,180)
        link(sun.outputs['Color'],diffuse.inputs[0]);diffuse.inputs['Roughness'].default_value=.45
        add=node('AddShader',950,430)
        link(out,add.inputs[0]);link(diffuse.outputs[0],add.inputs[1]);out=add.outputs[0]
    end=node('OutputMaterial',1170,440); link(out,end.inputs[0])
    if hasattr(mat.cycles,'emission_sampling'):
        mat.cycles.emission_sampling='NONE'
    return mat


def init(name, light, seed):
    global FORMS, EXTRA, KEY, SCENE, START
    START=time.monotonic()
    R.seed(seed)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    SCENE=s=bpy.context.scene
    s.name=name
    s.unit_settings.system="METRIC"
    s.render.engine='CYCLES'
    s.cycles.device='CPU';s.cycles.use_denoising=False
    s.cycles.use_adaptive_sampling=False;s.cycles.max_bounces=0
    s.cycles.seed=seed
    if hasattr(s.cycles,'light_sampling_threshold'):s.cycles.light_sampling_threshold=0.
    if hasattr(s.cycles,'use_light_tree'):s.cycles.use_light_tree=False
    s.render.threads_mode='FIXED';s.render.threads=3
    s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB'
    s.render.image_settings.color_depth='8';s.render.image_settings.compression=28
    s.render.film_transparent=False
    s.render.dither_intensity=.33
    s.view_settings.view_transform='Standard';s.view_settings.look='None'
    s.world=bpy.data.worlds.new('High atmosphere')
    s.world.color=(0.,0.,0.)
    FORMS=bpy.data.collections.new('01  |  Volumetric study')
    EXTRA=bpy.data.collections.new('02  |  Proposed extension - toggle')
    s.collection.children.link(FORMS);s.collection.children.link(EXTRA)
    KEY=V(light).normalized()
    sun=bpy.data.lights.new('Painted sun','SUN')
    sun.energy=.54;sun.angle=.018;sun.color=(1.,.966,.89)
    ob=bpy.data.objects.new(sun.name,sun)
    ob.location=KEY*12;ob.rotation_euler=(-KEY).to_track_quat('-Z','Y').to_euler()
    FORMS.objects.link(ob)


def camera(name,location,target,width):
    lens=bpy.data.cameras.new(name)
    lens.sensor_fit='HORIZONTAL';lens.sensor_width=36
    dist=(V(location)-V(target)).length
    lens.lens=36*dist/width
    lens.clip_start=.08;lens.clip_end=450.
    ob=bpy.data.objects.new(name,lens)
    ob.location=location
    ob.rotation_euler=(V(target)-V(location)).to_track_quat('-Z','Y').to_euler()
    FORMS.objects.link(ob)
    return ob


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inspect_png(path,w,h):
    """Read back the actual saved RGB PNG, not the floating render buffer."""
    img=bpy.data.images.load(str(path),check_existing=False)
    try:
        if tuple(img.size)!=(w,h):
            raise ValueError('Unexpected PNG dimensions')
        pix=np.empty(w*h*4,dtype=np.float32)
        img.pixels.foreach_get(pix)
        # Blender 5.3's byte-backed Image.pixels reports normalized file bytes.
        # Applying an sRGB transfer function again changes the A/B pixel count.
        if img.is_float:raise ValueError('Expected byte-backed RGB file')
        srgb=pix.reshape(h,w,4)[::-1,:,:3]
        return np.rint(np.clip(srgb,0.,1.)*255.).astype(np.int16)
    finally:
        bpy.data.images.remove(img)


def luma(pixels):
    level=pixels[:,:,0]*.2126+pixels[:,:,1]*.7152+pixels[:,:,2]*.0722
    return {'stdDev':round(float(level.std()),3),
            'p05_p50_p95':[round(float(v),3) for v in np.percentile(level,[5,50,95])]}


def feature_check(pair):
    """Measure visible change, never infer art approval from a pixel count."""
    h,w,_=pair[0].shape
    delta=np.max(np.abs(pair[0]-pair[1]),axis=-1)
    y,x=np.where(delta>8)
    if len(y)<w*h*.0005:
        raise ValueError('No readable A/B change')
    lo,hi=np.quantile(x,[.01,.99])/w
    top,bottom=np.quantile(y,[.01,.99])/h
    fraction=round(len(x)/(w*h),7)
    bounds=[x.min()/w,y.min()/h,(x.max()+1-x.min())/w,(y.max()+1-y.min())/h]
    box={k:round(float(v),6) for k,v in zip(('x','y','width','height'),bounds)}
    return ({'threshold':'max(abs(RGB on - RGB off)) > 8/255','changedPixelRatio':fraction,
             'changedPixels':len(x),'bbox':box},
            {'changedFraction':fraction,'bounds98Percent':[round(float(a),4) for a in (lo,top,hi-lo,bottom-top)]})


def render(scene_file, wild, feature, wide, side, detail, feature_note):
    src=Path(scene_file).resolve().parent
    sid=src.name
    assert sid in ('A06','A07','A08','A09')
    dest=APP/'public'/'foundation'/'review'/'proposals'/sid
    manifest=json.loads((APP/'src'/'foundation'/'config'/'source-manifest.json').read_text(encoding='utf-8'))
    ref=next(r for r in manifest['sources'] if r['sourceId']==sid)
    original=APP.parent/'portfolio-planning'/'sketches'/'resources'/ref['filename']
    assert digest(original)==ref['sha256'], 'Source revision changed, review before rendering'
    parser=argparse.ArgumentParser()
    parser.add_argument('--draft', action='store_true')
    parser.add_argument('--view',choices=['wide','side','addition-on','addition-off','all'],default='all')
    parser.add_argument('--samples',type=int,default=7)
    a=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if not a.draft and a.view!='all':
        raise ValueError('Render a complete matched set for release')
    s=SCENE
    materials={}
    total=0
    while PAINT:
        (name,kind,extra),data=PAINT.popitem()
        if not data[0]:continue
        if kind not in materials:materials[kind]=pigment(kind)
        total+=len(data[0])
        sculpt(name,*data,materials[kind],extra)
    if not EXTRA.objects: raise ValueError('Proposed feature collection missing')
    s.cycles.samples=2 if a.draft else a.samples
    s['scope']='Phase 1 | still proposal only | not production geometry | approval pending'
    s['source_sha256']=ref['sha256']
    s['on_off_feature']=feature
    wide_pose=((0,-D,MID),(0,0,MID),20.)
    poses={'wide':wide_pose,'side':side,'addition-on':detail,'addition-off':detail}
    cameras={k:camera(k,*v) for k,v in poses.items() if k!='addition-off'}
    cameras['addition-off']=cameras['addition-on']
    images={};camera_data={};pair=[]
    print('Geometry:',total,'vertices,',len(s.objects),'objects; construction',round(time.monotonic()-START,3),'s')
    for k in ('wide','side','addition-on','addition-off'):
        if a.view not in ('all',k):continue
        w,h=wide if k=='wide' else (1440,810)
        if a.draft:w,h=w//2,h//2
        s.render.resolution_x=w;s.render.resolution_y=h
        EXTRA.hide_render=(k=='addition-off')
        s.camera=cameras[k]
        outdir=src if a.draft else dest
        outdir.mkdir(parents=True,exist_ok=True)
        out=outdir/(('draft-' if a.draft else '')+k+'.png')
        s.render.filepath=str(out)
        if not a.draft and k=='wide':
            s.render.filepath='//../../../public/foundation/review/proposals/'+sid+'/wide.png'
            result=bpy.ops.wm.save_as_mainfile(filepath=str(src/'proposal.blend'),compress=True,relative_remap=False)
            if 'FINISHED' not in result:raise RuntimeError('Blender source was not saved')
            s.render.filepath=str(out)
        if 'FINISHED' not in bpy.ops.render.render(write_still=True):
            raise RuntimeError('Render incomplete: '+k)
        pixels=inspect_png(out,w,h)
        if k.startswith('addition-'):pair.append(pixels)
        images[k]={'path':'/foundation/review/proposals/'+sid+'/'+k+'.png','width':w,'height':h,'luma':luma(pixels),
                   'bytes':out.stat().st_size,'sha256':digest(out)}
        loc,target,span=poses[k]
        camera_data[k]={'position':list(loc),'target':list(target),'widthAtTarget':span,
                        'verticalFovDegrees':round(degrees(2*atan((span*h/w)/(2*(V(target)-V(loc)).length))),4)}
    if not a.draft:
        if len(set(v['sha256'] for v in images.values()))!=4:raise RuntimeError('Repeated still')
        if digest(original)!=ref['sha256']:raise RuntimeError('Source changed during rendering')
        difference,pixel_check=feature_check(pair)
        payload={'sceneId':sid,'sourceHash':ref['sha256'],'sourceFilename':ref['filename'],
                 'tool':'Blender '+bpy.app.version_string,
                 'method':'Cycles DCC study from procedural solids, vertex pigments, brush shaders and sun shadows. No reference bitmap used on geometry.',
                 'settings':{'engine':'CYCLES','device':'CPU','samples':s.cycles.samples,'seed':s.cycles.seed,
                             'keyDirection':list(KEY),'viewTransform':s.view_settings.view_transform,
                             'colorMode':'RGB PNG 8 bit','vertices':total,'units':'m','up':'Z'},
                 'generatedAt':datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00','Z'),
                 'camera':camera_data,'feature':feature,'proposal':wild,'featureNote':feature_note,
                 'featureObjects':[ob.name for ob in EXTRA.objects],'featureDifference':difference,'pixelCheck':pixel_check,
                 'approval':{'status':'pending','receipt':None},'status':'proposal','productionScene':False,
                 'files':{'source':'proposal.blend','build':'scene.py','atelier':'../A06/pigment.py',
                          'scriptHash':digest(Path(scene_file)),'atelierHash':digest(Path(__file__)),
                          'blendHash':digest(src/'proposal.blend')},'images':images}
        (src/'metadata.json').write_text(json.dumps(payload,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print(sid, 'complete',len(images),'stills;',round(time.monotonic()-START,2),'s',flush=True)


# Landscape vocabulary: sculpted atmosphere and tapered, weathered masonry.
def sky(stops, hotspot, glow, strength=.4):
    group('Atmosphere  |  graded skydome','sky')
    anchor=V((0,-D,MID))
    def paint(x,y,z,h):
        p=MID+D*z/max(y,.09)
        hmix=0
        for j in range(len(stops)-1):
            z0,lower=stops[j];z1,upper=stops[j+1]
            hmix=sat((p-z0)/(z1-z0))
            c=tint(lower,upper,hmix)
            if p<=z1:break
        d=(x*D/max(y,.09)-hotspot[0])**2+(p-hotspot[1])**2
        return tint(c,glow,strength*exp(-d/(hotspot[2]**2)))
    orb(anchor,176.,'ffffff',256,144,shade=paint)


def cloud(x,d,z,w,h,palette,count=18,tilt=0.,fray=4):
    """Irregular banks. Strip highlights, pitched bases and displaced sunward turrets."""
    p=aim(x,d,z); k=1+d/D; w*=k; h*=k
    group('Vapour  |  banks '+str(int(d)),'vapour')
    xdir=1 if KEY.x>0 else -1
    base,white=palette
    for j in range(count):
        t=u(-1,1)
        m=.2+.8*(1-t*t)**.7
        r=h*m*u(.26,.86)
        q=offset(p,w*t,u(-.4,.56)*h,h*(u(-.44,.46)*m+t*tilt))
        rad=(r*u(1.,1.8)+.1*w,r*u(.75,1.95),r*u(.72,1.09))
        color=(tint(base,white,u(0,.27)),white)
        orb(q,rad,color,22,15,.194)
        for j in range(fray):
            a=u(-pi*.16,pi*.99)
            pos=offset(q,cos(a)*rad[0]*xdir,u(-.7,.2)*r,sin(a)*rad[2]*.8)
            b=r*u(.12,.47)
            orb(pos,(b*u(1.,1.7),b,b*u(.77,1.2)),color,12,8,.192)
    for i in range(fray*4):
        start=offset(p,u(-1.3,1.3)*w,u(-.3,.55)*h,h*u(-.87,.64))
        L=u(.08,.66)*w
        sz=u(.005,.035)*h
        stroke([start,offset(start,L*.33,0,sz*3),offset(start,L,.12*h,tilt*.27*h)],
               (.0001,sz,.0001),tint(base,white,u(.3,1)),5,3,squash=1.5)


def streaks(n,depth,z0,z1,a,b,col,tilt=0.):
    group('Vapour  |  cirrus','vapour')
    for i in range(n):
        x=u(a,b);z=u(z0,z1);le=u(.14,2.8);k=1+depth/D
        q=aim(x,depth,z);h=u(.004,.04)*k
        stroke([q,offset(q,le*k*.45,.1*k,tilt*le*k*.45+h*u(-1.5,1.5)),offset(q,le*k,.2*k,tilt*le*k)],
               (.0002,h,.0001),pick(col),n=5,steps=3,squash=1.8)


def crag(p,r,h,col,drift=0.,rough=.16,n=15,sharp=False,cracks=5):
    """A fluted, irregular outcrop. The strata and clefts follow the incline."""
    top=u(.045,.15) if sharp else u(.43,.8)
    points=[]
    phase=u(0,tau)
    dj=[u(-rough,rough) for _ in range(n)]
    for i in range(n):
        a=phase+tau*i/n
        points.append((cos(a)*(1+dj[i]),sin(a)*(1+dj[i])))
    rows=[(0.,.75),(.21,1.),(.48,.96),(.79,top*.4+.45),(.93,top*1.04),(1.,top*.87)]
    verts=[]; paints=[]
    for j,(z,k) in enumerate(rows):
        for i,(cx,sy) in enumerate(points):
            a=phase+tau*i/n
            fac=k*r*(1+u(-rough,rough)*.34)
            height=z+(.1 if j>2 else .045)*(sin(a*2)*.24+cos(a)*.40+u(-.25,.24))
            verts.append(offset(p,cx*fac+height*drift,.84*sy*fac+sin(z*3)*r*.08,height*h))
            shade=tone(col,'171a40',sat(.16*(1-z)+.4*dj[i]))
            if j>3:shade=tone(shade,'fff1cc',(.06+.14*max(0,cx*KEY.x))*((j-3)/2))
            paints.append(shade)
    mesh(verts,rings(n,len(rows)),col,False,paints)
    for _ in range(cracks):
        i=R.randrange(n);j=R.choice((0,1,2))
        path=[verts[n*k+i] for k in range(j,6)]
        stroke(path,(.0001,r*u(.008,.023),r*.01,.0002),
               tone(col,pick(('fff2ce','3a3867')),u(.14,.32)),4,1)
    return offset(p,drift,0,h)


def patch(xrange, yrange, nx,ny,ground,dye):
    """Triangulated terrain with a hand-directed height and local pigment function."""
    pts=[]; colors=[];faces=[]
    for j in range(ny+1):
        y=yrange[0]+(yrange[1]-yrange[0])*j/ny
        for i in range(nx+1):
            x=xrange[0]+(xrange[1]-xrange[0])*i/nx
            z=ground(x,y)
            pts.append((x,y,z));colors.append(dye(x,y,z))
            if i and j:
                q=j*(nx+1)+i
                faces.extend([(q-nx-2,q-nx-1,q),(q-nx-2,q,q-1)])
    mesh(pts,faces,colors[0],True,colors)


def tussock(p,size,col,n=12,wind=.3):
    for i in range(n):
        t=u(0,tau)
        a=offset(p,u(-.32,.32)*size,u(-.28,.28)*size,0)
        h=size*u(.34,1.17);le=u(.14,.65)+wind
        stem=offset(a,h*(wind+le*cos(t))*.39,h*.23*sin(t),h*.61)
        tip=offset(a,h*(wind+le*cos(t)),h*.51*sin(t),h*.9)
        stroke([a,stem,tip],(h*.038,h*u(.032,.067),h*.0006),pick(col),4,squash=.36,axis=(1,0,0))


def wildflowers(p,height,colors,stem='678942',size=.12):
    q=offset(p,height*u(.05,.4),height*u(-.3,.2),height)
    stroke([p,sideway(p,q,.46)+V((height*.08,0,0)),q],(height*.018,height*.009),stem,4)
    c=pick(colors);r=height*size
    for i in range(5):
        a=i*tau/5
        petal=offset(q,r*cos(a),r*.26*sin(a),r*.73*sin(a)+abs(sin(a))*r*.31)
        stroke([q,sideway(q,petal,.78),petal],(.002,r*.38,.001),c,5,squash=.61)
    orb(q,r*.29,'ffdb69',6,4)


def leaves(p,r,h,col,count=23):
    """Luminous outer lobes, chipped edges, fine leaves catching key light."""
    for i in range(count):
        a=u(0,tau);d=sqrt(R.random())
        c=offset(p,r*d*cos(a),r*d*sin(a)*.8,h*(u(-.34,.38)-d*.25))
        b=r*u(.16,.38)
        drift=(.14*c.z+.35*KEY.x*cos(a)+.19*sin(a))
        shade=tone(col,pick(('a2db85','2f4274')),u(.01,.16))
        orb(c,(b*1.27,b*.89,b*u(.45,.9)),shade,9,6,.29)
        for k in range(6):
            theta=u(0,tau)
            g=offset(c,cos(theta)*b*1.17,u(-.9,-.3)*b,b*sin(theta)*.68)
            tip=offset(g,b*u(-.36,.47),b*u(-.25,.08),b*u(.09,.39))
            stroke([g,sideway(g,tip,.57),tip],(.0001,b*u(.065,.16),.0001),
                   tone(shade,'efffa5',sat(.16*sin(theta)+.1*drift)),4,squash=.55)


def tree(p,h,col,wood,lean=-.12,crown=.33,boughs=5):
    root=V(p)
    bends=[offset(root,h*(lean*t+sin(t*pi)*.06),.07*h*sin(t*5.),h*t) for t in (0,.21,.38,.55,.74,.88,1.)]
    stroke(bends,[.11*h,.058*h,.051*h,.067*h,.046*h,.026*h,.008*h],wood,10,3)
    for i in range(boughs):
        a=(tau*i/boughs)+u(-.38,.38)
        start=bends[3+(i%3)]
        c=offset(start,h*.29*cos(a),h*.25*sin(a),h*u(.21,.39))
        stroke([start,offset(start,h*.13*cos(a),h*.16*sin(a),h*.04),c],
               (.051*h,.032*h,.009*h),wood,7,3)
        leaves(c,h*crown*u(.52,1.03),h*crown,col,12)
    leaves(bends[-1],h*crown*.91,h*crown,col,15)


def bird(p,w,col,up=.22,turn=0.):
    v=V(p)
    for sign in (-1,1):
        wing=offset(v,sign*w*.48,sign*w*turn,w*(up+.04))
        tip=offset(v,sign*w,sign*w*turn,w*(up-.06*sign))
        stroke([p,wing,tip],(.03*w,.081*w,.001*w),col,5,3,axis=(0,1,0),squash=.51)
    stroke([offset(v,-w*.23,w*.2,.035*w),p,offset(v,w*.29,-w*.24,-.034*w)],
           (.011*w,.07*w,.015*w),col,6)


def bank_of_birds(n,origin,extent,span,col):
    group('Aerial trail  |  wings','silk')
    for i in range(n):
        t=u(0,1)
        p=V(origin)+V(extent)*t+V((u(-.2,.2),u(-.45,.45),u(-.25,.25)))
        bird(p,span*u(.5,1.2),pick(col),u(-.4,.61),u(-.87,.74))
