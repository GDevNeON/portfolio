"""Stone, grasses and leaf veins. Details follow ray hits on the original surveys."""
from workshop import *

def strata():
    for key,N,colors,angle in [
        ('03',240,['fff2cd','f7e4fd','c3b8e9'],1.17),
        ('04',670,['54404b','707088','c6a597','898397'],-.65),
        ('05',1480,['929bdf','e9e9ff','c59add','9fbaf0','56a9d8'],1.06),
        ('06',380,['466585','6fa2b5','879ed2'],.51),
        ('06b',480,['8ad8dd','c7d3f8','8598c8'],1.06),
        ('25',470,['416281','8295a3','6a7188','6e9aa8'],.26),
        ('29',220,['728ba1','313c59','537d81'],.54)]:
        b=Carving(key)
        m=b.obj.data
        ink=column(m.color_attributes['Pigment'].data,'color',4)
        co=column(m.vertices,'co',3)
        # Aggregate thin seams along the long axis of real facets. Choose only
        # visible faces of useful length. The underside keeps the original paint.
        eligible=[]
        for f in m.polygons:
            if len(f.vertices) not in (3,4): continue
            if abs(f.normal.dot(toward))<.14: continue
            if f.area<(.42 if key in ('25','29') else 2.7): continue
            ids=list(f.vertices)
            center=f.center
            x,y,d=survey(center)
            if not (-40<x<1960 and -32<y<505):continue
            eligible.append((ids,f.index,d))
        if not eligible:continue
        for _ in range(N):
            ids,index,d=pick(eligible)
            scale=d/focal
            pts=[V(co[i]) for i in ids]
            j=max(range(len(ids)),key=lambda t:(pts[t-1]-pts[t]).length)
            a,p=pts[j-1],pts[j]
            center=sum(pts,V((0,0,0)))/len(pts)
            normal=m.polygons[index].normal.copy()
            if normal.dot(eye-center)<0:normal.negate()
            t=r(.1,.77)
            u=a.lerp(p,t)
            end=a.lerp(p,min(.98,t+r(.08,.43)))
            pull=r(.08,.72)
            u=u.lerp(center,pull);end=end.lerp(center,pull*r(.8,1.1))
            if (end-u).length<scale*.67:continue
            c=blend(tuple(ink[ids[j],:3]),pick(colors),r(.13,.54))
            if r(0,1)<.2:c=tint(c,.47)
            w=scale*r(.12,.56)
            b.vein([u,u.lerp(end,.39)+normal*.17*w,end],[w*.11,w,w*.04],c,n=4,ellipse=.58)
        b.apply()

def pathway():
    b=Carving('10')
    # Trace the footpath on the actual meadow, break at the retaining edge.
    for trace in [[(1001,429),(1025,416),(1082,402),(1102,389),(1085,378),(1058,372)],
                  [(1054,350),(1092,347),(1124,340),(1103,327),(1138,311),(1172,310),(1203,328)]]:
        pts=spline(trace,22)
        prev=None
        for i,(x,y) in enumerate(pts):
            f=hit('10',x,y)
            if not f:prev=None;continue
            p,n,j=f
            c=groups['10'].data.polygons[j]
            if n.z<.25:prev=None;continue
            if prev is not None and (prev[0]-p).length<2.1:
                a,na=prev
                w=up.cross(p-a).normalized()*(.39+.19*sin(i*.09)+.07*sin(i*.51))
                t=.027
                # Chalk flags with a broken margin.
                b.tile([a-w*1.12-na*t,a+w*.94-na*t,p+w-n*t,p-w-n*t],(n+na)*.041,
                       pick(['edc684','f4d99b','dfb269','f2d7a6','f9db93']),1.04)
                if i%3==0:
                    b.stone(p+w*pick([-1,1]),(.105,.16,.084),'cc9b59',r(0,pi),5)
            prev=(p,n)
    for i in range(5300):
        x,y=r(580,1258),r(300,480)
        h=hit('10',x,y)
        if not h:continue
        p,n,f=h
        if n.z<.47:continue
        s=survey(p)[2]/focal
        h=r(.5,2.1)*s
        if y>400:h*=1.32
        # Each patch shares a root and breeze. Sparse bright seed heads.
        base=p-up*.04
        light=.83+.14*sin(p.x*1.59)+.17*sin(p.y*.87)
        c=tint(pick(['daa934','c1a338','e5cb2e','f7d84a','fff07a','cdb733','b79826']),light)
        for j in range(2+(i%5==0)):
            q=base+V((s*r(-.8,.8),s*r(-.7,.7),0))
            top=q+V((r(.16,1.25),r(-.53,.45),r(.65,1.52)))*h
            b.vein([q,q.lerp(top,.56)+up*.18*h,top],[.109*h,.132*h,.012*h],[tint(c,.59),c,tint(c,1.33)],3)
        if i%9==0:b.stone(top,(.51*s,.43*s,.38*s),pick(['fff4d5','ffb03e','ff8524']),0,4)
    b.apply()

