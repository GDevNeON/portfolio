"""A02. Assemble independent solids using Mira's fitted floor and support graph."""
import sys, json, hashlib, math
from pathlib import Path
import numpy as np
from PIL import Image
import trimesh
from scipy.ndimage import gaussian_filter, minimum_filter
from scipy.spatial import cKDTree

root,atelier=map(lambda x:Path(x).resolve(),sys.argv[1:3])
sys.path.insert(0,str(root/'Mira-Scene/infer_scripts'))
from utils.scene_placement import create_placement_backend
case=root/'cases/A02'
out=root/'parts'
out.mkdir(exist_ok=True)
meta=json.loads((case/'floor/floor_alignment.json').read_text())
plane=np.array(meta['camera_to_floor_transform'])
height=plane[1,3]
pitch=math.atan2(-plane[1,2],plane[1,1])
co,si=math.cos(pitch),math.sin(pitch)
f=940.
color=np.array(Image.open(case/'input/scene.png'))[:,:,:3]/255.
source=np.where(color<=.04045,color/12.92,((color+.055)/1.055)**2.4)
depth=-np.load(case/'depth/da2small/camera_pts_map.npy')[:,:,2]
rng=np.random.default_rng(72032)
parts=[]
graph=dict(nodes=[],edges=[])
def add(name,kind,p,faces,fallback,anchor=False):
    p=np.asarray(p,dtype=float).reshape(-1,3)
    faces=np.asarray(faces,dtype=np.int32).reshape(-1,3)
    ident=f'object_{len(parts):03}'
    graph['nodes'].append(dict(id=ident,name=name))
    if anchor:
        graph['edges'].append(dict(child=ident,parent='floor',relation='rests_on',operational=True,confidence=1.))
    parts.append(dict(name=name,kind=kind,p=p,faces=faces,base=fallback,id=ident))
def world(x,y,d):
    u=(x-300)*d/f
    v=(600-y)*d/f
    return np.stack([u,d*co-v*si,height+si*d+co*v],axis=-1)
def project(p):
    x,y,z=p.T
    z=z-height
    d=co*y+si*z
    return 300+f*x/d,600-f*(z*co-y*si)/d,d
def grid(n,m,wrap=True):
    a=np.arange(n*m,dtype=np.int32).reshape(n,m)
    b=np.roll(a,-1,axis=1)
    if not wrap:a,b=a[:,:-1],b[:,:-1]
    a,b=a[:-1].ravel(),b[:-1].ravel()
    return np.vstack([np.stack([a,b,b+m],1),np.stack([a,b+m,a+m],1)])
def sealed(rows):
    count,n,_=rows.shape
    faces=grid(count,n)
    k=np.arange(n)
    cap=np.stack([np.roll(k,-1),k,k*0+count*n],1)
    base=np.stack([k+(count-1)*n,np.roll(k,-1)+(count-1)*n,k*0+count*n+1],1)
    return np.vstack([rows.reshape(-1,3),rows[0].mean(0),rows[-1].mean(0)]),np.vstack([faces,cap,base])
