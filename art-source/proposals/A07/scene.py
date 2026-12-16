"""A07 | Cities of air. Open colonnades, suspended walk and a diving wing."""
import sys
from pathlib import Path

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'A06'))
from pigment import *

init('A07  |  Cities of air',(.91,.31,.57),70719)
sky([(-14,'add8f2'),(1,'b7daf0'),(3.2,'6fcef0'),(4.5,'1eb2d9'),(6.6,'0173aa'),(9.,'034775'),(12.,'032e58')],
    (-2.,7.4,3.8),'66dffc',.38)
group('Penumbra  |  planets','silk')
def planet(x,y,z,r,left,right):
    def light(a,b,c,h):
        t=sat(.52+.44*a+.21*c+.15*b)
        return tint(left,right,t*t)
    orb(aim(x,y,z),r*(1+y/D),left,88,52,shade=light)
planet(3.37,59,5.39,1.69,'0a8cbe','66bedb')
planet(5.03,48,5.07,.32,'1188bc','61d1e1')
planet(5.59,63,9.36,.42,'054976','1976a0')
planet(5.46,54,4.23,.15,'349dcc','71c3de')
streaks(44,44,3.1,6.8,-10.,10.,('8bdbed','7bccdf','ccefff'),.13)
streaks(7,48,8.9,10.0,-5,4.,('6db3d9','8bc5e1'),.26)
for x,d,z,w,h in [(-10,29,3.2,4,1.24),(-4,38,2.7,4.7,.85),(3.,32.,2.56,7.,.95),
                  (9.,23,2.22,6.3,1.09),(.2,18.,2.15,4.4,1.09),(8.,14.,1.6,3.88,.7),
                  (1.,11.,.73,5.,1.06),(6.,7.,-.3,5.,1.24),(-4.,9,1.14,5.,1.19)]:
    cloud(x,d,z,w,h,('86a6c7','e4f3ff'),23,.21,4)
cloud(-9,11.,9.6,6.,2.51,('19345e','a8c6e7'),26,.04,6)
cloud(-5.6,9.6,9.05,2.83,1.26,('315277','f9f5e4'),21,.23,4)
cloud(-1.25,8.,9.08,2.1,.57,('577997','f9faff'),20,.37,4)
cloud(-7.3,4.,5.45,3.2,1.19,('3b5474','92a6b7'),16,.16,3)

# Warm upholstery is visually distinct from the ring of chased metal and the cooler open trusses.
brass=('53354a','ed9e51')
gold=('5a3646','ffda80')
ivory=('81585a','fff0b7')
tile=('723543','f39152')
iron=('151d34','70627a')
deep=('0f1a32','46385e')
window=('203357','55cdde')
glint=('9f6242','fff0ba')
light_cyan=('24b8dc','a9f6ff')

