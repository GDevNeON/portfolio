"""A09 | Gardens above the weather. Fluted ashlar, cropped ruins and loose stone."""
import sys
from pathlib import Path

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'A06'))
from pigment import *

init('A09  |  Gardens above the weather',(-.96,.185,.71),90731)
sky([(-10,'faefdb'),(1.69,'eef8ff'),(3.38,'c5e8fc'),(6.17,'68bfe9'),(8.7,'429ed6'),
     (13.4,'318dcd')],(-5.3,8.28,2.88),'fff8e1',.42)
cloud(-9.31,26.,7.56,3.54,1.47,('9fcbed','fffdf1'),20,.15,5)
cloud(3.31,35.,9.62,4.65,.87,('cbe1ee','fffdfa'),21,.25,5)
cloud(-.28,31.,5.47,2.49,.32,('cdeaf8','ffffff'),16,.23,3)
cloud(7.38,27.,6.87,4.44,.96,('c4dff3','fffef8'),21,.23,4)
streaks(36,27.,4.86,8.72,-9.4,10.48,('c5e3f6','b9def7','edf7fc'),.08)
for x,d,z,w,r in [(-7.39,16.,2.22,4.73,1.03),(.01,24.,1.36,7.05,1.19),(7.4,18.,1.79,5.8,1.37),
                  (-1.1,12.,.63,6.4,.97),(3.53,8.,.66,4.61,.68)]:
    cloud(x,d,z,w,r,('98c6e4','fffdf1'),24,.09,3)
limestone=('32679f','fff4d8')
marble=('4074a3','fffcef')
chalk=('4d7caa','fcead4')
dark=('143056','5480a2')
glaze=('1c5886','59c6df')
mount=('1f4771','7fbad0')
lichen=('143c53','76bd87')
bay=('112f4f','409e8c')
canopy=('0a1532','206254')
crack=('153353','3c7281')
gap=('0c203d','395788')
wood=('221e33','896653')
grain=('413344','cca573')

def fissure(p,size,col,sign=1):
    w=size
    stroke([p,offset(p,.06*w*sign,-.008,-.26*w),offset(p,-.127*w*sign,0,-.68*w),
            offset(p,-.082*w*sign,0,-.81*w),offset(p,-.29*w*sign,0,-1.0*w)],
           (.001,w*.015,w*.007,.0001),col,5)
    stroke([offset(p,-.127*w*sign,0,-.68*w),offset(p,-.22*w*sign,-.005,-.72*w),
            offset(p,-.31*w*sign,0,-.73*w)],(.006*w,.008*w,.0001),col,5)

def ivy(p,h,col,density=18):
    path=[]
    for i in range(density+1):
        t=i/density
        v=offset(p,cos(9*t)*h*.046,-.057*sin(t*4),-t*h)
        path.append(v)
        if i==0:continue
        side=1 if i%2 else -1
        sz=(1.-t*.64)*u(.036,.107)*h
        tip=offset(v,side*sz,-.48*sz,-.78*sz)
        stroke([v,offset(v,.73*sz*side,-sz*.56,-.04*sz),tip],(.002,sz*.43,.001),
               tone(col,'c5ec91',u(.0,.22)),5,2,squash=.59)
    stroke(path,(h*.012,h*.006,.0002),col,6)