def scree():
    for k,box,count in [('09',(1110,1440,220,334),1150),('10',(715,1255,301,470),1560),
                        ('08',(502,1125,247,327),585),('25',(7,482,312,478),580)]:
        b=Carving(k)
        m=b.obj.data
        ink=column(m.color_attributes['Pigment'].data,'color',4)
        for _ in range(count):
            x=r(box[0],box[1]); y=r(box[2],box[3])
            h=hit(k,x,y)
            if not h:continue
            p,n,f=h
            c=tuple(ink[m.polygons[f].vertices[0],:3])
            if k!='25' and c[1]>c[2]*1.56:continue
            s=survey(p)[2]/focal
            size=s*r(.33,2.7)
            c=tint(c,r(.65,1.29))
            b.stone(p-n*size*.43,(size*r(.77,1.55),size*.82,size*r(.62,1.6)),c,r(0,pi),5,.22)
            if r(0,1)<.36:
                a=p+n*size*.29
                b.vein([a,a+up*size*.74,a+up*size*1.61+n*.05],
                       [size*.053,size*.14,size*.013],tint(c,1.65),4)
        b.apply()

def flying():
    b=Carving('20')
    m=b.obj.data
    co=column(m.vertices,'co',3)
    ink=column(m.color_attributes['Pigment'].data,'color',4)
    # The original ten leaves each have twelve sections of four vertices.
    for i in range(10):
        j=i*48
        rings=[[V(v) for v in co[j+k*4:j+k*4+4]] for k in range(12)]
        mid=[row[1] for row in rings]
        c=tuple(ink[j+1,:3])
        sun=blend(c,'ffd56b' if i!=2 else 'fffdf2',.36)
        w=(mid[-1]-mid[0]).length*.0051
        b.vein(mid,[w*(1.7-j/8) for j in range(12)],sun)
        b.vein([mid[0]+(mid[0]-mid[1])*1.4,mid[0],mid[1]],[w*.66,w*2,w*1.38],tint(c,.67))
        for s in (0,2):
            b.vein([q[s] for q in rings],w*.42,tint(sun,1.34),4)
            for k in range(1,10):
                edge=rings[k+1][s]
                b.vein([mid[k],mid[k].lerp(edge,.56)+toward*w*.39,edge],
                       [w*.56,w*.38,w*.08],tint(sun,1.08),4)
    for j in range(53):
        t=r(0,1)
        x=476+t*520; y=323+118*t+25*sin(t*tau)+r(-39,32)
        d=r(56,108)
        if j%3:x+=92
        a=pos(x,y,d);scale=d/focal
        dx=r(3,14);dy=r(-7,9)
        z=pos(x+dx,y+dy,d+scale*r(-5,5))
        c=pick(['c65c1b','e69128','ffbc36','ce741e','dba045'])
        spine=b.leaf(a,z,scale*dx*.173,c,arc=r(-.7,.63),roll=r(-1.6,1.8))
        b.vein(spine,scale*.076,'ffd283',4)
    b.apply()