def dome(base,r,h,haze=0.,detail=1.,name='Outrider'):
    x,y,z=base
    f=lambda c:tone(c,'a7d6ea',haze)
    def p(t,m=1.,a=0.):
        return offset(base,m*r*cos(t),m*r*sin(t),a*h)
    group(name+'  |  copper silk and gold cable','gold')
    profile=[(-.095*h,.84*r),(0,r),(.091*h,.995*r),(.235*h,.962*r),
             (.47*h,.851*r),(.67*h,.72*r),(.84*h,.534*r),(.95*h,.305*r),(1.0*h,.022*r)]
    shell(base,profile,f(gold),52 if detail else 24,
          paints=[f(c) for c in (iron,brass,tile,brass,gold,gold,ivory,ivory,gold)])
    n=32 if detail>1 else 16 if detail else 9
    for i in range(n):
        a=tau*i/n
        roof=[p(a-.055*(1-v/h),k/r+.007,v/h) for v,k in profile[2:]]
        stroke(roof,[.004*r,.009*r,.004*r,.001*r],f(brass),6,2)
        if detail:
            stroke([p(a,.982,.193),p(a+pi/n,.885,.437),p(a+tau/n,.982,.193)],
                   (.002*r,.006*r,.002*r),f(ivory),5,3)
            w=p(a+pi/n,.946,.283)
            orb(w,(r*.014,r*.014,h*.035),f(glint),8,5)
    for m,k,b,c in [(1.001,.063,.016,ivory),(.997,.116,.012,iron),(.985,.179,.011,glint),
                    (.93,-.043,.023,brass),(.905,-.052,.01,light_cyan)]:
        band(offset(base,0,0,h*k),r*m,r*m,r*b,f(c),n=max(24,n*2))
    group(name+'  |  inverted cup','gouache')
    shell(base,[(-.92*h,.15*r),(-.68*h,.39*r),(-.38*h,.78*r),
                (-.21*h,.89*r),(-.12*h,.93*r),(0.,.985*r)],f(iron),n*2,
          paints=[f(c) for c in (deep,iron,iron,brass,tile,brass)])
    if detail:
        for i in range(n):
            a=tau*i/n
            A=p(a,.925,-.135);B=p(a+pi/n,.71,-.469);C=p(a+tau/n,.925,-.135)
            stroke([A,B,C],(.011*r,.018*r,.011*r),f(brass),6)
            stroke([B,p(a+pi/n,.421,-.685),p(a+pi/n,.166,-.94)],(.01*r,.015*r,.008*r),f(iron),6)
            stroke([A,p(a,.978,-.057)],.01*r,f(iron),6)
            if detail>1:
                stroke([p(a,.922,-.13),p(a+pi/n,.88,-.24),p(a+tau/n,.922,-.13)],
                       r*.003,f(glint),6)
                orb(p(a+pi/n,.73,-.465),r*.021,f(tile),7,6)
        for m,k in ((.39,-.66),(.67,-.45),(.877,-.242)):
            band(offset(base,0,0,h*k),r*m,r*m,.008*r,f(iron),n=n*2)
    if detail>1:
        shell(base,[(.98*h,.027*r),(1.11*h,.036*r),(1.17*h,.018*r),(1.39*h,.013*r),(1.71*h,.0005*r)],f(iron),18)
        orb(offset(base,0,0,1.155*h),.017*r,f(glint),12,7)

def lantern(p,r,h,haze=0.,name='Hanging ward',ornate=False):
    f=lambda c:tone(c,'a7d6ea',haze)
    group(name+'  |  fluted piers','gouache')
    sections=[(-h,.012*r),(-.71*h,.22*r),(-.657*h,.5*r),(-.612*h,.44*r),(-.55*h,.73*r),
              (-.49*h,.69*r),(-.455*h,.52*r),(-.431*h,.35*r),(-.21*h,.29*r),(-.18*h,.56*r),
              (-.158*h,.62*r),(-.06*h,.35*r),(0,.4*r)]
    shell(p,sections,f(iron),20,smooth=False,
          paints=[f(c) for c in (iron,iron,brass,iron,deep,iron,brass,iron,iron,brass,iron,deep,iron)])
    if ornate:
        for j in range(12):
            a=j*tau/12
            L=offset(p,r*.31*cos(a),r*.31*sin(a),-.44*h)
            U=offset(p,r*.315*cos(a),r*.315*sin(a),-.18*h)
            stroke([L,U],(.035*r,.025*r),f(brass),6)
            t=a+pi/12
            v=offset(p,.727*r*cos(t),.727*r*sin(t),-.532*h)
            stroke([v,offset(v,0,0,.035*h)],.021*r,f(glint),6)
        for z,m,k in [(-.16,.65,.046),(-.205,.46,.025),(-.448,.56,.023),(-.616,.48,.03),(-.67,.4,.039)]:
            band(offset(p,z=z*h),m*r,m*r,k*r,f(brass),n=32)
        for z,rz,col in [(-.48,.75,tile),(-.69,.27,glint)]:
            band(offset(p,z=z*h),rz*r,rz*r,.014*r,f(col),n=32)
    dome(p,r,r*.386,haze,1. if ornate else 0.,name)
    stroke([offset(p,z=r*.36),offset(p,z=r*.96)],(.037*r,.0001),f(iron),7)