def arcade(center,rx,rz,post,width,depth,col,trim,angle=0.,inset=True):
    """Extruded lintel and front return, with an inset throat and recessed reveals."""
    center=V(center)
    def local(x,y,z):return offset(center,x*cos(angle)-y*sin(angle),x*sin(angle)+y*cos(angle),z)
    steps=31
    route=[local(-rx,0.,-post)]
    route.extend(local(rx*cos(i*pi/steps),0.,rz*sin(i*pi/steps)) for i in range(steps,-1,-1))
    route+=[local(rx,0.,-post)]
    stroke(route,width,col,9,squash=depth/width,axis=(1.,0.,0.))
    if inset:
        throat=[(-rx,-post)]+[(rx*cos(i*pi/steps),rz*sin(i*pi/steps)) for i in range(steps,-1,-1)]+[(rx,-post)]
        verts=[local(x,y,z) for y in (-.012*rx,.28*rx) for x,z in throat]
        n=len(throat)
        faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
        faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
        mesh(verts,faces,gap,False)
    stroke([local((rx+width)*cos(a),-.71*depth,(rz+width)*sin(a)) for a in [j*pi/steps for j in range(steps+1)]],
           width*.23,trim,6)
    for sign in (-1,1):
        p=local(rx*sign,0,-.07*post)
        prism(p,(width*2.78,depth*2.44,width*.88),trim,rz=angle)
        prism(local(rx*sign,0,-post),(width*2.5,depth*2.4,width*1.74),col,rz=angle)
        stroke([local(sign*(rx+width),-depth,-post),local(sign*(rx+width),-depth,0)],width*.17,trim,5)

# Independent, stepped mullions break each crown at different heights. Never smear the silhouette.
def tower(name,p,r,h,haze=.0,detail=True,broken=True):
    x,y,z=p
    def c(base):return tone(base,'b9e3fb',haze)
    def radial(a,k,v):return offset(p,k*r*cos(a),k*r*sin(a),v*h)
    n=12 if detail else 8
    group(name+'  |  coursed ivory limestone','stone')
    shell(p,[(0.,1.16*r),(.148*h,1.01*r),(.193*h,.98*r),(.211*h,.89*r),(.77*h,.89*r),
             (.78*h,.91*r),(.792*h,.83*r),(.91*h,.82*r)],c(limestone),n,turn=pi/n,smooth=False,
          paints=[c(d) for d in (mount,limestone,marble,limestone,marble,chalk,marble,limestone)])
    for i in range(n):
        a=i*tau/n
        tip=u(.865,1.047) if broken else .985
        if broken and i%5==0:tip-=.081
        r0=.817 if detail else .79
        lower=radial(a,r0,.17)
        upper=radial(a,.78,tip)
        body_h=upper.z-lower.z
        prism(sideway(lower,upper,.5),(.135*r,.394*r,body_h),c(limestone),0,a,.077)
        if not detail:continue
        t=radial(a,.963,.188);s=radial(a,.905,tip)
        drift=u(-.015,.024)
        stroke([t,radial(a,.98,.215),radial(a,.952,.234),radial(a,.877,.74),
                radial(a,.898,.751),radial(a,.866,tip+drift)],(.117*r,.106*r,.064*r,.052*r,.073*r,.045*r),
               c(marble),8,smooth=False)
        if broken:
            q=radial(a,.825,tip)
            prism(q,(.26*r,.25*r,u(.08,.42)*r),c(chalk),u(-.27,.27),a+u(-.09,.09))
        if i%2==0:
            stroke([radial(a,.974,.226),radial(a,.903,.69)],r*.012,c(glaze),6)
        for k in (.248,.743):
            core=radial(a,.922,k)
            prism(core,(.14*r,.19*r,.09*r),c(chalk),rz=a)
        if sin(a)<.3:
            angle=a+pi/2
            opening=radial(a+pi/n,1.109,.166)
            arcade(opening,.154*r,.211*r,h*.094,.065*r,.108*r,c(limestone),c(marble),angle+pi/n)
            alcove=radial(a+pi/n,.909,.697)
            arcade(alcove,.113*r,.179*r,h*.213,.018*r,.041*r,c(chalk),c(marble),angle+pi/n,False)
            for j in range(4):
                slit=radial(a+.16+j*.064,.898,.34+.018*j)
                stroke([slit,offset(slit,z=.091*r)],.015*r,c(dark),5)
    for height,k,w in [(.177,1.01,.048),(.186,1.02,.026),(.202,.943,.019),(.217,.928,.035),(.768,.91,.022),(.779,.916,.019)]:
        band(offset(p,z=h*height),r*k,r*k,r*w,c(chalk),n=n*2)
    if not detail:return
    for j in range(33):
        a=u(-pi,0.)
        q=radial(a,.906,u(.252,.734))
        prism(q,(.018*r,.084*r,u(.102,.56)*r),c(tone(limestone,pick(('936b62','a7c8ca')),u(.08,.27))),rz=a)
    for j in range(11):
        p2=radial(u(-2.34,-1.2),.962,u(.24,.89))
        fissure(p2,u(.22,.96)*r,c(crack),pick((-1,1)))
    group(name+'  |  hanging moss','grass')
    for j in range(11):
        a=u(-pi,.21);q=radial(a,.97,pick((.179,.194,.767,.803)))
        ivy(q,u(.26,1.5)*r,c(bay),14)
    for j in range(5):
        a=u(-pi,0.)
        q=radial(a,1.03,pick((.215,.19,.78)))
        leaves(q,u(.14,.38)*r,.23*r,c(pick((bay,lichen))),9)

