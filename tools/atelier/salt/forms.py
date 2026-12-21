"""Physical additions to the Atelier salt gorge. Distances in metres."""
from workshop import *
from space import close_site, edges_used


def seal():
    for key, obj in groups.items():
        mesh = obj.data
        before = column(mesh.vertices, "co", 3)
        close_site(scene, obj, 2, salt_gorge=True)
        if key == "00":
            # Preserve the original dome vertices and continue behind the camera.
            coords = column(obj.data.vertices, "co", 3)
            coords[:len(before)] = before
            obj.data.vertices.foreach_set("co", coords.ravel())
            obj.data.update()
        assert np.all(edges_used(obj.data) == 2)
        obj["Atelier original points"] = len(before)


def crystal(body, base, tip, width, dye, turn):
    axis = (tip-base).normalized()
    east = axis.cross(V((0,-1,0))).normalized()
    north = axis.cross(east)
    # Split each prism arris into a pair of close edges. The broken terminations
    # are oblique, with one high face and a smaller secondary bevel.
    sides = []
    pitch = r(-.6,.6)
    for i in range(6):
        a = turn + tau*i/6
        v = (east*cos(a) + north*sin(a)*.86)*r(.92,1.06)
        sides.append((v, width*(pitch*cos(a)+r(-.14,.14)), r(.73,1.15)))
    rows = []
    for t, radius, bevel, light in [(0,.88,0,.51),(.17,1,0,.79),(.68,.99,0,1),
                                     (1,.965,-.31,1.17),(1,.82,-.105,1.36),(1,.48,0,1.5)]:
        row = []
        for i,(v,h,f) in enumerate(sides):
            for j in [-1,1]:
                w = v.lerp(sides[(i+j)%6][0],.052)
                q = base.lerp(tip,t)+width*radius*w+axis*(bevel*width+(h if t==1 else 0))
                c = blend(dye,'fff7de',.07 if j==1 else .18)
                row.append(body.pt(q,tint(c,light*f)))
        rows.append(row)
    body.rings(rows)


def outcrops():
    toe = Carving("06")
    # Small twins at the exposed roots, with gaps into the dark gallery.
    for x,y,w,h,k in [(-3.75,37,.17,3.17,.24),(-2.95,36.7,.12,2.1,.21),
                      (-2.3,37.4,.24,3.54,.28),(-1.26,36.3,.11,1.8,.25),
                      (-.48,36.8,.16,2.85,.36),(.38,37,.14,2.25,.25),
                      (1.94,38.1,.14,1.63,.12),(2.52,36.7,.125,1.12,.16),
                      (3.65,38,.19,.94,-.11),(4.25,37,.18,1.84,-.09)]:
        for j in range(4):
            root=V((x+r(-w,w),y+r(-w,w),-.14))
            length=h*(1 if not j else r(.25,.82))
            crystal(toe,root,root+V((length*(k+r(-.09,.09)),r(-.22,.3),length)),
                    w*(1 if not j else r(.3,.72)),pick(['83d5d7','bde4db','e6dfbc','6fbec6']),r(0,1))
    toe.apply()
    # Twin crystals, nacre and tiny cubic salt aggregates on real faces.
    for key,anchors in {
        '04':[(337,231),(352,179),(284,252),(289,306),(323,285)],
        '05':[(275,411),(281,464),(241,543),(288,521),(257,598),(249,644)],
        '03':[(404,462),(397,403),(422,532),(396,661)],
        '08':[(228,233),(185,405),(191,459),(200,306),(145,545)],
        '09':[(446,280),(441,404),(459,476),(492,610),(522,689)],
        '13':[(71,688),(139,825),(181,905),(470,829),(520,790)]}.items():
        body=Carving(key)
        cold=key in ('03','04','05')
        for x,y in anchors:
            for j in range(42):
                u,v=r(-10,10),r(-2,2)
                hitpoint=hit(key,x+u,y+.42*u+v+r(-3,3))
                if hitpoint is None: continue
                p,n,_=hitpoint
                unit=survey(p)[2]/focal
                scale=unit*r(.23,2.15)*(1.4-abs(u)*.083)
                if cold and j%6==0:
                    crystal(body,p-n*scale,p+(up*2.4+n)*scale,scale*.69,
                            pick(['96d3cc','cbe5dc','9cbec0']),r(0,1))
                else:
                    tone=pick(['eff4e1','9ccbc7','c3d5c9']) if cold else pick(['ffd997','ffeabb','e09954','bf692d'])
                    body.stone(p,(scale,scale*.81,scale*r(.42,1.38)),tone,r(-1,1),4,.18)
        body.apply()