def truss(a,b,height,col,lit,n=8,feature=False):
    group('Proposed  |  suspension arcade' if feature else 'Satellite  |  trestles','gold',feature)
    a=V(a);b=V(b)
    def at(t,z=0,dy=0):
        return offset(a.lerp(b,t),0,dy*height,(z-.21*sin(pi*t))*height)
    for dy in (-.21,.21):
        for z,rad in ((-.22,.085),(.29,.053),(.78,.026)):
            path=[at(j/(n*3),z,dy) for j in range(n*3+1)]
            stroke(path,rad*height,lit if z>.26 else col,7)
        for j in range(n):
            t=j/n
            m=(j+.5)/n
            e=(j+1)/n
            stroke([at(t,-.66,dy),at(t,.81,dy)],(.023*height,.054*height,.025*height),col,6)
            stroke([at(t,-.37,dy),at(m,.21,dy),at(e,-.37,dy)],
                   (.046*height,.064*height,.046*height),col,7,4)
            if feature:
                stroke([at(t,.29,dy),at(m,.705,dy),at(e,.29,dy)],.023*height,lit,6,4)
                orb(at(t,.81,dy),height*.063,glint,8,6)
                if j%2:
                    stroke([at(t,-.28,dy),at(t,-1.13,dy)],(.016*height,.006*height),col,6)
                    orb(at(t,-.87,dy),(.05*height,.053*height,.122*height),glint,9,7)
    for i in range(2*n):
        w=at((i+.5)/(2*n),.03)
        prism(w,((b-a).length/(2*n)*.985,.41*height,.08*height),col,0.,atan2(b.y-a.y,b.x-a.x))

# Resolved station at left. Long dark pylons hang below a sunlit, ribbed skin.
center=V((-3.13,1.02,7.03))
dome(center,3.84,1.17,0.,2.,'The crown')
for j in range(11):
    a=tau*j/11
    p=offset(center,1.74*cos(a),1.74*sin(a),-.65)
    group('Crown  |  clustered rib cages','gouache')
    for dx in (-.06,.06):
        stroke([offset(p,x=dx),offset(p,dx+.2*cos(a),.13*sin(a),-.52),offset(p,.46*cos(a),.47*sin(a),-1.23)],
               (.071,.057,.048),iron,8)
    stroke([offset(center,3.12*cos(a),3.12*sin(a),-.28),p,offset(center,.94*cos(a),.94*sin(a),-1.23)],
           (.045,.149,.04),iron,7,2)
for i,(x,y,z,rad,h) in enumerate([(-5.05,-.16,5.54,.65,2.95),(-1.34,-.35,5.21,.53,2.47),
        (-2.37,.24,4.08,.77,2.19),(-3.52,1.69,4.58,.98,2.88),(-5.24,1.82,4.47,.85,1.98),
        (-.87,.25,5.82,.43,1.97),(-3.04,-1.82,6.61,.54,1.46),(-5.02,-.41,3.72,.36,1.18),
        (-1.74,-.19,3.65,.38,1.29),(-.42,1.47,4.4,.31,1.39)]):
    lantern(V((x,y,z)),rad,h,0.,'Crown satellite '+str(i+1),True)