def shard(p,r,h,haze=0.,feature=False,plants=True):
    def c(base):return tone(base,'bbdef1',haze)
    group('Proposed  |  mossy fragment' if feature else 'Airborne  |  weathered islands','stone',feature)
    x,y,z=p
    shell(p,[(-h*.76,.035*r,.056*r,-.088*r,.087*r),
             (-h*.62,r*.36,r*.31,-.16*r,.102*r),
             (-h*.33,.73*r,.67*r,-.23*r,.073*r),
             (-.13*h,.9*r,.835*r,-.08*r,.068*r),(.093*h,r,.84*r,.06*r,.06*r),
             (.21*h,.81*r,.66*r,.051*r,.04*r),(.234*h,.62*r,.58*r,.04*r,.03*r)],
          c(mount),15,rough=.22,smooth=False,paints=[c(v) for v in (mount,dark,mount,mount,limestone,limestone,lichen)])
    for j in range(6):
        a=u(-pi,pi)
        q=offset(p,r*.71*cos(a),r*.67*sin(a),-.36*h)
        crag(q,u(.15,.36)*r,u(.24,.59)*h,c(mount),u(-.22,.17)*r,.27,7,False,2)
    if not plants:return
    group('Proposed  |  roots and crown' if feature else 'Airborne  |  pale crowns','grass',feature)
    for _ in range(6):
        a=u(-pi,pi)
        q=offset(p,r*.51*cos(a),r*.48*sin(a),h*.219)
        leaves(q,.54*r,.19*r,c(pick((lichen,bay))),8)
        ivy(q,h*u(.21,.6),c(bay),11)
    if feature:
        q=offset(p,.07*r,-.03*r,.205*h)
        tree(q,1.17*r,c(lichen),c(dark),-.25,.282,3)

for i in range(18):
    x=u(-3.12,9.7);d=u(20.,32.)
    q=aim(x,d,u(1.47,2.15))
    crag_width=u(.32,1.08)
    group('Beyond  |  horizon','stone')
    crag(q,crag_width,u(1.62,4.38),tone(mount,'d6eef8',u(.52,.85)),u(-.53,.44),.19,9,True,1)
    if i%4==0:
        tower('Beyond',offset(q,z=1.),crag_width*.44,u(2.1,4.35),.79,False)
for x,d,h,r in [(8.75,16.45,2.43,1.12),(7.2,23.,1.71,.74),(5.67,19.,1.03,.42),
                 (6.01,17.,.87,.46),(3.09,23.,2.55,1.34),(-1.76,17.,1.46,.56)]:
    shard(aim(x,d,u(3.83,6.39)),r,h,.67,False,False)
