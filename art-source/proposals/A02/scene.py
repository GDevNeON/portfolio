"""A02 • Salt fissure, counter-lit western outcrop and doubled crystal edges."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'A01'))
from atelier import Atelier, catmull, clamp, col, mix, ramp, tint, sin, cos, pi, tau, Vector


a = Atelier(__file__, 9, 2211, 'Low selenite fans rising out of the left salt bank.')
r, pick, P = a.r, a.pick, a.p
a.camera('wide',P(8,0,4.5),16,size=(1600,900))
a.camera('side',P(8.9,3.6,4.38),12.8,yaw=-14,tilt=8)
a.camera('addition',P(8.63,.72,3.02),10.2,yaw=6,tilt=8)
a.sky(16,['448e9e','7fc3cb','f4f0d9','f8f7df','b6ece9','7cdbdf'],9,.53,'ffffeb',.54)
teal = ['133442','174d5a','22727b','43a6aa','96d5cc','def8df','fffcdf']
blue = ['194451','317785','65bbc0','90e8e0','d6fff3','fffce4']
alabaster = ['5b6a6c','8a9693','acb9b1','dedac1','fff7d9','fffef6']
salt = ['977555','c6a27a','e5cc9c','fae7ba','fffae2']
orange = ['451e19','7e311b','aa4216','d27722','fcb03e','ffda86']
umber = ['2c2020','543328','865036','ac6430','ec9036']
warm = ['4e2b1c','864026','bc6f35','d4a471','ffe4b4']

# Elliptic but sharply cleaved prisms. Each facet has its own color discontinuity,
# reflected stripes and chipped inclusions that survive a turn of the camera.
def crystal(base, height, radius, bend, pal, phase=0, detail=True):
    x,y,z = base
    facets = 7
    angle = r(-.3,.3) + phase
    angles = [i*tau/facets + angle +r(-.073,.073) for i in range(facets)]
    radius_scale = [r(.88,1.13) for i in range(facets)]
    crown = [r(.73,.92) for i in range(facets)]
    flare = r(.01,.052)
    def point(i,k):
        w = radius * radius_scale[i] * (1-.19*min(1,k))
        phi = angles[i]
        if k > crown[i]:
            w *= max(.001,(1-k)/(1-crown[i]))
        return Vector((x+cos(phi)*w + bend*k + flare*height*k*k,y+sin(phi)*w*.83+.13*k,
                       z+k*height))
    for i in range(facets):
        b = (i+1)%facets
        lum = r(.17,.69) + .12*cos(angles[i])
        rows = []
        for j in range(13):
            t = j/12
            p1, p2 = point(i,t*crown[i]),point(b,t*crown[b])
            center = p1.lerp(p2,.8)
            stripe = .13 if i%2 == 0 else -.05
            row = []
            for k,(p,u) in enumerate([(p1,-.056),(center,0),(p2,stripe)]):
                value = lum + u + .33*t + .08*sin(9*t+phase) - .15*(1-t)
                c = ramp(pal,value)
                row.append(a.b.vtx(p, c))
            rows.append(row)
        for u,v in zip(rows, rows[1:]):
            a.b.f.extend([(u[0],u[1],v[1],v[0]),(u[1],u[2],v[2],v[1])])
        peak = point(i,1)
        a.b.f.append((a.b.vtx(point(i,crown[i]),ramp(pal,lum+.22)),
                      a.b.vtx(point(b,crown[b]),ramp(pal,lum+.46)),
                      a.b.vtx(peak,ramp(pal,.98))))
        if not detail:
            continue
        shine = [(*point(i,t),radius*.012) for t in (.035,.52,crown[i],.995)]
        a.sweep(shine, ramp(pal,r(.68,.99)),4)
        for j in range(24):
            u,t = r(.025,.95),r(.08,.88)
            h = min(.98,t+r(.017,.22))
            def edge(k):
                pos = point(i,k*crown[i]).lerp(point(b,k*crown[b]),u)
                pos.y -= .007
                return pos
            a.leaf(edge(t),edge(h),radius*r(.002,.022),ramp(pal,r(.46,.96)))
        for j in range(12):
            u,t=r(.07,.9),r(.17,.84)
            p = point(i,t*crown[i]).lerp(point(b,t*crown[b]),u)
            q = r(.008,.058) * radius
            a.stone(p,(q,q*.64,q*.81),ramp(pal,r(.65,.99)),n=5,m=3,rough=.44)

a.layer('Remote salt | white lips',.58)
for i in range(24):
    x,y = r(1,15),r(10,13)
    h = r(3.3,7.5)-max(0,1-abs(x-8.4)*.5)*1.8
    crystal((x,y,.3),h,r(.29,.84),r(-.65,.62),alabaster,detail=False)
a.layer('Deep throat | reflected cyan',.8)
for i in range(16):
    x,y = r(6.25,10.41),r(7.8,9.1)
    a.stone((x,y,1.88),(r(.53,1.09),.65,r(1.76,3.41)),['08242b','153c47','185464','418b91'],
            rough=.17,power=.59,skew=r(-.11,.21))
a.layer('Spine | overlapping needle facets',.67)
for x,y,h,w,b,p in [(7.3,6.5,7.29,.67,1,teal),(6.44,6.2,6.31,.87,.7,teal),
                  (6.72,5.74,5.94,.55,.76,alabaster),(6.19,5.25,4.25,.58,.78,alabaster),
                  (7.59,6.1,4.65,.26,.36,blue),(9.57,6.7,6.45,.67,-.18,alabaster),
                  (9.07,6,5.34,.42,-.2,blue),(9.62,5.67,5.1,.5,.4,alabaster),
                  (10.3,5.4,6.24,.42,-.62,teal),(8.76,7.2,4.6,.19,-.27,teal)]:
    crystal((x,y,.52),h,w,b,p)
for i in range(43):
    x = r(5.3,10.5)
    h = r(.36,1.46)*min(1,.27+abs(x-8.4))
    crystal((x,r(3.8,5.1),.75),h,r(.047,.2),r(-.16,.24),pick([blue,alabaster]),detail=False)

# Sunlight on salt floor: an irregular patch of light narrows at the foot of the traveller.
a.layer('Salt pan | umber to reflected gold',1.3)
rows = []
for j in range(80):
    y = -10 + j*.218
    row = []
    for i in range(94):
        x = -7 + i*.325
        u = x - 8.35 + sin(y*1.73)*.17
        light = 1 - abs(u)/(4.62+.33*y)
        light += r(-.045,.045)+ .051*sin(x*3.1+y*5.4)
        if y < -3.28 + abs(u)*.38:
            light -= .74
        c = ramp(['55302a','885542','c28757','e8ce9d','fff2ce','fff5dc'],.14+light)
        z = .95 + r(-.018,.018) + .024*cos(u*4+y*.6)
        row.append(a.b.vtx((x,y,z),c))
    rows.append(row)
for a1,b1 in zip(rows,rows[1:]):
    for i in range(1,len(a1)):
        a.b.f.append((a1[i-1],a1[i],b1[i],b1[i-1]))
for i in range(1250):
    y=r(-6,5)
    x=r(6.6,10.7) if y>0 else r(3.6,12.1)
    z=.978+r(-.014,.017)
    p = salt if y>-3 else warm
    a.leaf((x,y,z),(x+r(.02,.37),y+r(-.04,.064),z+.007),r(.001,.014),ramp(p,r(.33,.97)))

# Fracture masses are deep and offset; the rear walls show through the turn.
def ridges(s):
    for i in range(32):
        y = r(-1,4.2)
        h = r(3.06,11.1)
        x = 8+s*(2.93+.057*(h-4)**2+r(-.32,.44))
        w = r(.38,.97)
        a.stone(P(x,y,h),(w,w*r(.67,1.34),r(.58,1.58)),
                [mix(c,'ffebaf',r(.02,.12)) for c in orange],rough=.31,n=13,m=8,
                power=.68,slope=r(-.45,.45),skew=r(-.54,.39),light=(-s*.77,-.08,.66))
    faces=[]
    for i in range(84):
        y=r(-1.36,2.65)
        h=r(1.46,10.46)
        x=8+s*(3.66+.036*(h-4)**2+r(-.42,3.96))
        w = r(.6,1.84)
        pal = orange if i%4==0 or abs(x-8)<4.45 else umber
        faces.append(len(a.b.v))
        a.stone(P(x,y,h),(w,r(.71,1.39),r(.93,2.66)),pal,rough=.23,
                n=14,m=10,slope=r(-.51,.54),skew=r(-.39,.41),light=(-s*.72,-.09,.55),power=.66)
    # Fracture lines follow existing edges of the faceted rock shell.
    # No repeated, screen-facing strokes floating in front of the wall.
    for i in range(51):
        origin=faces[int(r(0,len(faces)-.001))]
        now=int(r(8.05,12.91))
        depth=int(r(2.02,5.72))
        scale=r(.005,.021)
        ink=pick(['451e18','5a2618','ad6231'])
        path=[]
        for k in range(depth+1):
            now=max(7,min(13,now+round(sin(i*3.7+k*2.05)*.73)))
            x,y,z=a.b.v[origin+14*(8-k)+now]
            path.append((x,y-.009,z,.001+scale*sin(pi*k/depth)))
        a.sweep(path,ink,n=5)
    for i in range(38):
        h=r(2.6,9.35)
        x=8+s*(2.57+.065*(h-4)**2+r(-.24,.33))
        yy = r(.15,2.53)
        w=r(.05,.27)
        a.stone(P(x,yy,h),(w,w,r(.05,.28)),pick([salt,orange]),rough=.33,n=7,m=4,
                power=.68,slope=r(-.63,.83),light=(-s*.68,-.07,.64))
a.layer('Cavity | umber polygonal fissures',1.28)
for s in (-1,1):
    a.stone((8+s*6.6,2.66,5.77),(4.13,2.03,8.17),umber,rough=.13,power=.53)
    ridges(s)
a.layer('Litter | amber cleaved blocks',1.21)
for s in (-1,1):
    for i in range(223):
        y = r(-5.34,4.12)
        d = r(.03,1)**1.31
        x = 8.36 + s*(.76+4.76*d+.34*abs(y-1.48))
        w = r(.07,.2)+d*r(.17,1.08)
        z = .91 + d*.53
        palette = pick([salt,warm,alabaster]) if d<.6 else pick([warm,orange])
        a.stone((x,y,z),(w,w*r(.59,1.27),w*r(.37,1.31)),palette,rough=.28,
                power=.68,slope=r(-.47,.65),n=9,m=6,light=(-s*.43,.13,.88))
for i in range(24):
    x,y = r(2.36,13.23), r(-6.72,-5.29)
    a.stone((x,y,.81),(r(.25,1.05),.61,r(.17,.66)),umber,rough=.2,power=.73,slope=r(-.72,.62))
a.layer('Addition | left salt fans',.75,True)
for i in range(16):
    k = i/15
    x,y=5.57+1.65*k,r(.08,.65)
    crystal((x,y,1.02), r(.94,1.49)*(1.47-.92*k),r(.075,.22),.24+k*.24,
            pick([alabaster,blue,blue]),detail=i%2==0)

# A pin of red against the pale salt, with pack, sash, boots, scarf and walking pole.
a.layer('The walker | vermilion',.83)
x,y,z = 8.41,.68,.963
a.stone((x+.13,y-.56,z+.004),(.12,.58,.009),['a8794e','b28857','d09452'],slope=.02)
for s in (-1,1):
    a.sweep([(x+s*.056,y,z+.012,.029),(x+s*.044,y,z+.14,.028),(x+s*.04,y,z+.265,.047)],
            ['38251e','673725','9c5339'],8)
    a.stone((x+s*.055,y,z+.015),(.048,.044,.027),'433332')
    a.sweep([(x+s*.112,y,z+.231,.016),(x+s*.109,y,z+.326,.022),(x+s*.057,y,z+.409,.042)],
            ['52301f','ca5228','ff9647'],7)
a.vase((x,y,z),[(.189,.101),(.26,.082),(.32,.066),(.4,.089),(.435,.045)],
       ['4d201f','962d1d','c84322','f2923b'],14)
a.stone((x,y,z+.495),(.054,.053,.072),['322021','763226','933b25'],n=14)
a.sweep([(x-.04,y,z+.522,.018),(x-.092,y-.02,z+.575,.013),(x-.11,y,z+.68,.001)],
        ['643722','bb4f28','f08d37'],7,3)
a.solid([(x-.04,z+.35),(x-.123,z+.385),(x-.096,z+.21),(x+.012,z+.231)],
        y-.065,.052,['38241a','694224','9a7444'])
a.sweep([(x+.159,y,z+.007,.009),(x+.101,y,z+.327,.009),(x+.077,y,z+.464,.007)],'4a3028',6)
# Staggered buttresses anchor the amber lobes to the salt pan. The far
# edges of the vestibule remain dark against the light well beyond.
a.layer('Vestibule | footing, mineral crust and hanging ledges',1.27)
basalt=['1c151a','2d1d1e','4d2820','74391e','9c5825','c28943']
rust=['401c16','622711','813414','bb571b','e6932b','ffbb5d']
for side in (-1,1):
    for j in range(16):
        x=8.23+side*r(3.18,4.13)
        y=r(.31,3.14)
        w=r(.49,.91)
        h=r(.82,2.41)
        a.stone((x,y,h+.54),(w,r(.71,1.13),h),rust if j%4 else orange,
                n=10,m=8,rough=.23,power=.48,skew=r(-.39,.28),slope=r(-.16,.21),
                light=(-side*.73,-.11,.67))
    for j in range(24):
        x=8+side*r(5.49,8.76)
        y=r(-1.89,-.84)
        h=r(2.93,5.94)
        a.stone((x,y,h+.17),(r(.71,1.54),r(.59,.89),h),basalt if j%3 else umber,
                n=11,m=8,rough=.19,power=.49,skew=r(-.64,.51),slope=r(-.17,.25),
                light=(-side*.82,-.02,.49))
    for j in range(21):
        t=r(0,1)
        x=8.11+side*(1.12+4.78*t)
        y=r(-2.88,-.52)
        z=9.56-.67*t+r(.16,.79)
        w=r(.33,1.11)
        a.stone((x,y,z),(w,.79,w*r(.59,1.82)),rust if t<.39 else basalt,
                n=10,m=8,rough=.27,power=.68,skew=-side*.29,slope=side*.42,
                light=(-side*.72,-.09,-.52))
    for j in range(46):
        y=r(-4.2,-.36)
        x=8.28+side*(r(2.58,4.69)-.16*y)
        w=r(.14,.79)
        a.stone((x,y,.86+.2*w),(w,r(.43,.87),w*r(.53,1.62)),pick([warm,orange,salt,umber]),
                rough=.19,power=.67,skew=r(-.33,.31),slope=r(-.64,.62),n=9,m=5,
                light=(-side*.64,0,.73))
    for j in range(25):
        x=8.31+side*r(2.82,3.87)
        y=r(-.84,1.78)
        h=r(.08,.44)
        crystal((x,y,1.11),h,r(.027,.119),-side*r(.02,.18),
                pick([salt,alabaster,blue]),detail=False)
a.layer('Selenite | bright ribbons in the first light',.63)
for i in range(17):
    x,y=r(9.56,10.49),r(2.23,3.02)
    h=r(.21,.92)
    crystal((x,y,.87),h,r(.054,.13),r(-.28,.04),pick([teal,alabaster,blue]),detail=False)
for j in range(94):
    x,y,z=r(5.74,10.54),r(1.54,5.68),r(1.34,6.87)
    w=r(.001,.012)
    a.stone((x,y,z),(w,w,w*1.41),pick(['fffae5','f9f9cc','a8e2db','aff1f6']),
            n=5,m=3,rough=.15)
# Darkest neutral is the cool crack, not the amber boulder in front of it.
for b in a.layers:
    if b.name.startswith(('Cavity','Vestibule','Litter','Salt pan')):
        for i,(x,y,z) in enumerate(b.v):
            u=abs(x-8.23)
            f=clamp((u-1.94)/4.47)
            low=clamp((-y-1.29)/5.43)
            airmass=clamp((z-5.12)/4.23)
            g=.065*sin(2.87*z+x*1.62)+.038*sin(7.1*x+4.4*z)
            shadow=clamp(.8*f+.56*airmass*clamp(u/3)+.62*low+g)
            if b.name.startswith('Litter'): shadow*=.86
            if b.name.startswith('Salt pan'): shadow*=.73
            c=b.c[i]
            if b.name.startswith(('Cavity','Vestibule')):
                c=mix(c,'f15a1f',.143*clamp((4.25-u)/1.76))
            c=mix(c,'27151b',.65*shadow)
            b.c[i]=c
    elif b.name.startswith(('Spine','Addition')):
        for i,(x,y,z) in enumerate(b.v):
            c=b.c[i]
            contrast=.058 if b.extra else .11
            b.c[i]=tuple(clamp(t*(1+contrast)-.72*contrast) for t in c)
a.contact=.41
a.finish()