truss((-5.08,-.18,4.69),(-1.37,-.40,4.69),.49,iron,gold,9,True)
truss((-1.44,1.04,4.95),(.39,2.53,4.76),.32,iron,brass,6)
truss((-7.32,1.41,4.17),(-5.01,1.12,4.12),.36,iron,brass,6)
for i,(x,y,z,rad,h) in enumerate([(-7.37,1.31,4.56,.39,1.53),(-6.69,3.,5.61,.73,1.76),
        (-8.57,5.88,4.17,.29,.63),(.56,2.72,4.92,.33,1.36),(-6.37,2.,2.92,.48,1.09)]):
    lantern((x,y,z),rad,h,.085,'Near air dock '+str(i),True)
for i,(x,y,z,r,h) in enumerate([(3.34,13.7,4.22,.93,1.31),(2.42,13.45,3.89,.28,.57),
                               (4.31,13.46,3.78,.246,.66),(.88,12.,3.93,.39,.81)]):
    q=aim(x,y,z);k=1+y/D
    lantern(q,r*k,h*k,.36,'Distant ports',True)
for _ in range(23):
    x=u(-2.1,6.11);y=u(10.,26.);r=u(.042,.217)
    lantern(aim(x,y,u(3.24,4.31)),r*(1+y/28),r*u(1.63,3.1),u(.46,.78),'Horizon constellation')
group('Sky arches  |  pennant roofs','gold')
for i in range(6):
    p=V((-4.56+i*.49,.1,5.63+u(-.05,.13)))
    shell(p,[(-.067,.44),(.027,.39),(.091,.24),(.233,.134),(.53,.012)],tile,5,turn=.58,smooth=False)
    stroke([offset(p,-.4,-.16,0),offset(p,0,-.06,.52),offset(p,.4,-.16,0)],(.01,.026,.01),glint,6)

cloud(-7.34,-1.6,1.12,4.24,1.77,('30486b','bdd4eb'),26,.03,5)
cloud(-3.42,-1.5,1.65,2.11,.92,('46557b','f4f0dc'),18,-.3,4)
cloud(-5.82,-2.75,3.63,1.75,.87,('283956','78869c'),20,.23,4)
cloud(-5.41,-2.79,7.64,2.41,.78,('223557','8194ae'),18,.19,4)
cloud(-4.9,-3.23,8.47,1.94,.91,('304064','c7d2e8'),19,.13,4)