# Sky gap at centre is intentional. Right silhouette stays separate from the mossy proposal.
shard(aim(2.19,12.41,6.27),.91,3.48,.37)
shard(aim(2.56,14.8,4.07),.214,1.12,.48,False,False)
shard(aim(8.33,2.4,4.26),.74,2.53,.091)
shard(aim(-8.76,6.54,9.45),.81,2.32,.19)
group('Long ridge  |  hips of the citadel','stone')
for j,(x,y,r,h,lean) in enumerate([(-9.04,4.93,2.41,8.2,.72),(-7.42,6.3,2.72,13.7,.17),(-5.98,4.41,1.85,9.17,-.58),
          (-4.82,3.73,1.75,6.6,.06),(-3.74,3.27,2.38,5.82,.67),(-2.64,1.98,1.29,3.44,-.21),
          (-1.88,2.45,1.06,3.11,-.12),(.45,10.42,1.45,3.84,-.24),(4.6,8.11,1.64,4.06,-.62),
          (3.88,9.16,1.56,5.17,.02),(4.74,11.3,1.44,4.9,-.55)]):
    q=aim(x,y,.55)
    group('Long ridge  |  hips of the citadel','stone')
    cliff=tone(pick((mount,('244f83','90c5da'),('294d75','a3cadd'))),'88cdf0',.09 if x<0 else .37)
    crag(q,r,h,cliff,lean,.27,17,j in (1,2,7),10)
    for k in range(3):
        p=offset(q,u(-.7,.7)*r,-.55*r,u(.14,.68)*h)
        crag(p,r*.51,h*u(.18,.41),cliff,lean*.34,.21,12,True,4)
    group('Long ridge  |  vines and flowering shelves','grass')
    for k in range(5):
        frac=u(.21,.74)
        p=offset(q,lean*frac+u(-.76,.71)*r,-r*.87,h*frac)
        leaves(p,u(.24,.56)*r,.36,pick((bay,lichen,('274563','aae8aa'))),12)
        if k%2:
            ivy(p,u(.39,.79),bay,12)
            for i in range(10):
                orb(offset(p,u(-.23,.22),-.43,u(-.21,.21)),u(.012,.044),pick(('d180b7','eb9dc3','9088c6')),6,4)
tower('Western nave',aim(-2.68,1.3,3.84),1.055,7.54,.015)
tower('Slender choir',aim(-4.81,3.14,3.72),.43,4.28,.18)
tower('Far valley',aim(.36,8.78,1.81),.61,3.73,.33)
tower('Eastern needle',aim(4.51,4.88,2.48),.348,8.99,.105)
shard(aim(3.37,2.1,5.68),.367,1.23,.046,True)
group('Western nave  |  foothill recesses','stone')
for i in range(6):
    q=(-5.72+.62*i,.39,4.05+i*.189)
    arcade(q,.269,.385,.737,.082,.147,limestone,chalk,.12)
    prism(offset(q,0,.17,-.045),(.67,.341,1.28),limestone,0,.12)
group('High trail  |  white birds','silk')
bank_of_birds(9,(-5.21,.32,8.17),(2.37,.21,-.61),.142,['fcfbef','edf7ff','fffef8'])
bank_of_birds(14,(-1.8,3.73,5.32),(1.73,.17,-1.24),.081,['fffae8','ffffff'])
cloud(-5.53,.12,2.12,3.75,.59,('74b1db','d2edf9'),19,-.14,4)
cloud(1.63,2.33,1.92,4.56,.26,('b3d7e9','fffcea'),16,.04,3)