def mineral(name,kind,path,tone,ratio=.77,rough=1.,step=2.35):
    # Sections run around each outcrop, including the far side. Longitudinal
    # stations capture the broken contours. The lower section meets the floor.
    path=np.asarray(path,float)
    y,l,r,d=path.T
    assert np.all(np.diff(y)>0) and np.all(r>l)
    rock=kind=='rock'
    # Depth anchors retain the chosen viewpoint where the monocular estimate
    # compresses the back of the cave. Adjust lateral mass using central samples.
    a=np.clip(((l+r)*.5).astype(int),0,599)
    b=np.clip(y.astype(int),0,1199)
    rel=np.clip(depth[b,a]/d,.77,1.23)
    # Keep colour/depth boundaries in the painting from producing a ridge
    # across a continuous prism. Each long seam has one robust depth prior.
    d=d*(1+.28*(np.median(rel)-1))
    ys=np.unique(np.r_[y,np.arange(y[0]+step,y[-1]-.30,step)])
    ys=ys[np.r_[np.diff(ys)>.2,True]]
    L,R,D=[np.interp(ys,y,v)[:,None] for v in (l,r,d)]
    n=max(8,int(np.ceil(max(r-l)/step)))
    # Broad flat facets flanked by narrow bevels, closing around an asymmetric keel.
    u=np.linspace(0,1,n+1)
    back=np.linspace(0,np.pi,11)[1:-1]
    xs=np.r_[u,.5+.5*np.cos(back)][None,:]
    section=np.array([0,.055,.18,.43,.47,.76,.83,.962,1])
    profile=np.array([.05,-.16,-.275,-.39,-.38,-.31,-.275,-.103,.05])
    thickness=np.r_[np.interp(u,section,profile),.05+.61*np.sin(back)][None,:]
    ygrid=ys[:,None]
    w=R-L
    X=L+w*xs
    # Stratified weathering and cleavage in three dimensions.
    phase=rng.uniform(0,6)
    def turbulence(a,b):
        return (np.sin(a*.06+b*.027+phase)*np.sin(b*.108-a*.031)+
                .48*np.sin(.174*a-.122*b+phase)+.21*np.cos(.29*a+.396*b))
    detail=turbulence(X,ygrid)
    scale=np.minimum(w/38,1)
    displacement=(1.10 if rock else .20)*rough
    delta=(1.5*displacement*scale*detail)
    X=X+delta
    Y=ygrid+displacement*scale*(.95*np.sin(X*.12+ygrid*.052)+.31*detail)
    rib=xs+.00033*(ygrid-y[0])
    fluting=np.abs(np.sin(15*rib+phase))+.4*np.abs(np.sin(35*rib+phase))
    from scipy.ndimage import gaussian_filter1d
    # Filter only the cross-sectional radius, never the silhouette.
    span=gaussian_filter1d(w,axis=0,sigma=min(16.,max(1.,np.median(w)*.13/step)))
    D=gaussian_filter1d(D,axis=0,sigma=2.1)
    D=D*(1+(ratio*span*thickness+displacement*scale*(2.3*detail+5.6*fluting))/f)
    rows=world(X,Y,D)
    # Floor contact is solved by Mira in Y-up coordinates after shaping the foot.
    # Compress the last stations into the rock socket to prevent fold-backs.
    contact=rows[-1,:,2].mean()
    if contact<1.8:
        bottom=np.maximum(.012,rows[-1,:,2].min()*.08)
        clearance=np.linspace(1,0,len(rows))[:,None]
        rows[:,:,2]=np.maximum(rows[:,:,2],bottom+clearance*.13)
        rows[-1,:,2]=bottom
    else:
        lower=rows[-1].copy()
        lower[:,2]=.04
        lower[:,1]+=.14
        rows=np.concatenate([rows,lower[None]],axis=0)
    rows[:,:,2]=np.maximum.accumulate((rows[:,:,2]+np.arange(len(rows))[:,None]*.001)[::-1],0)[::-1]-np.arange(len(rows))[:,None]*.001
    p,faces=sealed(rows)
    add(name,kind,p,faces,tone,True)