def glider(p,r,far=0.,rider=False):
    hull=tone(('0d102a','464d7b'),'62a5ce',far)
    back=tone(('161831','667495'),'62a5ce',far)
    def at(x,y,z):return offset(p,x*r,y*r,z*r)
    group('Rider  |  swept wings' if rider else 'Air shoal  |  rays','gouache')
    orb(p,(.56*r,.27*r,.145*r),hull,26 if rider else 10,16 if rider else 6,rough=.046)
    spine=[at(-.38,0,.06),at(.12,0,.057),at(.64,.15,-.085),at(1.29,.35,-.309),
           at(1.76,.53,-.329),at(2.16,.58,-.213)]
    stroke(spine,(.111*r,.149*r,.08*r,.045*r,.022*r,.0003),hull,11 if rider else 5,5 if rider else 2)
    for sign in (-1,1):
        def cross(s,t):
            reach=(1-s)**.8
            dx=(-.01-.94*s**.77 if sign<0 else .005+.97*s)
            fall=1.014*s**2.07 if sign<0 else .34*s**1.88
            return at(dx+(.92*t-.44)*reach,sign*(s*1.11+.05),.063+.089*sin(pi*t)-.456*t*reach-fall+.091*sin(pi*s))
        def ink(s,t,side):
            c=hull if sign<0 else back
            return tone(c,'b3d2ff',.16*max(0.,sin(t*22+3*s))**8+.01+.14*(1-s)**3)
        curved_sail(24 if rider else 7,14 if rider else 4,cross,hull,ink,r*.026)
        stroke([cross(i/20,.01) for i in range(21)],(r*.057,r*.028,.0002),back,8)
        stroke([at(-.32,sign*.08,.04),at(-.44,sign*.14,.106),at(-.52,sign*.21,.245)],
               (r*.039,r*.029,.0001),hull,7,3)
        if rider:
            for j in range(7):
                pts=[cross(s/18,.10+j*.078) for s in range(15)]
                stroke([offset(q,0,0,.024*r) for q in pts],(.006*r,.011*r,.0003),
                       tone(hull,'a1bce5',.21),5)
    if not rider:return
    group('Rider  |  ochre silk and streaming hair','gouache')
    yellow=('f6a414','ffec49');hair=('141934','494164');skin=('b4654e','ffdeb1')
    for sign in (-1,1):
        stroke([at(-.058,sign*.033,.156),at(-.156,sign*.227,.098),at(.012,sign*.324,-.058)],
               (.052*r,.046*r,.027*r),skin,9,3)
        stroke([at(-.24,sign*.079,.256),at(-.28,sign*.095,.186),at(-.355,sign*.152,.125)],
               (.026*r,.02*r,.015*r),skin,7,3)
    stroke([at(-.249,0,.263),at(-.146,0,.221),at(-.022,0,.134)],(.069*r,.079*r,.093*r),yellow,13,4)
    orb(at(-.28,0,.29),(.067*r,.061*r,.065*r),skin,16,10)
    orb(at(-.26,0,.315),(.081*r,.078*r,.062*r),hair,18,11)
    for k in range(7):
        q=u(-.052,.052)
        stroke([at(-.27,q,.32),at(-.124,q*1.6,.398+q*.46),
                at(.19,q*.4,.356+q),at(.46,q,.43+q),at(u(.58,.75),q,.55+q*.32)],
               (.014*r,.021*r,.011*r,.005*r,.0001),hair,7,4)
    stroke([at(-.2,-.05,.274),at(.022,-.01,.244),at(.26,.05,.27)],(.017*r,.025*r,.001),yellow,6,4)

glider(aim(6.31,-6.4,1.62),1.256,.0,True)
for x,z,d,s in [(5.33,9.6,7.45,.47),(-7.4,5.,3.56,.28),(-6.5,12,3.05,.32),
                 (4.41,13.5,4.99,.31),(6.45,19.4,3.76,.37),(1.24,3.,2.96,.26),
                 (3.28,9.8,3.15,.21),(-5.6,4.,.63,.21)]:
    glider(aim(x,z,d),s,.31)
group('Crown  |  sun motes','halo')
for i in range(135):
    x=u(-2.74,1.3);y=u(-1.2,.52);z=u(6.21,8.15)
    if x<-1.1 and z<7.8:continue
    orb((x,y,z),u(.004,.018),pick(('fff9ce','ffe3a5','e5ffff')),5,4)
sunbeam((.45,-.32,7.19),.12,.074,'fffee4')
# Offset the ring of dark galleries behind the gold leaf. These structural
# supports stay with the city even when the proposed front span is switched off.
group('Crown  |  breathing galleries','gouache')
for dz,r in [(-1.15,1.92),(-1.63,1.58),(-1.75,1.47)]:
    q=offset(center,z=dz)
    band(q,r,r*.72,.037,deep,start=-pi*.84,arc=pi*1.63,n=44)
    band(offset(q,z=.083),r,r*.72,.015,brass,start=-pi*.84,arc=pi*1.63,n=44)
    for k in range(11):
        a=-pi*.84+k*pi*.154
        v=offset(q,r*cos(a),r*.72*sin(a),.02)
        stroke([v,offset(v,-.12*cos(a),-.1*sin(a),.26),offset(v,-.37*cos(a),-.31*sin(a),.54)],
               (.042,.039,.019),iron,8,3)
        if k%3:
            stroke([offset(v,0,-.022,.058),offset(v,0,-.021,.149)],(.013,.006),glint,6)