# Foreground hamlet. The roof follows a barrel vault; turf rides its outer curve.
def house(p,r,turn):
    group('Hamlet  |  warm cottage vaults','stone')
    def q(x,y,z):return offset(p,r*(x*cos(turn)-y*sin(turn)),r*(x*sin(turn)+y*cos(turn)),z*r)
    prism(q(0,.41,.262),(1.62*r,.94*r,.64*r),('2c3449','ac9e8d'),rz=turn)
    orb(q(0,.37,.496),(.887*r,.684*r,.601*r),('2d354a','baa480'),30,18,rot=Matrix.Rotation(turn,3,'Z'))
    arcade(q(0,-.256,.44),.33*r,.194*r,.42*r,.052*r,.106*r,wood,grain,turn)
    for i in range(-4,5):
        prism(q(.063*i,-.3,.235),(.059*r,.068*r,(.44+.141*(1-abs(i)/4))*r),wood,rz=turn)
    band(q(0,-.31,.864),.139*r,.139*r,.026*r,grain,n=31,tilt=pi/2)
    orb(q(0,-.274,.862),(.129*r,.055*r,.126*r),glaze,20,12)
    for a in (-1,1):
        prism(q(.603*a,-.061,.39),(.12*r,.09*r,.79*r),wood,rz=turn)
    group('Hamlet  |  turf roofs','grass')
    for i in range(13):
        depth=-.25+i*.083
        curve_pts=[q(cos(j*pi/26)*.962,depth,.474+.677*sin(j*pi/26)) for j in range(27)]
        paint=('102444','72a86b') if i>1 else ('252c49','a6a269')
        stroke(curve_pts,.081*r,paint,7)
        if i%2:
            leaves(pick(curve_pts[2:24]),.13*r,.068*r,lichen,6)
    prism(q(.49,.38,1.046),(.17*r,.171*r,.55*r),('162038','a28978'),rz=turn)

# A shadowed triangular gate, a turf tunnel and a loft are offset along
# one winding path. Their different heights reveal the hillside behind.
def green(x,y):
    shelf=.64*exp(-((x-6.52)/1.96)**2-((y+3.1)/1.49)**2)
    return (.82+.067*sin(x*1.02+y*1.35)+.041*cos(x*1.74-.6*y)
            +.078*max(0,x)+.073*(y+7)+shelf+.18*exp(-((x+6.62)/2.87)**2))
def street(y):
    return 4.91+.64*sin(y*1.31)+.22*(y+5.65)
def ground(x,y,z):
    p=sat(.51+.28*sin(x*.8+y*.7)+.21*cos(y*.81))
    rear=sat(.5+.35*(y+5.57))
    c=(tint('0d1729','274457',p),tint('19304d','508166',p))
    c=tone(c,'90c386',rear*.53*sat((x-2.)/4.))
    edge=sat(1-abs(x-street(y))/(.29+.08*abs(y+4.9)))**.47
    return tone(c,'ddcf99',.69*edge*sat(.82+.19*(y+6.5)))
group('Shelter  |  near groundcover','grass')
patch((-11,11),(-10.,-2.3),194,78,green,ground)
house((5.83,-3.47,green(5.83,-3.47)-.08),1.16,.14)
# An overgrown mill behind the vaulted roof; offset cluster of chutes
# makes a break in the shadow without repeating the same doorway.
group('Hamlet  |  stone mill and weather vane','stone')
trunk=V((7.93,-4.61,green(7.93,-4.61)-.29))
shell(trunk,[(0.,1.22),(.21,1.09),(.96,.96),(1.18,.87),(1.37,.74)],
      ('18243b','7c7680'),14,turn=.39,rough=.12,smooth=False)
shell(trunk,[(1.31,.92),(1.38,1.01),(1.54,.84),(1.81,.24),(1.98,.08)],
      ('162a44','546578'),14,turn=.32,rough=.06,smooth=False)
for a in (-2.73,-2.18,-1.66):
    p=offset(trunk,.973*cos(a),.973*sin(a),.92)
    prism(p,(.062,.139,.278),('0c1831','344760'),rz=a)
    prism(offset(p,z=-.163),(.092,.216,.053),wood,rz=a)
for j in range(5):
    pos=offset(trunk,u(-.86,-.32),u(-.8,-.35),u(1.1,1.56))
    leaves(pos,.31,.24,canopy,11)
    ivy(pos,.61,bay,13)

