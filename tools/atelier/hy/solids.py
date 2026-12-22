"""Solid additions in world space, driven by WorldMirror depth, curvature and normals."""
from math import sin,cos,tau,pi,sqrt
from random import Random
from pathlib import Path
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector as V
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'inlay'))
from workshop import Carving,groups,eye,up,survey,hit,pos,tint,blend,focal,column,spline

rng=Random(65019)
rand=rng.uniform
pick=rng.choice

def emit(form,collection,name):
    assert form.count,name
    name='SM_HY | '+name
    m=bpy.data.meshes.new(name)
    m.from_pydata(form.v,[],form.f)
    m.update()
    tag=m.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
    tag.data.foreach_set('color',np.asarray(form.c,dtype='f4').ravel())
    m.materials.append(form.obj.data.materials[0])
    bm=bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(m)
    bm.free()
    m.update()
    obj=bpy.data.objects.new(name,m)
    collection.objects.link(obj)
    obj['Closed parts']=form.count
    return dict(name=name,parts=form.count,vertices=len(m.vertices))

def anchors(data,key):
    for x,y,contrast,d,z,nx,ny,nz in data[key]:
        h=hit(key,float(x),float(y))
        if h is None:continue
        p,n,_=h
        actual=survey(p)[2]
        if abs(actual-z)>.065*z:continue
        pitch=actual/focal
        size=pitch*(.86+.36*float(contrast))*np.clip((d/z)**.16,.77,1.34)
        yield p,n,float(size),float(contrast),V((nx,nz,-ny))

def spindle(b,p,normal,profile,count,colour,az=0,squash=1):
    # Sweep a genuinely round or elliptical base all the way around its axis.
    z=normal.normalized()
    x=z.orthogonal().normalized()
    y=z.cross(x)
    path=[]
    for h,r,gain in profile:
        ring=[]
        for i in range(count):
            a=tau*i/count+az
            ring.append(b.pt(p+h*z+(cos(a)*x+sin(a)*y*squash)*r,tint(colour,gain*(.96+.13*cos(a+.85)))))
        path.append(ring)
    b.rings(path)

def shafts(data,collection):
    results=[]
    for key,label in [('05','Quartz crown'),('06b','Petal ridges')]:
        b=Carving(key)
        for p,n,unit,k,a in anchors(data,key):
            if k<.058 or n.z<-.43:continue
            sign=-1 if p.x<-108 else 1
            axis=(n*.71+up*1.3+V((sign*.47,.17,0))+V((a.x,.3*a.y,a.z))*.34).normalized()
            if axis.dot(n)<.14:axis=(n*.65+axis).normalized()
            radius=unit*rand(.34,1.71)*(.72+k)
            length=unit*rand(2.4,12.5)*(.54+k)
            p=p-n*radius*.54
            c=pick(['8d91ce','626fa9','aaa7d4','91acd0','7c7fbb','acbbeb','c8c6eb'])
            spindle(b,p,axis,[(-radius*.74,radius*.66,.6),(.23*length,radius,.81),
                (.74*length,radius*.59,1.07),(length,radius*.044,1.49)],6,c,rand(0,tau),rand(.47,.83))
        results.append(emit(b,collection,label))
    return results

def terraces(data,collection):
    result=[]
    for key,label in [('08','Layered bank'),('10','Alpine meadow')]:
        b=Carving(key)
        for p,n,u,k,a in anchors(data,key):
            if n.z>.56:
                if key=='10' and rand(0,1)<.73:
                    for j in range(5):
                        t=j*tau/5+rand(-.22,.22)
                        root=p-n*.14*u
                        end=root+(V((cos(t)-.5,sin(t),1.21))+a*.13)*u*rand(.48,1.63)
                        b.leaf(root,end,u*rand(.12,.33),pick(['dbbb43','e3ae43','abb92c','93a341','fff086']),
                               normal=V((cos(t),sin(t),-.1)),n=4)
                    if k>.3:
                        b.stone(p+up*u,(u*.37,u*.37,u*.46),'ffedb0',n=5)
                else:
                    w=u*rand(.29,1.82)
                    b.stone(p-n*w*.18,(w,w*.73,w*rand(.38,.88)),
                            pick(['c7ac60','daa046','ffe27f','a59458','ac7d59']),rand(-1.7,1.7),6)
            elif n.z>-.67:
                # Mineral shelves, bevels and keystones tied to the actual bridge returns.
                axis=up.cross(n).normalized()
                vertical=n.cross(axis).normalized()
                size=u*rand(.56,3.91)
                t=axis*size
                r=vertical*size*rand(.17,.54)
                start=p-n*u*.28
                b.tile([start-t-r,start+t-r,start+t*.8+r,start-t*.94+r],
                       n*u*rand(.49,1.42),pick(['86544a','ab7572','db9b71','a67163','66526a','c3988c']))
        result.append(emit(b,collection,label))
    return result

