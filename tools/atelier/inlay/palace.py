"""Relief for the original court, tower, north gate and planted cliff."""
from workshop import *

def tower():
    b=Carving('14')
    cap=[(1662,125,54.5),(1663,117,51),(1672,91,40),(1679,83,26),(1680,77,15)]
    def station(z,t,relief=0):
        j=min(int(z),len(cap)-2)
        x,y,w=V(cap[j]).lerp(V(cap[j+1]),z-j)
        w+=relief
        return pos(x+w*cos(t),y+.03*w*sin(t),148*(1-.93*w*sin(t)/1240))
    # Overlapping, staggered blue ceramic courses follow the native curved roof.
    for i in range(13):
        lo=(0,.33,.66,1,1.16,1.32,1.48,1.64,1.80,2,2.38,2.78,3.28,4)[i:i+2]
        n=round(76*(1-.46*(i/13)**1.7))
        for j in range(n):
            a=(j+.5*(i%2))*tau/n
            t=a+tau/n*.981
            u,v=lo
            pts=[station(u,a,.31),station(u,t,.31),station(v,t,.26),station(v,a,.26)]
            c=blend('1e235f','5053c2',.47-.43*cos(a))
            if r(0,1)<.12:c=blend(c,'c7d4ff',r(.046,.33))
            outward=V((cos(a),-sin(a),.5)).normalized()
            b.tile(pts,outward*.073,tint(c,r(.74,1.25)))
    for i in range(18):
        a=tau*i/18
        b.vein([station(j*.125,a,1.29) for j in range(33)],.029,'747ccc' if cos(a)<-.2 else '313565')
    for z in (0,.36,3.92):
        path=[station(z,tau*j/96,1.43) for j in range(97)]
        b.vein(path,.055,'dbc2a5' if z==0 else '5264bc',6)
    # Gold ribs, recessed window channels and blue shadow under the cornice.
    for i in range(17):
        t=(i+.5)*pi/17
        u,v=cos(t),sin(t)
        def p(h,ofs=0):
            x=1662-.28*(h-122)+(52.9+(h-122)*.042)*u
            return pos(x+ofs,h+v*2.27,149*(1-v*.041)-.096)
        c=blend('f5def1','7f7ca2',.45+.41*u)
        b.vein([p(129),p(145),p(176)],[.026,.064,.05],c)
        if i>6 and i<15:
            b.vein([p(138),p(141,-1.3),p(163,-1.2)],[.036,.075,.061],tint(c,.65))
    b.apply()

def gate():
    b=Carving('15')
    def curve(theta,radius,d):
        u,v=cos(theta)*radius,sin(theta)*radius
        return pos(1709+u-.169*v,268+v+.162*u,d)
    for radius,d,c in [(22,128.6,'ebdaaf'),(24,128.54,'7485de'),(32,128.22,'c8d5f3'),(34,128.19,'464b8d')]:
        b.vein([curve(pi+j*pi/52,radius,d) for j in range(53)],.076,c,6)
    for i in range(23):
        a=pi+i*pi/23
        z=a+.94*pi/23
        p=[curve(a,24,129),curve(a,32,129),curve(z,32,129),curve(z,24,129)]
        b.tile(p,toward*.077,pick(['4252a0','2b478f','6868ba','1c396e']))
        t=(a+z)/2
        b.vein([curve(a,27,128.1),curve(t,30.8,128.05),curve(z,27,128.1)],.032,'ffe4b9',4)
        b.stone(curve(t,26,127.89),(.056,.052,.081),'bef5ff',0,5)
    # Door furniture follows the original leaning portals.
    for y in [276,292,310]:
        for side in [-1,1]:
            x=1709-(y-267)*.19+side*8.2
            p=pos(x,y,128.25)
            b.vein([p+V((dx,0,-.17*dx)) for dx in [-.68,0,.68]],[.023,.067,.022],'a26f48')
            for d in [-.43,0,.43]:b.stone(p+V((d,-.051,-.17*d)),(.048,.04,.047),'f3bd67',0,5)
    for x in [1700,1706]:
        p=pos(x,293,128.1)
        b.vein([p+V((.115*cos(j*pi/9),-.06,.16*sin(j*pi/9))) for j in range(19)],.03,'ffce72')
    b.apply()