def cave():
    mineral('01 | Indigo throat','deep',[(302,190,415,102),(390,148,490,99),(612,134,521,97),
        (738,121,490,96),(805,142,508,96)],'17414b',.65,1,3.1)
    mineral('02 | Blue suture','glass',[(306,288,295,72),(348,211,331,72),(402,192,349,72),
        (565,175,343,69),(674,161,333,70),(712,150,329,68),(732,143,318,68),(821,120,301,68)],'337b80',.64)
    mineral('03 | Ivory gate','salt',[(143,427,432,72),(208,382,486,71),(269,353,515,69),
        (329,335,531,65),(352,346,546,62),(393,378,580,60),(576,376,558,60),
        (629,367,555,57),(706,376,534,56),(846,383,565,55)],'d4d3bd',.57)
    mineral('04 | Aquamarine summit','glass',[(121,360,363,58),(130,339,369,58),
        (132,300,370,58),(157,264,367,58),(209,235,354,56),(233,217,349,55),
        (248,207,358,54),(302,191,342,54),(390,169,323,53),(546,117,286,52),
        (708,87,231,52),(840,50,203,52)],'79b9b9',.64,.74,1.65)
    mineral('05 | Sunlit cleavage','glass',[(223,345,347,52),(244,324,354,51),
        (306,295,342,50),(331,279,338,50),(372,244,330,50),(490,232,304,48),
        (675,164,287,47),(844,106,248,46)],'98cabe',.62,.72,1.65)
    mineral('06 | West shoulder','salt',[(288,263,267,49),(311,246,274,49),(321,241,291,48),
        (350,213,329,48),(394,170,317,47),(477,159,299,46),(703,94,227,44),(851,48,175,43)],'87a6a0',.74)
    mineral('07 | Champagne prism','salt',[(411,257,263,46),(422,244,287,45),
        (444,227,329,45),(480,217,316,45),(511,200,313,44),(525,183,296,44),
        (619,165,290,43),(757,98,259,42),(858,72,232,41)],'bbbc9e',.88,.75,1.65)
    mineral('08 | East needle','salt',[(369,417,420,49),(399,396,427,49),(491,389,446,47),
        (510,384,454,47),(574,375,465,46),(683,374,464,46),(825,379,464,45)],'bfbda9',.78)
    mineral('09 | East buttress','salt',[(490,410,415,45),(510,398,427,44),(641,390,442,44),
        (723,391,460,43),(860,387,465,42)],'ddcdac',.86)
    mineral('10 | Western rift','rock',[(-132,-240,345,32),(-3,-200,335,31),(28,-178,350,31),
        (52,-173,340,30),(88,-170,331,30),(105,-156,283,30),(130,-150,275,30),
        (162,-160,253,30),(206,-150,242,29),(244,-148,249,29),(277,-143,247,29),
        (318,-139,217,29),(347,-142,224,28),(383,-149,195,28),(420,-150,192,28),
        (471,-150,210,28),(525,-166,184,28),(560,-175,173,29),(584,-171,188,29),
        (629,-143,174,29),(684,-136,204,29),(759,-120,165,29),(893,-117,98,28)],'ad501c',.74,1.25,2.55)
    mineral('11 | Hematite overhang','rock',[(-94,-175,114,20),(119,-161,144,21),
        (218,-140,206,21),(282,-151,222,21),(363,-139,205,21),(431,-123,139,20),
        (485,-105,149,20),(591,-99,108,21),(707,-88,162,21),(793,-90,125,21),(914,-75,84,21)],'7f3d21',.84,1.84)
    mineral('12 | West ember','rock',[(342,56,61,17),(392,-74,104,17),(455,-95,153,17),
        (512,-99,133,17),(539,-89,154,17),(564,-90,138,17),(588,-98,176,17),
        (629,-102,168,17),(674,-89,202,17),(698,-80,194,17),(766,-70,125,17),(886,-77,65,17)],'be7033',.71,1.54)
    mineral('13 | Eastern vault','rock',[(-124,388,784,32),(-8,358,772,32),(42,364,766,32),
        (90,391,760,32),(133,401,743,31),(153,423,745,31),(220,442,735,30),
        (281,449,710,29),(307,406,715,29),(341,411,717,29),(396,421,728,29),
        (458,433,734,28),(486,454,744,28),(534,444,760,27),(585,468,729,26),
        (627,465,742,26),(657,452,748,26),(685,454,757,26),(733,472,742,26),(908,508,723,26)],'9c4818',.82,1.6)
    mineral('14 | Umber break','rock',[(-166,380,775,20),(-12,393,756,20),(69,400,756,21),
        (142,430,745,21),(211,461,756,21),(309,424,734,22),(356,441,710,22),
        (459,490,724,22),(536,508,753,21),(576,477,756,21),(625,504,712,21),
        (655,474,720,21),(747,437,721,21),(910,505,780,21)],'763716',.72,1.62)
    mineral('15 | Amber flake','rock',[(439,492,495,19),(495,441,522,19),(592,472,581,19),
        (640,483,601,19),(687,451,639,20),(703,433,638,20),(770,428,688,20),
        (835,396,694,20),(934,518,710,20)],'ce762d',.73,1.41)
    # Narrow secondary vein that runs into the central split.
    mineral('16 | Shadow facet','deep',[(385,337,340,64),(410,332,351,64),
        (526,318,350,62),(669,303,337,62),(716,294,331,62),(826,277,320,62)],
        '285a5d',.88,.6,1.8)
    # Taper and lean of each individual column taken from the original painting.
    for i,(x,y,width,lean,base) in enumerate([
        (248,707,24,23,36),(257,742,13,14,36),(298,689,16,37,37),(304,727,11,23,36),
        (310,767,9,16,35),(317,780,8,14,36),(323,771,7,12,36),(330,796,8,4,36),
        (341,801,5,1,35),(353,804,13,3,37),(365,819,10,2,36),(388,817,8,-2,36),
        (197,742,34,28,37),(214,679,28,26,39),(238,633,32,40,40),(285,524,27,54,41),
        (260,573,18,52,41),(221,449,25,86,42),(346,365,15,16,59),(409,462,13,9,47)]):
        t=height*f/(co*base)+600+f*si/co
        path=[(y,x-1,x+1,base+.41),(y+width*.24,x-width*.4,x+width*.34,base+.19),
              (y+width*.55,x-width*.57,x+width*.45,base),
              (y+(t-y)*.68,x-lean*.68-width*.63,x-lean*.68+width*.54,base),
              (t,x-lean-width*.7,x-lean+width*.57,base-.37)]
        mineral(f'Prism {i+1:02}', 'glass' if i<12 else 'salt',path,
                'afe0de' if i<12 else 'bbb597',1.08,.39,1.22)