def gate(p,r,turn):
    def q(x,y,z):return offset(p,r*(x*cos(turn)-y*sin(turn)),r*(x*sin(turn)+y*cos(turn)),z*r)
    group('Hamlet  |  gable wall and shutter','stone')
    end=[(-.77,0.),(.77,0.),(.77,.56),(-.12,1.25),(-.77,.52)]
    pts=[q(x,y,z) for y in (-.22,.83) for x,z in end]
    faces=[(0,1,2,3,4),(9,8,7,6,5)]
    faces.extend((i,(i+1)%5,(i+1)%5+5,i+5) for i in range(5))
    mesh(pts,faces,('243049','bf9473'),False)
    for i in range(-5,6):
        ht=(1.17-.76*abs(i*.13+.07))
        prism(q(i*.13,-.229,ht*.48),(.112*r,.047*r,.97*ht*r),
              pick((('392f40','a27b63'),('2a2b39','ba906c'))),rz=turn)
    arcade(q(.01,-.265,.421),.263*r,.287*r,.44*r,.043*r,.086*r,wood,grain,turn)
    for i in range(5):
        prism(q(-.179+i*.089,-.31,.29),(.081*r,.049*r,(.55+.09*(2-abs(i-2)))*r),grain,rz=turn)
    stroke([q(-.235,-.37,.174),q(.23,-.37,.17)],.021*r,wood,5)
    for a in (-1,1):
        for j in range(14):
            y=-.51+.113*j
            pts=[q(-.097,y,1.33),q(a*.41-.09,y,1.014),q(a*.72,y,.634),q(a*.914,y,.476)]
            stroke(pts,(.072*r,.092*r,.083*r,.063*r),
                   pick((('0a1831','485158'),('172443','606777'),('122137','485975'))),7,3)
        stroke([q(-.12,-.554,1.39),q(a*.42-.073,-.558,1.056),q(a*.926,-.56,.493)],
               (.044*r,.046*r,.061*r),wood,7,4)
        prism(q(a*.677,-.326,.286),(.062*r,.076*r,.68*r),wood,rz=turn)
    prism(q(-.119,.221,1.329),(.082*r,1.73*r,.081*r),wood,rz=turn)
    group('Hamlet  |  moss on the ridge','grass')
    for i in range(15):
        a=u(-.54,.67)
        leaves(q(a,.77,1.33-abs(a)*.93),r*u(.12,.23),.11*r,pick((bay,canopy,lichen)),6)
gate((6.22,-5.79,green(6.22,-5.79)-.04),1.031,-.21)
group('Hamlet  |  path, banks and garden walls','stone')
for j in range(11):
    y=-5.12+.21*j
    x=street(y)-.48
    p=V((x,y,green(x,y)))
    prism(p,(.24,.348,.18+.021*j),('213350','839ab0'),rz=.12)
    leaves(offset(p,z=.16),u(.16,.31),.12,pick((bay,lichen,canopy)),7)
for j in range(18):
    y=u(-5.67,-2.57);x=u(3.49,7.62)
    if abs(x-street(y))<.46 or (5.43<x<6.63 and -5.58<y<-3.4):continue
    z=green(x,y)
    if j%4==0:crag((x,y,z-.11),u(.2,.48),u(.22,.51),dark,.22,.16,9,False,3)
    leaves((x,y,z+.11),u(.17,.52),.29,pick((canopy,lichen,bay)),12)
group('Hamlet  |  sheltering bough','grass')
tree((7.32,-5.58,green(7.32,-5.58)),1.96,canopy,('090e25','222941'),-.19,.26,5)
tree((4.91,-3.43,green(4.91,-3.43)),.97,lichen,dark,-.47,.29,5)
for j in range(47):
    x=u(-8.51,7.8);y=u(-8.72,-2.48)
    if -2.5<x<4.2 or (x>4.2 and y<-4.75):continue
    h=green(x,y)
    leaves((x,y,h),u(.18,.61),.19,pick((lichen,canopy,bay)),8)