def scree():
    floor=Carving('12')
    for _ in range(1150):
        x=pick([-1,1])*r(1.62,6.8)+.92
        y=r(14.7,33)
        if abs(x-1.36)<.86 and 19<y<25: continue
        ok,p,_,_=floor.obj.ray_cast(V((x,y,2)), -up)
        if not ok: continue
        w=.011+r(0,1)**3*.125
        h=w*r(.21,.65)
        tone=pick(['ae6e3b','e6bf7f','f3e1b4','e6b571','c9b894','ecd7ad'])
        floor.stone(p,(w,w*r(.4,1),h),tone,r(-.6,.6),pick([4,5,6]),.26)
    floor.apply()


def cloak():
    cloth=Carving('16')
    # A pleated crimson travelling cape hangs from the left shoulder,
    # leaving the pack, wrist, lamp, staff and boot silhouettes visible.
    d=survey(ground(362,927,0))[2]
    rows=[]
    for j in range(17):
        t=j/16
        w=2.9+4.5*t
        row=[]
        for sign in [1,-1]:
            for i in (range(21) if sign==1 else reversed(range(21))):
                u=i/10-1
                a=3.25*pi*u+.82*t
                x=358.1+w*u-1.65*t*t
                y=866+28*t+t**5*(2.6*sin(4*u)+1.2*sin(a))+u*u*1.7
                z=d-.177-.19*t-.048*sin(a)*(.42+t)+sign*.012
                dye=blend('680f14','c62b15',.46+.43*sin(a-.71))
                if j==15: dye=blend(dye,'e79737',.54)
                row.append(cloth.pt(pos(x,y,z),dye))
        rows.append(row)
    cloth.rings(rows)
    for j in range(3):
        path=[pos(355+i,866+.52*j+.58*sin(i*.42),d-.182-.027*j) for i in range(12)]
        cloth.vein(path,.012,['a5140c','cc3919','e99533'][j])
    cloth.apply()


def fissures():
    # Walk over adjacent exposed faces. Break the vein whenever a ray
    # would jump across air, keeping all filaments local to their parent.
    for key,center,spread,angle,count in [
        ('04',(320,241),(39,110),1.83,140),('05',(262,525),(71,170),1.88,210),
        ('03',(415,510),(45,198),1.56,100),('06',(265,765),(67,49),1.88,86),
        ('08',(135,325),(111,282),1.01,245),('07',(177,235),(165,216),1.13,154),
        ('09',(519,377),(94,328),2.13,324),('14',(210,1126),(212,73),.32,87),
        ('13',(300,807),(280,137),2.31,163)]:
        body=Carving(key)
        glass=key in ('03','04','05','06')
        for _ in range(count):
            x,y=[c+r(-w,w) for c,w in zip(center,spread)]
            a=angle+r(-.11,.11) if glass else angle+r(-.33,.33)+pick([0,0,1.29])
            unit=r(.09,.46) if glass else r(.13,.57)
            steps=rng.randint(5,22)
            path=[]
            widths=[]
            tone=pick(['c7eae8','b1dfd9','548287','f7f6d8']) if glass else pick(['68391f','813d19','3e241b','a15a2d','b77842'])
            if key=='14':tone=pick(['372522','917459','595349','40322a'])
            for j in range(steps):
                found=hit(key,x,y)
                if found is None:break
                p,n,_=found
                px=survey(p)[2]/focal
                if path and (p-path[-1]).length>px*6:break
                path.append(p-n*(.15*px*unit))
                widths.append(px*unit*(.24+.76*sin(pi*j/steps))*r(.78,1.2))
                if glass:a+=r(-.035,.035)
                else:a+=r(-.3,.3)
                x+=cos(a)*1.74
                y+=sin(a)*1.74
            if len(path)>3:
                body.vein(path,widths,tone,4)
        body.apply()


def repair_seam():
    # In the source, 40 tiny bipyramids were generated with zero width.
    # Retain their two axial endpoints and give the four coincident middle
    # vertices a narrow diamond section orthogonal to each original segment.
    obj=groups['01']
    mesh=obj.data
    p=column(mesh.vertices,'co',3)
    fixed=0
    for i in range(2,len(p)-3):
        if not np.all(p[i:i+4]==p[i]): continue
        axis=V(p[i-1]-p[i-2])
        u=axis.orthogonal().normalized()*min(.016,axis.length*.038)
        v=axis.normalized().cross(u)*.61
        for j,delta in enumerate((u,v,-u,-v)):
            p[i+j]+=np.array(delta)
        fixed+=1
    assert fixed==40,fixed
    mesh.vertices.foreach_set('co',p.ravel())
    mesh.update()
    obj['Repaired mineral ridges']=fixed