def bank():
    # Closed, undulating sand bed with an independently modelled underside.
    x=np.r_[np.linspace(-1170,-60,23),np.arange(-56,660,2.65),np.linspace(670,1620,20)]
    y=np.r_[np.linspace(798,841,31),np.arange(842,1270,1.88),np.linspace(1273,1500,9)]
    u,v=np.meshgrid(x,y)
    d=height*f/(co*(v-600)-f*si)
    bed=world(u,v,d)

    a,b=bed[:,:,0],bed[:,:,1]
    bed[:,:,2]=(.008*np.sin(6*a+b*10)+.004*np.cos(16*a-18*b)+.008*np.sin(b*1.95)+.005*np.cos(3*a))*(1-np.exp(-((a-1.35)**2+(b-21.5)**2)/.98))
    n,h=u.shape
    fill=grid(n,h,False)
    ids=np.arange(u.size).reshape(u.shape)
    rim=np.r_[ids[0,:-1],ids[:-1,-1],ids[-1,:0:-1],ids[:0:-1,0]]
    nxt=np.roll(rim,-1)
    under=bed.copy()
    under[:,:,2]=-1.31
    shell=np.vstack([fill,fill[:,::-1]+u.size,np.stack([nxt,rim,rim+u.size],1),np.stack([nxt,rim+u.size,nxt+u.size],1)])
    add('Sand | ochre trail','sand',np.vstack([bed.reshape(-1,3),under.reshape(-1,3)]),shell,'c9aa80')

def heritage():
    # Use the original traveller and talus as props with independent transforms.
    info=json.loads((atelier/'A02.mesh.json').read_text())
    buf=(atelier/'A02.mesh').read_bytes()
    assert hashlib.sha256(buf).hexdigest()==info['geometryHash']=='b17ed5b8bbdae32fc11b4bd5cf4105f70c9c45aae0a7132db6a698f78c14f3a0'
    for row in info['objects']:
        code=row['name'].split()[0]
        if code not in ('00','13','14','14b','14c','16'):continue
        n=row['points']
        a=row['start']
        p=np.frombuffer(buf,dtype='<f4',count=n*3,offset=a).reshape(-1,3).astype(float)
        ink=(np.frombuffer(buf,dtype='u1',count=n*4,offset=a+12*n).reshape(-1,4)[:,:3]/127.5)**2
        tri=np.frombuffer(buf,dtype='<i4',count=row['triangles']*3,offset=a+n*16).reshape(-1,3)
        if code in ('13','14'):
            from refine import refine
            p,tri,ink=refine(p,tri,ink,project)
        if code=='16':
            # Restore the foot contact from the silhouette and original staff.
            y=height*f/(co*(927-600)-f*si)
            pivot=world(361,927,y)
            p+=pivot-np.array([1.36,21.66,0])
        add('Atelier | '+row['name'], {'00':'sky','13':'talus','16':'traveller'}.get(code,'slate'),p,tri,ink,code=='16')