for x,y,r,h,lean in [(-6.32,-4.7,1.7,3.32,.17),(-7.22,-3.31,1.31,3.62,.04),(4.19,-3.03,1.06,1.34,-.09)]:
    tree((x,y,green(x,y)),h,canopy,('071023','243844'),lean,.28,6)
group('Shelter  |  overhead boughs','grass')
stroke([(9.96,-7.21,3.94),(7.88,-6.16,7.31),(6.31,-6.7,8.7),(3.2,-6.11,9.43)],
       (1.4,.63,.37,.034),('080f1b','28333b'),14,6)
for j in range(24):
    t=u(.01,1.)
    leaves((7.96-4.4*t,-6.55,8.01+1.35*t+u(-.53,.41)),u(.43,1.23),.72,('051024','143242'),11)
# The three ceramic water jars in the source mark the path, not chess
# pawns: projecting lips, paired handles and individual oxide glazes.
group('Shelter  |  water jars and waystones','gouache')
for x,y,size,enamel in [(-2.61,-6.27,.91,('172141','766271')),
                         (2.31,-4.76,1.04,('1d2b47','418eab')),
                         (3.61,-4.91,.89,('243552','89776c'))]:
    q=V((x,y,green(x,y)))
    r=size
    prism(offset(q,z=.191*r),(.334*r,.36*r,.389*r),('142744','6f87a1'),rz=.045)
    prism(offset(q,z=.396*r),(.427*r,.402*r,.058*r),('192f4f','82a9b4'),rz=.041)
    prism(offset(q,z=.317*r),(.373*r,.37*r,.036*r),('132344','60889b'),rz=.048)
    seat=offset(q,z=.421*r)
    shell(seat,[(0.,.098*r),(.029*r,.118*r),(.093*r,.142*r),(.184*r,.131*r),
                (.247*r,.101*r),(.297*r,.076*r),(.334*r,.078*r),(.343*r,.105*r),
                (.361*r,.102*r),(.369*r,.074*r),(.34*r,.064*r)],
          enamel,24,paints=[dark,dark,enamel,enamel,enamel,enamel,grain,grain,grain,grain,('102441','203452')])
    band(offset(seat,z=.069*r),.137*r,.137*r,.008*r,grain,n=22)
    band(offset(seat,z=.197*r),.131*r,.131*r,.008*r,glaze,n=22)
    for side in (-1,1):
        stroke([offset(seat,side*.074*r,0,.319*r),offset(seat,side*.168*r,.007,.308*r),
                offset(seat,side*.178*r,.006,.218*r),offset(seat,side*.125*r,0,.163*r)],.018*r,enamel,7,4)
    leaves(offset(q,x=-.173*r,y=-.06,z=.071),.195*r,.17*r,bay,8)
    ivy(offset(q,x=-.124*r,y=-.21*r,z=.403*r),.231*r,lichen,12)
group('Shelter  |  stone walk','stone')
for i in range(19):
    y=-7.041+i*.224
    x=street(y)+u(-.052,.049)
    span=u(.24,.48)
    p=(x,y,green(x,y)+.023)
    prism(p,(span,.187,.040),pick((('304257','aab0a3'),('252f42','af9b76'))),.066,u(-.29,.29))
    if i%2:
        q=offset(p,-span*.68,.01,.018)
        tussock(q,.29,[bay,lichen],9,.14)
        wildflowers(q,.26,['aacb61','ffefbd','ff8c96'],'526545',.17)
for j in range(6):
    x=2.46+j*.19;y=-4.82
    prism((x,y,green(x,y)+.081),(.199,.237,.179),('1a3451','748c98'))
for i in range(420):
    x=u(-8.18,8.19);y=u(-9.16,-4.7)
    q=(x,y,green(x,y))
    tussock(q,u(.056,.19),[('102035','537557'),('142441','758858')],5)
    if i%6==0:wildflowers(q,u(.091,.23),['c473aa','ffdae0','8688ee'],'546944',.16)