def court():
    b=Carving('16')
    def mosaic(a,d,z=.06):
        return ground(1645+d*cos(a),348+.507*d*sin(a),28.4)+up*z
    for ring in range(10):
        n=14+ring*6
        for j in range(n):
            t=(j+.5*(ring%2))*tau/n
            a=t+.958*tau/n
            d=.59+ring*2.49
            e=d+2.39
            v=sin(5*t+.36*ring)
            c=blend('294b99','6d9cde',.51+.43*v)
            if ring==9:c='e0c5a6' if j%3==0 else '335fbb'
            b.tile([mosaic(t,d),mosaic(a,d),mosaic(a,e),mosaic(t,e)],up*.018,tint(c,r(.76,1.13)))
    for i in range(5):
        t=i*tau/5+.44
        for side in [-1,1]:
            path=[]
            for j in range(24):
                f=j/23
                path.append(mosaic(t+.79*sin(f*pi)+side*.165*sin(f*pi),2+21*f,.09))
            b.vein(path,[.014+.039*sin(j*pi/23) for j in range(24)],'e4f6ff',5)
    for radius,c in [(26,'bbd5f4'),(27.4,'f1dbb6'),(30.4,'c9ad86')]:
        b.vein([mosaic(j*pi/60,radius,.086) for j in range(121)],.037,c)
    sides=[[(1510,315),(1538,326),(1578,343),(1614,363),(1646,389),(1639,412),(1623,449),(1551,516)],
           [(1710,315),(1704,331),(1709,365),(1743,389),(1786,426),(1803,456),(1841,517)]]
    for side,pts in enumerate(sides):
        path=[ground(x,y,28.4) for x,y in spline(pts,13)]
        for i,(p,q) in enumerate(zip(path,path[1:])):
            tangent=(q-p).normalized()
            u=up.cross(tangent)*.211
            corners=[p-u,p+u,q+u,q-u]
            b.tile(corners,up*.23,pick(['7e786b','a09284','dbb996','938e92']))
            v=(p+q)*.5+up*.231
            w=(q-p)*.443
            b.tile([v-u*.59-w,v+u*.59-w,v+u*.59+w,v-u*.59+w],up*.037,
                   pick(['134977','3268a2','5186b1','6488b4','5995c4']))
        for sign in (-1,1):
            rail=[p+up*.255+up.cross(path[min(len(path)-1,j+1)]-path[max(0,j-1)]).normalized()*(.159*sign) for j,p in enumerate(path)]
            b.vein(rail,.019,'e6c08f')
    b.apply()

def ivy():
    for k,sites in [('18',[(1548,355,109,18,14),(1576,388,84,24,19),(1591,414,72,18,22),
        (1751,362,89,24,17),(1807,381,75,35,34),(1876,428,63,44,39),(1576,270,131,34,33),
        (1497,314,135,22,18),(1468,347,131,20,11)]),
        ('19',[(1787,32,148,51,31),(1879,71,140,72,47),(1580,27,143,41,27)])]:
        b=Carving(k)
        for x,y,d,w,h in sites:
            for i in range(24):
                u=x+r(-w,w); v=y+r(-h,h)
                h0=hit(k,u,v)
                if not h0:continue
                p,n,_=h0
                s=survey(p)[2]/focal
                q=p+V((r(-6,6),-r(1.7,6.1),r(-9,8)))*s
                b.vein([p,p.lerp(q,.5)+up*s,q],[s*.46,s*.28,s*.088],'5d552a',4)
                key=r(.14,.92) if x<1700 and y<400 else r(.025,.52)
                if k=='19':key*=.41
                for j in range(7):
                    a=q.lerp(p,j*.105)
                    end=a+V(((1 if j%2==0 else -1)*r(2.7,8),r(-8,1),r(-5,7)))*s
                    c=blend('112921','b1c92b',key*r(.51,1.16))
                    if x>1700 or y>409:c=tint(c,.61)
                    if i%13==1 and x<1620:c=blend(c,'ffce48',.54)
                    b.leaf(a,end,s*r(.78,2.14),c,arc=r(-.5,.5),roll=r(-1.24,1.4),n=4)
        b.apply()

def town():
    b=Carving('13')
    # Smaller roof returns below the outer court. Footings descend into the
    # same cliff as the garden. All four walls, eaves, gables and ridge exist.
    for x,y,d,sz in [(1496,321,132,1.08),(1472,329,135,.93),(1450,339,131,.87),(1432,347,130,.64)]:
        p=pos(x,y,d)
        X=V((.88,.475,0))*sz
        Y=V((-.475,.88,0))*sz
        Z=up*sz
        def point(i,j,z):return p+i*X+j*Y+z*Z
        def edge(a,e,w,c):b.vein([point(*a),point(*e)],w*sz,c,5)
        b.stone(p-Z*1.56,(2.21*sz,2.71*sz,1.89*sz),'82645a',.27,7,.21)
        rows=[]
        for h in (-.29,1.07,1.65):
            rows.append([b.pt(point(i,j,h),tint(c,.75+.19*h)) for i,j,c in
                [(-.98,-1.23,'fff1cf'),(.98,-1.23,'e1bc8a'),(.98,1.23,'ac8986'),(-.98,1.23,'ddd0b7')]])
        b.rings(rows)
        for side in [-1,1]:
            a=side*1.25
            tri=[point(-1,a,1.62),point(1,a,1.62),point(0,a,2.73)]
            b.tile(tri,Y*.063*side,'ecdaae')
            for i in (-.95,0,.95):edge((i,a,.07),(i,a,2.62-abs(i)),.059,'7d4430')
            edge((-1,a,1.64),(1,a,1.64),.084,'a65a38')
            for r0 in [-.48,.48]:
                tile=[point(r0+i,a*1.012,.89+z) for i,z in [(-.22,-.32),(.22,-.32),(.22,.32),(-.22,.32)]]
                b.tile(tile,Y*.05*side,'5f4253')
                edge((r0,a*1.07,.64),(r0,a*1.07,1.13),.071,'ffde7d')
            for i in range(6):
                u=i/6;v=(i+1)/6
                for j in range(8):
                    y0=-1.51+j*.38
                    corners=[point(side*1.27*e,f,2.84-1.37*e) for e,f in [(u,y0),(v,y0),(v,y0+.379),(u,y0+.379)]]
                    b.tile(corners,Z*.073,pick(['305ab3','314c9f','415dbb','5f84d0','597cc9']))
            edge((0,a*1.24,2.91),(side*1.32,a*1.24,1.48),.065,'6d4629')
        edge((0,-1.59,2.91),(0,1.59,2.91),.071,'ebca89')
    b.apply()