def small_city(data,collection):
    b=Carving('21')
    sites=[]
    # Extend the distant settlement from its stone foundation. Every turret has
    # a closed foot, a recessed drum, a roof and ribs around its full circumference.
    for p,n,u,k,a in anchors(data,'21'):
        x,y,z=survey(p)
        if x<745 or x>895 or n.z<-.42:continue
        if any((p-q).length<3.6 for q in sites):continue
        sites.append(p)
        width=u*rand(1.7,4.8)
        height=u*rand(7,21)*(1+.58*k)
        p=p-up*width*.35
        c=pick(['d7caeb','d4cbed','bab9e8','fff2df','fde6cf'])
        spindle(b,p,up,[(-width,width*.98,.51),(0,width*1.04,.71),(.15*height,width,.73),
             (.16*height,width*.8,.83),(.75*height,width*.81,1),(.80*height,width,1.21),(.84*height,width,1.27)],8,c)
        spindle(b,p,up,[(height*.82,width*1.08,.88),(.91*height,width*.69,.94),
             (height,width*.44,1.13),(height*1.13,width*.05,1.45)],8,pick(['8489d1','948bd2','c99ed1']))
        for t in range(8):
            q=p+V((cos(t*pi/4),sin(t*pi/4),0))*.78*width
            b.vein([q+up*height*.46,q+up*height*.76],width*.065,'7475a4',5)
    return emit(b,collection,'Pearl city | octagonal spires')

def gardens(data,collection):
    b=Carving('18')
    for p,n,u,k,a in anchors(data,'18'):
        if n.z<-.22 or k<.055:continue
        stem=(n*.81+up+a*.2).normalized()
        q=p+stem*u*rand(1.74,3.8)
        b.vein([p-n*u*.38,q],[u*.17,u*.08],'634329',5)
        for j in range(6):
            t=tau*j/6+rand(-.28,.28)
            direction=V((cos(t),sin(t),rand(-.2,.77)))
            c=pick(['6d961e','839a2e','9cb943','859429','ccbb37'] if n.z>.18 else ['3a4d21','506e16','627427'])
            b.leaf(q,q+direction*rand(1.3,3.7)*u,u*rand(.28,.85),c,normal=up,n=4)
    return emit(b,collection,'Garden | copperwood shoots')

def channel(data,collection):
    b=Carving('07')
    for p,n,u,k,a in anchors(data,'07'):
        if n.z<.7 or k<.059 or survey(p)[1]<279:continue
        angle=rand(-1.4,1.4)
        width=u*rand(.53,2.46)
        verts=[p+V((width*cos(angle+t),width*.83*sin(angle+t),u*(.08+.025*sin(2*t)))) for t in np.linspace(0,rand(.91,2.56),8)]
        b.vein(verts,[u*s for s in (.027,.063,.119,.138,.12,.108,.065,.027)],tint(pick(['bdf6f7','aaecf7','91e3eb']),1.9),5)
    return emit(b,collection,'River | light on eddies')

def spill(data,collection):
    b=Carving('11')
    for p,n,u,k,a in anchors(data,'11'):
        if abs(n.z)>.77:continue
        # Streaks inside falling water, plus round spray just off the surface.
        scale=u*(.57+1.4*k)
        axis=(up+a*.07).normalized()
        width=scale*rand(.13,.44)
        h=u*rand(1.42,5.21)
        c=pick(['88c7d9','8bcae3','98bfd6','c7e4eb','b8e7e9'])
        base=p-n*width*.7
        path=[base+axis*(h*t)+n*(width*(.65+t*t)) for t in (-.93,-.73,-.35,0,.27,.71)]
        b.vein(path,[width*q for q in (.23,.54,.89,1.,.72,.13)],c,5)
        if k>.11:
            q=p+n*rand(1.8,3.3)*u
            b.stone(q,(width,width,width*1.83),tint('cef6ff',1.43),n=5)
    return emit(b,collection,'Falls | broken silver threads')