for x,y,d in [(3.68,-4.39,.47),(1.94,-4.93,.26)]:
    p=(x,y,green(x,y))
    shell(p,[(0,.12*d),(.36*d,.14*d),(.74*d,.083*d)],('172744','7489af'),12)
    orb(offset(p,z=.829*d),.101*d,('473951','e1c07e'),12,7)
# Stagger masonry at the tower bases. Ivy hangs in the occluded reveals.
group('Western nave  |  ivy steps and fluted returns','stone')
for i in range(7):
    p=(-4.94+.38*i,.068,3.02+.16*i)
    crag(p,.57,.81,('24496b','91bac8'),-.12,.21,9,False,2)
    if i%2:
        q=offset(p,0,-.27,.83)
        leaves(q,.49,.38,bay,17);ivy(q,.71,bay,17)
        for j in range(18):
            orb(offset(q,u(-.33,.27),-.32,u(-.16,.14)),u(.012,.042),
                pick(('df7eb2','efcee1','845cad')),5,4)
for i in range(21):
    p=(-4.15+.083*i,.649,2.34+.079*i)
    prism(p,(1.016,.23,.142),('2c4a76','bad5de'),rz=.19)
group('Eastern needle  |  cleft gardens','grass')
for j in range(4):
    p=aim(4.51,4.88,2.48)
    q=offset(p,(-.246 if j%2 else .226),-.21,[1.49,4.47,5.45,6.76][j])
    leaves(q,[.38,.49,.31,.37][j],.3,[bay,canopy,lichen,bay][j],14)
    ivy(q,.67,bay,13)
group('Shelter  |  low shade','grass')
for j in range(59):
    x=u(-7.86,8.61); y=u(-8.71,-6.38)
    if 3.57<x<6.68:continue
    p=(x,y,green(x,y))
    if j%7==0:crag(offset(p,z=-.08),u(.24,.58),u(.18,.41),dark,.04,.31,7,False,2)
    leaves(p,u(.17,.42),.14,pick((('08132a','28425b'),('0b1729','193837'))),7)
for j in range(5):
    p=(u(7.4,8.77),u(-6.94,-5.86),u(6.28,8.2))
    leaves(p,u(.73,1.56),.83,('071128','123445'),16)
group('Shelter  |  floating leaves','grass')
for j in range(34):
    p=(u(3.41,6.74),u(-5.73,-3.8),u(6.92,8.86))
    stroke([p,offset(p,-.071,.06,-.038),offset(p,-.15,.081,-.066)],
           (.001,u(.012,.034),.0001),('0a172a','28514a'),6,3,squash=.39)
cloud(-1.56,12.72,8.96,2.05,.48,('9bc8df','f9fff9'),14,.16,4)
cloud(1.18,12.95,9.3,3.77,.86,('9fc8e2','fffccd'),17,.12,4)
cloud(6.46,14.21,3.14,2.83,.45,('93c6eb','e8fcff'),15,.53,4)
cloud(-3.5,-.27,1.59,3.45,.41,('70accc','cbe8f8'),18,.22,4)
# A sheared ruin and a counterleaning needle, never a second copy of the
# front silhouette. Apply the same tilt to window returns and attached ivy.
for (name,kind,extra),data in PAINT.items():
    if extra:continue
    if name.startswith('Western nave  |'): base,tilt=3.72,.047
    elif name.startswith('Eastern needle  |'):base,tilt=2.41,-.057
    else:continue
    for i,v in enumerate(data[0]):
        data[0][i]=offset(v,x=tilt*max(0.,v[2]-base))

render(__file__,'Broken ashlar returns and ivy under west arches; receding sunlit islands beyond the eastern tree.',
       'A detached moss-bearing fragment west of the right needle',(1920,944),
       ((6.76,-21.18,6.31),(-2.49,1.03,6.08),10.88),
       ((.91,-24.35,5.61),(.91,1.21,5.25),16.75),
       'A09-feature. Toggle only the near small hanging shard, rootlets and tree. Leave air on both sides, retain the original tower lines.')