def splinters():
    # Rooted secondary growth at the foot of the large columns.
    for side in [-1,1]:
        verts=[];faces=[];start=0
        for i in range(120):
            x=rng.uniform(-6.7,1.2) if side<0 else rng.uniform(2.2,7.2)
            y=rng.uniform(32,42)
            h=rng.uniform(.09,.82)*(1.4 if x<-.75 else .58)
            w=h*rng.uniform(.065,.21)
            lean=h*rng.uniform(.08,.39)*-side
            rot=rng.random()
            theta=np.arange(6)*np.pi/3+rot
            rows=[]
            for t,scale in [(0,1.1),(.86,1),(.96,.85),(1,.36)]:
                rows.append(np.stack([x+w*scale*np.cos(theta)+t*lean,y+w*scale*np.sin(theta),
                                      h*t+.022*t*np.sin(theta)-.033],1))
            v,ix=sealed(np.array(rows))
            verts.append(v)
            faces.append(ix+start)
            start+=len(v)
        add('Salt beds | '+('west' if side<0 else 'east'),'glass',np.vstack(verts),np.vstack(faces),'bfd7c8',True)

def erosion():
    # Chipped talus and fragments carried onto the path. Clustered by parent
    # rock with a central strip kept clear all the way to the walking figure.
    verts=[]; faces=[]; ink=[]; start=0
    for j in range(1380):
        side=rng.choice([-1,1])
        y=rng.uniform(12,39)
        x=1.1+side*(rng.uniform(1.25,5.0)+.28*np.sin(y*1.11))
        if abs(x-1.35)<.89 and 18<y<24:continue
        w=.017+.22*rng.random()**3
        h=w*rng.uniform(.29,.82)
        sides=rng.integers(4,8)
        phase=rng.uniform(-1,1)
        theta=np.arange(sides)*2*np.pi/sides+phase
        rows=[]
        for z,k in [(-.42,.73),(.22,1),(.82,.71),(1,.37)]:
            r=w*k*rng.uniform(.84,1.14,sides)
            rows.append(np.stack([x+r*np.cos(theta),y+.72*r*np.sin(theta),h*(z+.1*np.cos(theta*2))-.013],1))
        v,ix=sealed(np.array(rows))
        tone=rng.choice([[.75,.59,.35],[.48,.23,.094],[.86,.71,.48],[.58,.43,.23]])
        ink.append(tone*(.81+.21*v[:,2,None]/h))
        verts.append(v);faces.append(ix+start);start+=len(v)
    add('Alluvium | wind-scoured ochre','talus',np.vstack(verts),np.vstack(faces),np.vstack(ink))

def place():
    # Convert Z-up Blender objects to the native Y-up placement frame.
    meshes=[];transforms=[]
    for part in parts:
        p=part['p'][:,[0,2,1]]*[1,1,-1]
        center=p.mean(0)
        meshes.append(trimesh.Trimesh(p-center,part['faces'],process=False))
        transform=np.eye(4)
        transform[:3,3]=center
        transforms.append(transform)
    backend=create_placement_backend('geometry')
    final,decisions,diagnostics=backend.optimize(meshes,transforms,graph,.75)
    assert all(row['status']=='applied' for row in decisions)
    (case/'scene_graph.json').write_text(json.dumps(graph,indent=2))
    for i,part in enumerate(parts):
        move=final[i][:3,3]-transforms[i][:3,3]
        part['p']+=move[[0,2,1]]*[1,-1,1]
        part['shift']=move.tolist()
    report=dict(backend=backend.name,contacts=decisions,diagnostics=diagnostics,
                revision=json.loads((root/'tree.json').read_text())['sha'])
    (root/'placement.json').write_text(json.dumps(report,indent=2))
    print('Mira contacts',len(decisions),'bounds overlaps',len(diagnostics['pairs']),flush=True)