for i,(x,y,z) in enumerate([(-5.05,-.16,5.54),(-1.34,-.35,5.21),(-3.52,1.69,4.58),
        (-5.24,1.82,4.47),(-.87,.25,5.82),(-2.37,.24,4.08),(-3.34,.88,4.26)]):
    q=V((x,y,z))
    top=V((x*.74-.7,y*.83+.21,6.41))
    for sign in (-1,1):
        start=offset(q,.16*sign,.053,.124)
        finish=offset(top,.34*sign,.109,.029)
        stroke([start,sideway(start,finish,.63)+V((.05*sign,.064,.15)),finish],
               (.011,.031,.015),iron,6,3)
    for k in range(5):
        f=.41+k*.07
        v=sideway(offset(q,0,.053,.124),offset(top,0,.109,.029),f)
        width=.214+.184*f
        stroke([offset(v,-width,0),offset(v,width,0)],.012,brass if k==2 else deep,6)
# Sunlit high haze at right; cool grey, deeply occluded roll at left.
cloud(-8.31,-2.89,9.44,3.12,1.38,('193353','567292'),23,.1,5)
cloud(-6.41,-2.66,6.06,1.76,.76,('2b3c5c','667da1'),19,.13,4)
cloud(-8.92,-1.42,2.04,2.39,1.23,('2a4664','849ab4'),19,.03,6)
cloud(-2.1,1.9,1.66,1.89,.47,('516990','d2e3ef'),12,.17,3)
cloud(1.71,12.27,3.79,1.37,.29,('81b0d3','c9e8ed'),10,.12,3)
group('Crown  |  shear-layer threads','vapour')
for x,y,z,w,step,cl in [(-4.76,-3.18,8.03,3.12,1.11,'cbddec'),
                         (-1.29,-3.26,6.67,3.53,.89,'b1dfec'),
                         (-5.77,-2.18,4.07,2.46,.27,'8499b5')]:
    for i in range(7):
        p=V((x+u(.14,.91),y+u(-.12,.13),z+u(-.14,.17)))
        m=u(.37,1.)
        stroke([p,offset(p,.36*w*m,.09,.44*step*m),offset(p,.71*w*m,.02,.71*step*m+u(-.052,.06)),
                offset(p,w*m,.017,step*m)],(.00001,u(.002,.009),.004,.0001),cl,5,4)

cloud(-3.76,3.04,-.49,5.23,1.11,('678fb3','c4dcee'),25,.13,5)
cloud(.24,6.8,-.48,3.32,.79,('7e9fc5','d2edff'),22,.15,4)
cloud(-1.95,5.26,.16,2.37,.62,('6f93b1','d9e4ef'),17,.32,4)
cloud(6.71,8.44,3.11,2.74,.52,('9abce2','f1fcf9'),19,.17,3)
cloud(-3.06,-2.14,8.36,.9,.36,('6a84aa','fff8ef'),12,.1,3)
# Short, tapering trails on the far rim, not straight lines across the city.
group('Crown  |  gold rim','halo')
for i in range(19):
    a=u(-.84,-.19)
    b=u(.023,.081)
    band(offset(center,0,0,.175),3.763,3.763,u(.005,.013),
         pick(('ffd8a1','fff7cc','f6c65a')),start=a,arc=b,n=8)

# A pierced bronze tie-ring gathers the ends of the main roof ribs. Its
# rhythm repeats on the gallery below, with a different gauge at each level.
group('Crown  |  under-rim and tie plates','gold')
for j in range(11):
    a=tau*j/11
    end=offset(center,2.2*cos(a),2.21*sin(a),-1.88)
    mid=offset(center,2.05*cos(a),1.98*sin(a),-1.52)
    stroke([end,offset(mid,.03*cos(a),.044*sin(a),-.12),
            offset(center,1.701*cos(a),1.59*sin(a),-1.35)],(.076,.055,.019),iron,7,3)
    orb(end,(.099,.089,.078),brass,10,6)
    band(offset(end,z=.06),.095,.098,.019,brass,n=12)
    stroke([offset(end,z=.021),offset(end,z=-.106),offset(end,z=-.157)],(.051,.023,.003),brass,7)