def doorway(data,collection):
    b=Carving('15')
    # Solid masonry bosses on the northern gate and a fitted bronze-and-blue archivolt.
    for p,n,u,k,a in anchors(data,'15'):
        if n.z<-.22 or k<.07:continue
        w=u*rand(.21,.62)
        spindle(b,p-n*w*.31,n,[(-w,w*.8,.6),(0,w,1),(.42*w,w*.63,1.2),(.7*w,w*.4,1.31)],6,
            pick(['796b8e','9290b6','86748f','64618c','b9bad8']))
    for i in range(27):
        t=pi+(i+.5)*pi/27
        v=V((cos(t)-.169*sin(t),0,-sin(t)-.162*cos(t))).normalized()
        p=pos(1709+28*(cos(t)-.169*sin(t)),268+28*(sin(t)+.162*cos(t)),127.94)
        axis=(eye-p).normalized()
        r=rand(.068,.11)
        spindle(b,p,axis,[(-.38,r*1.36,.44),(-.06,r*1.4,.81),(.04,r,.99),(.072,r*.78,1.62)],8,'d89861')
        spindle(b,p+axis*.07,axis,[(-.01,r*.8,.72),(.06,r*.75,1.12),(.12,r*.31,1.72)],6,'90d7ff')
        b.vein([p-v*r*1.47,p+axis*.02,p+v*r*1.68],[.029,.036,.019],'eed69e',5)
    return emit(b,collection,'Gate | lapis and bronze')

def currents(collection):
    b=Carving('07')
    # Rounded wave crests sit on the lagoon. Break a trace whenever its ray hits
    # a different depth or a sheer bank. Never span an occluder with a chord.
    for nodes in [[(936,331),(958,323),(977,316),(978,309),(961,301),(976,296),(968,289)],
                  [(1007,345),(1019,336),(1001,329),(1012,318),(993,307),(1005,301)],
                  [(1359,460),(1386,448),(1354,437),(1352,424),(1376,414),(1356,400),(1373,393)]]:
        for index in range(3):
            trace=[]
            def ridge():
                if len(trace)<5:return
                radius=[(.18+.61*max(0.,sin(pi*j/(len(trace)-1)))**.75)*scale for j,(p,scale) in enumerate(trace)]
                b.vein([p for p,scale in trace],radius,tint('d3fbff',1.83-index*.26),7,.83)
            for j,(x,y) in enumerate(spline(nodes,11)):
                h=hit('07',x+index*(3.3+1.5*sin(j*.16)),y+.69*sin(.32*j+.64*index))
                if not h or h[1].z<.7:
                    ridge()
                    trace=[]
                    continue
                p,n,_=h
                u=survey(p)[2]/focal
                if trace and ((p-trace[-1][0]).length>u*51 or (p-trace[-1][0]).length<.0001):
                    ridge()
                    trace=[]
                trace.append((p+n*.09*u,u*(.83-.23*index)))
            ridge()
    return emit(b,collection,'Lagoon | white current')

def chalk(collection):
    b=Carving('10')
    for track in [[(967,441),(1038,422),(1104,403),(1107,390),(1056,378),(1035,369),(1054,360),(1128,346)],
                  [(1248,230),(1194,243),(1150,269),(1109,285),(1094,301),(1137,318),(1179,313)]]:
        for j,(x,y) in enumerate(spline(track,19)):
            for i in range(3):
                h=hit('10',x+rand(-2,2),y+rand(-.51,.51)+i*1.09)
                if not h or h[1].z<.46:continue
                p,n,_=h
                u=survey(p)[2]/focal
                b.stone(p-n*u*.15,(rand(.81,2.38)*u,rand(1.26,3.02)*u,.32*u),pick(['ffde89','fff6d4','f1d796','ffdf8a']),
                        rand(-.48,.48),7)
    return emit(b,collection,'Meadow | limestone path')

def add_details(work):
    collection=bpy.data.collections.new('HY-World | Solid details')
    bpy.context.scene.collection.children.link(collection)
    with np.load(work/'landmarks.npz') as data:
        result=shafts(data,collection)+terraces(data,collection)
        for fn in (small_city,gardens,channel,spill,doorway):
            result.append(fn(data,collection))
        result.extend([currents(collection),chalk(collection)])
        from architecture import renew
        result.extend(renew(data,collection))
    print('Solid detailing',[(r['name'],r['parts']) for r in result],flush=True)
    return result