def pigment():
    # Bake into vertices once. Visibility prevents sky and traveller marks from
    # being inherited by the rock behind them. Hidden faces use mineral dyes.
    zbuf=np.full((1200,600),np.inf)
    for part in parts:
        if part['kind']=='sky':continue
        u,v,d=project(part['p'])
        valid=(u>=0)&(u<600)&(v>=0)&(v<1200)&(d>0)
        x=u.clip(0,599).astype(int);y=v.clip(0,1199).astype(int)
        np.minimum.at(zbuf,(y[valid],x[valid]),d[valid])
        part['samples']=x,y,d,valid
    zbuf=minimum_filter(zbuf,size=3)
    blur=gaussian_filter(source,(1.05,1.05,0))
    for i,part in enumerate(parts):
        p=part['p']
        kind=part['kind']
        name=part['name']
        if isinstance(part['base'],str):
            tone=(np.array(list(bytes.fromhex(part['base'])))/255)**2.2
            colors=np.tile(tone,(len(p),1))
        else:colors=part['base'].copy()
        if kind not in ('sky','traveller'):
            x,y,d,valid=part['samples']
            visible=valid & (d<=1.045*zbuf[y,x]+.025)
            if kind in ('salt','glass','deep'):
                visible &= ~((x>341)&(x<381)&(y>845)&(y<930))
            if kind=='rock':
                visible &= ~((source[y,x,2]>source[y,x,0]*.91)&(source[y,x,2]>.39))
            if kind in ('glass','salt','deep'):
                visible &= source[y,x,0]<1.73*source[y,x,1]+.013
            if kind=='sand':
                # Sample adjacent exposed sand behind the traveller. Feather the
                # edges and preserve a separate small shadow under the boots.
                foot=(y>842)&(y<944)&(abs(x-361)<26)
                local=y[foot]
                u=x[foot]
                t=np.clip((u.astype(float)-335)/52,0,1)[:,None]
                sand=blur[local,330+(u%9)]*(1-t)+blur[local,388+(u%10)]*t
                fall=np.exp(-((u-361)/16)**2-((local-927)/4.8)**2)
                colors[foot]=sand*(1-.56*fall[:,None])
                visible &= ~foot
                visible &= (p[:,2]>-.1)&(y>850)
                visible &= ~((x<95)&(y<977))
                visible &= ~((x>536)&(y<946))
                # A softer contact stain with a broken perimeter, under the pack and staff.
                umbra=np.exp(-((x-365)/14.8)**2-((y-929+.16*(x-365))/3.8)**2)
                colors[foot]*=1-.79*umbra[foot,None]
                # A continuous golden path where smaller rocks occlude samples.
                occluded=(p[:,2]>-.1)&~visible&~foot&(y>856)&(y<1019)
                colors[occluded]=blur[y[occluded],312+x[occluded]%22]*.94
                far=(y<=856)&(p[:,2]>-.1)
                colors[far]=np.array([.69,.62,.45])*(.75+.11*np.sin(p[far,0]*6))[:,None]
                fade=np.clip((y-810)/39,0,1)
                colors[far]*=.16+.84*fade[far,None]
            if kind in ('rock','glass','salt','deep') and visible.sum()>12:
                # Diffuse pigment around the edges by actual Euclidean proximity.
                near=cKDTree(p[visible])
                distances,indices=near.query(p[~visible],workers=4)
                spill=np.exp(-distances/(.24 if kind=='rock' else .41))[:,None]
                sample=blur[y[visible],x[visible]][indices]
                colors[~visible]=colors[~visible]*(1-.85*spill)+sample*.85*spill
            if kind in ('slate','talus'):
                albedo=colors.mean(1)
                visible &= (blur[y,x].mean(1)<albedo*3.45+.056)
            w={'sand':.925,'talus':.78,'slate':.74,'deep':.89}.get(kind,.98)
            paint=source[y[visible],x[visible]]*.88+blur[y[visible],x[visible]]*.12
            if name.startswith('Alluvium'):w=.32
            colors[visible]=colors[visible]*(1-w)+paint*w
            colors*=1+.032*np.sin(3.7*p[:,0]+2.3*p[:,2:3].ravel()+p[:,1])[:,None]
            part['sampled']=int(visible.sum())
        assert np.isfinite(p).all() and np.isfinite(colors).all()
        np.savez(out/f'{i:03}.npz',xyz=p.astype('f4'),faces=part['faces'],pigment=colors.clip(0,2).astype('f4'))
    obj=[{k:v for k,v in item.items() if k not in ('p','faces','base','samples')} for item in parts]
    (root/'assembly.json').write_text(json.dumps(dict(height=height,pitch=pitch,objects=obj),indent=2))
    print('assemblies',len(parts),'triangles',sum(len(a['faces']) for a in parts))
cave()
bank()
splinters()
heritage()
erosion()
place()
pigment()