for rad,z,w,c in [(2.19,-1.883,.039,iron),(2.206,-1.924,.016,brass),
                  (1.901,-1.165,.023,brass),(1.12,-1.18,.056,iron)]:
    band(offset(center,z=z),rad,rad,w,c,n=96)
for j in range(29):
    a=tau*j/29
    x=cos(a);y=sin(a)
    leg=offset(center,1.994*x,1.994*y,-1.87)
    tip=offset(center,1.82*x,1.82*y,-1.45)
    stroke([leg,offset(leg,.16*x,.16*y,.033),offset(tip,.08*x,.08*y,-.057),tip],
           (.011,.026,.019,.017),iron,7,3)
    if j%3:
        light=offset(leg,.141*x,.141*y,.08)
        stroke([light,offset(light,.095*x,.095*y,-.085)],(.016,.007),glint,5)
# A small glass revetment joins the detached roof faces. The gaps above
# and below remain open; the front suspension bridge toggles independently.
group('Crown  |  crown gallery','gouache')
for i in range(6):
    q=(-4.57+i*.49,.17,5.51)
    prism(q,(.47,.54,.38),iron,rz=.018)
    for j in (-1,0,1):
        p=offset(q,x=j*.12,y=-.27,z=-.02)
        prism(p,(.07,.049,.17),light_cyan if (i+j)%4==1 else deep)
        prism(offset(p,z=-.092),(.095,.069,.026),brass)
    prism(offset(q,y=-.274,z=.136),(.48,.08,.056),brass)
# Boot straps, a bent ankle, a windward sleeve, and a gold sash give
# contact points to the small rider on the near ray.
group('Rider  |  embroidered sash and leather','gouache')
p=aim(6.31,-6.4,1.62)
def rider(x,y,z):return offset(p,x*1.256,y*1.256,z*1.256)
for sign in (-1,1):
    q=rider(.012,sign*.324,-.058)
    ankle=offset(q,.022,.011*sign,-.023)
    toe=offset(ankle,-.044,.021*sign,-.027)
    stroke([rider(-.052,sign*.302,-.011),q,ankle,toe],(.039,.035,.034,.019),('291d2d','805243'),8,4)
    stroke([rider(-.052,sign*.307,-.014),rider(-.024,sign*.321,-.038)],
           (.043,.042),('7f4837','cb8b4f'),8)
    wrist=rider(-.355,sign*.152,.125)
    orb(wrist,(.026,.027,.021),('91604c','e9b688'),10,7)
    stroke([rider(-.253,sign*.083,.256),rider(-.279,sign*.094,.211)],
           (.046,.043),('d47b12','ffea4a'),9)
stroke([rider(-.24,-.062,.29),rider(-.115,-.072,.211),rider(-.027,-.081,.196),
        rider(.09,-.045,.164)],(.002,.009,.008,.001),('9f523b','fff590'),6,3)
# A few asymmetric locks and a fine line of reflected light on each wing.
for j in range(6):
    b=.012*j
    stroke([rider(-.32,-b,.337),rider(-.155,-b,.416+b*.3),rider(.12+b,-b,.36+b),
            rider(.44,-b,.458-b*.82),rider(.49+.026*j,-b,.48+b)],
           (.007,.008,.006,.004,.001),('11152d','786f87'),6,4)

render(__file__,'Open ribs beneath a gold station, receding cloud sea and curved tail beyond the original right edge.',
       'An open span suspended beneath the left canopy',(1600,900),
       ((6.37,-16.,4.3),(-2.31,.63,5.31),10.81),
       ((1.72,-25.9,4.87),(.02,0.,4.93),20.6),
       'A07-feature. Only the new arcade, its suspension lines and hanging lights toggle; all original volumes remain fixed.')
