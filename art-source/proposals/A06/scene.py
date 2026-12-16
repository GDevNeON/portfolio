"""A06 | In the wind shadow. A bowed guardian, not an attack pose."""
import sys
from pathlib import Path

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'A06'))
from pigment import *

init('A06  |  Wind shadow',(.82,.39,.7),60713)
sky([(-12,'d4d6e0'),(1,'d5d9da'),(4.4,'b7c9df'),(7.5,'6083ae'),(11,'36557e'),(16,'273255')],
    (3,6.4,5.5),'fffef6',.42)
for x,d,z,w,h,c in [
        (-8,33,1.9,5.,1.6,('9da8bf','f4ecdf')),
        (6,34,3.5,7.4,1.5,('96abc8','fffced')),
        (-3,24,2.3,5.,.86,('b0bacb','fff8e7')),
        (8.,16.,5.3,3.8,1.18,('b3c3d6','fffdf1')),
        (2.,23.,4.2,1.9,.66,('b2c6df','fcfcfa')),
        (-8.2,25.,6.4,3.,.52,('92aed0','e4e9f5'))]:
    cloud(x,d,z,w,h,c,21,.17,4)
streaks(42,20,2.8,8.,-13,8,('c0d3e9','e1eaf7','aabedb'),.13)
group('Fallen pillars  |  far ridge','stone')
for x,y,h,r in [(-10,9.,7.4,1.45),(-8.5,15,5.2,1.3),(9.23,13.,8.2,1.31),(10.61,15.,10.4,1.39),(9.38,21.,6.4,1.21)]:
    pos=aim(x,y,-.5)
    crag(pos,r,h,('70829a','c3cad8'),-2.7 if x>0 else 1.1,.13,12,True)
    prism(offset(pos,-1 if x>0 else .5,0,h*.39),(r*.7,r*.63,h*.96),('65728b','cacfd6'),-.25 if x>0 else .16,.33)
for i in range(23):
    x=u(-11.,11.);y=u(8.,14.);z=u(-.5,.63)
    orb(aim(x,y,z),(u(2.,4.5),2.1,u(.58,1.25)),('414f53','8d9563'),15,10,.2)

# The tail's receding S-curve stays clear of the hair even from a low three-quarter view.
bone=('334769','eee4d3')
pearl=('466085','fcf9f1')
shade=('233552','90a3bf')
navy=('222e47','6c809d')
edge=('788ca7','fff8d9')
group('Guardian  |  recurved tail and tail vanes','gouache')
tail=[aim(x,y,z) for x,y,z in [(-.1,1.3,8.1),(-1.,2.35,7.1),(-1.4,3.2,5.67),
        (-1.12,4.25,4.65),(-.25,5.15,3.86),(1.18,5.7,3.39),(2.8,5.2,3.08),(4.,4.45,3.01),(5.1,3.6,3.25)]]
stroke(tail,(.91,.72,.31,.19,.12,.073,.047,.04,.002),shade,19,5,
       paints=lambda t,c,s:tone(navy,'dae3ee',sat(t**1.94)))
tail_line=curve(tail,6)
for i,p in enumerate(tail_line[1:31]):
    t=(i+1)/(len(tail_line)-1)
    rad=ramp((.91,.72,.31,.19,.12,.073,.047,.04,.002),t)
    base=offset(p,rad*.07,-rad*.9,rad*.17)
    half=rad*.86
    v=tail_line[i+2]-p
    stroke([offset(p,-half,-rad*.18),base+v*1.63,offset(p,half,-rad*.18)],
           (.01*rad,.14*rad,.01*rad),tone(bone,'c2d2ea',t),7,3)
for j in range(4):
    phase=(-1 if j<2 else 1)
    p=tail[-3]
    tip=offset(p,u(1.25,2.55),u(-.68,.64),phase*u(.23,.54))
    stroke([p,sideway(p,tip,.44)+V((.03,.08,phase*.05)),tip],
           (.03,.18,.0001),('7c95b6','f9f4e1'),9,5,squash=.28,axis=(0,0,1))
    stroke([offset(p,y=-.037),sideway(p,tip,.56)+V((.025,-.055,phase*.085)),tip],
           (.004,.012,.001),('607696','dddde3'),5,4)

# Six articulated fans. The trailing edge is cut by tendons, not a straight line.
def wing(sign,ordinal,control,span,tint_amt):
    group('Guardian  |  '+('starboard' if sign>0 else 'port')+' fan '+str(ordinal),'silk')
    p=[aim(sign*x,y,z+(.15*sign*x/8 if ordinal!=2 else 0)) for x,y,z in control]
    spine=curve(p,14)
    enamel=tone(bone,'dee6f5',tint_amt)
    feather=tone(('566d90','c8dcdd'),'e3ebfa',tint_amt)
    for i in range(5):
        def point(s,t,i=i):
            f=(i+s)/5
            frac=f*(len(spine)-1)
            v=spine[min(int(frac),len(spine)-2)].lerp(spine[min(int(frac)+1,len(spine)-1)],frac%1)
            if f>=.99999:v=spine[-1].copy()
            width=span*(.14+sin(pi*f)**.58)*(.85+.23*cos(6.8*f))
            width*=min(1.,(1-f)*9)
            cut=(1.-.25*sin(pi*s)**.67)
            return offset(v,sign*width*t*((-.14-.15*f) if ordinal==3 else (.42-.35*f)),width*t*(.94+sin(pi*s)*.11),
                          -width*t*cut+.19*width*sin(t*pi)-.025*width*cos(t*11+f*3))
        def colors(s,t,sign_face):
            pale=tone(feather,'c8daed',.06+.29*t+.07*sin(t*16.+s*3))
            return tone(pale,'405375',(.31 if sign<0 else .105)*(1.-t)+.16*(1.-sin(pi*s)))
        curved_sail(11,12,point,feather,colors,.014)
        for j in (0.,.54):
            path=[point(j,k/9) for k in range(10)]
            stroke(path,(.028*span,.018*span,.0004) if j==0 else (.008*span,.0003),enamel,7)
        stroke([point(k/24,1.) for k in range(25)],(.007,.012,.003),edge,6)
    group('Guardian  |  spar joints and scutes','gouache')
    rr=span*(.105 if ordinal!=3 else .074)
    stroke(p,(rr*1.37,rr*1.06,rr*.71,rr*.44,rr*.22,.0006),enamel,14,5)
    stroke([offset(q,0,-.018,rr*1.06*(1.-j/(len(spine)-1))) for j,q in enumerate(spine)],
           (rr*.13,rr*.22,.011,.001),edge,7)
    for i in range(5,30,3):
        q=spine[i];r=rr*(1.3-i/31)
        stroke([offset(q,-sign*r*.7,.02,r*.66),offset(q,0,-r,r*.19),offset(q,sign*r*1.36,-r*.53,-r*.7)],
               (.003,r*.11,.002),shade,7,2)
for sign in (-1,1):
    wing(sign,2,[(.4,1.65,7.42),(1.5,2.18,8.18),(3.55,3.3,9.51),(5.18,3.7,9.95),(6.83,4.8,10.16)],1.48,.06)
    wing(sign,3,[(.63,2.12,6.95),(1.84,3.58,6.59),(3.2,4.11,6.21),(4.14,4.52,5.38),(4.97,5.79,3.71)],1.13,.34)
    wing(sign,1,[(.43,.12,7.48),(2.35,-.22,7.72),(5.28,-.08,8.18),(7.58,.27,9.08),(9.54,.86,9.63)],1.74,.01)

group('Guardian  |  armoured heart and neck','gouache')
orb((-.29,.92,7.56),(1.14,1.66,1.35),shade,34,20,.12)
for i in range(9):
    z=7.12+i*.22
    w=.76-i*.043
    stroke([(-w,.86,z),(-.23,-.7,z-.3),(w,.76,z+.1)],
           (.024,.17,.04),pick((bone,shade,pearl)),10,5)
for sign in (-1,1):
    for j in range(3):
        p=(sign*(.18+.24*j),.22+j*.36,8.01)
        stroke([p,offset(p,sign*.21,.5,.86),offset(p,sign*(.38+.2*j),.86,1.78-.19*j)],
               (.22,.17,.093,.002),pearl,12,5)
    # Folded forelimbs rest against breast, points facing away from the visitor.
    leg=[(sign*.77,.41,7.14),(sign*1.31,.11,6.68),(sign*1.13,-.14,6.05),(sign*.8,-.77,5.72)]
    stroke(leg,(.26,.29,.17,.12),navy,12,4)
    for j in range(4):
        q=sideway(leg[1],leg[2],j*.22)
        stroke([q,offset(q,sign*.18,-.13,.2),offset(q,sign*.35,.23,.5)],
               (.12,.14,.0008),pearl,8,3)
    for j in range(3):
        q=offset(leg[-1],sign*j*.11,.1*j,.1*j)
        stroke([q,offset(q,-sign*.1,-.17,-.14),offset(q,-sign*.21,-.25,-.16)],
               (.083,.047,.0003),bone,8,3)
# Layered face plates: a slender, bowed pearl snout, split crown and blade-like cheek fins.
group('Guardian  |  porcelain face','gouache')
shell((0,0,0),[(5.21,.05,.05,-.11,-2.21),(5.36,.18,.25,-.06,-2.16),
                 (5.76,.36,.48,.01,-1.91),(6.13,.54,.64,.1,-1.6),
                 (6.75,.64,.78,.14,-1.10),(7.19,.68,.87,.08,-.53),
                 (7.7,.49,.65,.04,-.08),(8.05,.16,.23,.01,.23)],pearl,16,turn=.15,smooth=False)
for sign in (-1,1):
    for i in range(5):
        z=5.77+.27*i
        p=V((sign*(.21+i*.08)+.05,-2.27+.235*i,z))
        end=offset(p,sign*(.72+i*.04),.68,.61+i*.12)
        stroke([p,offset(p,sign*.25,.04,.4),end],(.082,.19,.004),
               pick((bone,pearl,edge)),9,4,squash=.66,axis=(1,0,0),smooth=False)
        stroke([p,offset(p,sign*.21,-.12,.19),end],(.012,.038,.003),navy,5,3)
    crown=V((sign*.21+.08,-1.83,6.39))
    stroke([crown,offset(crown,sign*.29,.17,.87),offset(crown,sign*1.07,1.12,2.35)],
           (.12,.17,.08,.002),pearl,12,6,smooth=False)
    stroke([offset(crown,sign*.07,-.065,.07),offset(crown,sign*.205,.13,.8),
            offset(crown,sign*1.07,1.12,2.35)],(.001,.018,.001),navy,6,5)
    eye=V((.039+sign*.29,-2.455,5.84))
    stroke([offset(eye,-sign*.15,-.04,-.065),eye,offset(eye,sign*.17,.1,.14)],
           (.006,.061,.002),'1a283c',8,3)
    orb(eye+V((0,-.041,0)),(.039,.027,.042),'ffe692',10,7)
    stroke([(-.11,-2.26,5.26),(-.062+sign*.18,-2.31,5.46),(.04+sign*.36,-2.03,5.71)],
           (.003,.014,.002),shade,5,3)
for j in range(6):
    start=V((-.06+.024*j,-2.53+.139*j,5.49+.29*j))
    mid=offset(start,.12,.085,.38)
    tip=offset(start,.24+.08*j,.74,.8+.177*j)
    stroke([start,mid,tip],(.001,.158,.074,.0002),pearl,8,4,squash=.5,axis=(1,0,0),smooth=False)
    stroke([offset(start,.0,-.022),offset(mid,.0,-.078),tip],(.001,.012,.001),'fcfcea',6,4)
group('Guardian  |  suspended solar circlet, separate from eyes','halo')
ring=(.245,-2.72,6.42)
band(ring,.475,.548,.025,'ffe582',n=100,tilt=pi*.52)
band(ring,.47,.541,.011,'fffdd0',n=100,tilt=pi*.52)
for i in range(24):
    a=u(0,tau);r=u(.5,.61)
    orb(offset(ring,.89*r*cos(a),-.012,r*sin(a)),u(.002,.011),'fff5ad',6,4)

# Low knoll under the eye line, with the bright grass centred behind the traveller.
def grass(x,y):
    return (.94+.057*cos(2.66*x+y)+.041*sin(3*y-.84*x)+.125*sin(.48*x+.71*y)
            +.18*(1.-exp(-x*x*.13))+.022*y+.29*exp(-((y+6.22)/2.58)**2)-.251*max(0.,y+4.33))
def summer(x,y,z):
    g=exp(-((x-.15)/3.06)**2-((y+4.7)/3.45)**2)
    # Soft contact at both boots, tapering away from the light source.
    c=(tint('111720','67753c',g),tint('394136','eade78',g))
    if -2.9<x<.22 and -7.98<y<-5.81:
        v=(y+6.22)-.475*(x+.32)
        penumbra=.46*exp(-((x+1.24)/.95)**4-(v/.22)**2)
        contact=max(exp(-((x+.32-.156*a)/.154)**2-((y+6.22-.075*a)/.177)**2) for a in (-1,1))
        c=tone(c,'10192b',min(.92,.74*contact+penumbra))
    return c
group('West meadow  |  quiet grass and wind','grass')
patch((-14,14),(-12,9),306,202,grass,summer)
for i in range(990):
    x=u(-10,10);y=u(-10,1)
    if abs(x+.31)<.68 and abs(y+6.2)<1.2:continue
    c=summer(x,y,0)
    h=u(.08,.39)*(1.28 if abs(x)>3 or y< -8 else .58)
    tussock((x,y,grass(x,y)-.05),h,[c,tone(c,'e3dc86',u(.01,.24)),tone(c,'131635',u(.11,.28))],8,-.34)
for i in range(175):
    x=u(-3.6,3.18);y=u(-7.4,-2.55)
    if abs(x+.28)<.5:continue
    p=(x,y,grass(x,y))
    wildflowers(p,u(.065,.32),['fffddb','ebda73','f6bd66','fff2c3'],'899451',.13)
for i in range(76):
    x=u(-3.55,3.12)
    orb((x,u(-6.6,-1.28),u(1.1,1.97)),u(.007,.022),pick(('fffabe','efe2b2','f4ead2')),6,4)

group('Shattered rampart  |  low frame','stone')
for x,y,r,h,drift in [(-7.2,-5,.89,1.42,.97),(-5.8,-4.,1.65,1.3,-.66),
                       (6.8,-3,1.34,.84,-.36),(4.2,-2.5,.69,.78,-.24),
                       (8.9,-3.1,1.52,1.93,-1.1),(-8.9,-2.,1.08,1.74,-.18)]:
    crag((x,y,grass(x,y)-.3),r,h,('192938','728577'),drift,n=11)
for j in range(3):
    prism((-6.1+.83*j,-5.15,1.64+.13*j),(.81,.11,1.38),('374250','9ba9ba'),-.26,.13)
stroke([(-7.28,-5.22,2.24),(-4.01,-5.22,2.99)],(.063,.035),('192132','738077'),7)
for i in range(4):
    stroke([(-7.2+.8*i,-5.37,1.),(-7.58+.8*i,-5.37,2.16+.21*i)],(.041,.024),('17242d','525a59'),6)

group('Proposed  |  broken right-hand slab','stone',True)
slab=(5.65,-6.65,1.19)
crag(slab,1.02,1.92,('3a4851','afb6aa'),-1.37,.16,13,True,10)
crag(offset(slab,.72,.24,.0),.68,1.25,('35414a','99a893'),-.45,.19,12,False,7)
prism(offset(slab,-.56,-.36,.93),(.48,.82,2.4),('475562','b7bdb0'),-.66,-.1)
stroke([(4.28,-7.,2.99),(4.71,-7.08,2.38),(5.02,-7.02,2.35),(5.47,-7.15,1.58)],
       (.014,.024,.015,.001),('29353c','46584f'),5)
group('Proposed  |  grass on the fracture','grass',True)
for j in range(71):
    t=u(0,1)
    q=offset(slab,.61-1.89*t,u(-.45,.12),.64+t*1.15)
    tussock(q,u(.09,.31),[('243529','929c54'),('3f4d3a','d5c975')],6,-.71)
for i in range(6):
    leaves(offset(slab,-.2*i,-.62,.7+.182*i),.24,.19,('27382b','7a9252'),7)

# Back-facing figure. Tail and oval hair tuft are not connected to the guardian.
hero=V((-.32,-6.22,grass(-.32,-6.22)))
def p(x,y,z):return offset(hero,x,y,z)
group('Traveller  |  boots, legs and stance','gouache')
for sign in (-1,1):
    foot=p(sign*.156,.075*sign,.02)
    foot.z=grass(foot.x,foot.y)+.014
    knee=p(sign*.12,-.018,.36)
    stroke([foot,knee,p(sign*.102,0,.73)],(.051,.067,.092),('8a726c','ffdaa5'),10,3)
    stroke([offset(foot,0,.13,0),foot,offset(foot,0,0,.125)],(.04,.069,.047),navy,9,3)
group('Traveller  |  pleats and silver jacket','gouache')
shell(hero,[(.6,.29,.23),(.65,.32,.215),(.88,.153,.11),(1.19,.206,.135),
            (1.26,.165,.115),(1.32,.084,.08)],('595969','e8e6df'),24)
for i in range(11):
    a=i*pi/10.+pi
    stroke([p(.152*cos(a),.116*sin(a),.885),p(.21*cos(a),.151*sin(a),.78),
            p(.335*cos(a),.239*sin(a),.62+.04*sin(5*a))],(.006,.017,.022),('787387','f9eee1'),6,3)
band(p(0,0,.884),.168,.139,.031,navy,n=32)
for sign in (-1,1):
    shoulder=p(sign*.159,0,1.19); elbow=p(sign*.287,-.04,.94)
    wrist=p(sign*.39,.046,.83)
    stroke([shoulder,elbow,wrist],(.095,.069,.047),('797787','fffcf0'),10,4)
    stroke([wrist,p(sign*.41,.075,.79)],(.053,.045),navy,8)
    stroke([offset(shoulder,0,-.062,.043),p(sign*.12,-.157,1.12),p(0,-.162,.87)],
           (.023,.036,.038),navy,6,3)
orb(p(0,.008,1.39),(.142,.14,.185),('8b7657','ffe7a2'),18,13)
group('Traveller  |  wind-combed gold','gold')
orb(p(0,-.024,1.49),(.171,.16,.177),('776145','fff2b4'),22,17,.064)
for j in range(25):
    a=u(-pi,.12);rad=u(.135,.164)
    start=p(.07*cos(a),.064*sin(a),1.632)
    mid=p(rad*cos(a),rad*sin(a)-.04,1.49)
    tip=p(rad*cos(a)-u(.05,.248),rad*sin(a)-.07,1.29+u(-.066,.12))
    stroke([start,mid,tip],(.005,.041,.001),pick((('9d7750','fddf90'),('7f634a','fff1b9'))),6,4)
stroke([p(.012,0,1.62),p(-.13,-.044,1.71),p(-.39,-.06,1.65)],
       (.024,.032,.001),('9a8056','fff2b5'),8,4)
group('Traveller  |  windblown ribbon and carved staff','gouache')
stroke([p(.02,-.13,.63),p(.42,-.18,.56),p(.88,-.09,.7),p(1.16,-.03,.61),p(1.22,.02,.44)],
       (.08,.068,.05,.034,.001),('6f5f5b','f2dba0'),9,5)
stroke([p(.18,.12,.19),p(.405,.1,.91),p(.56,.16,1.58)],(.022,.019,.006),('514f59','e5d9bd'),9)
for j in range(4):
    q=p(.439+.034*j,.11,1.+.119*j)
    stroke([q,offset(q,.087,-.014,.12),offset(q,.125,0,.234)],
           (.025,.045,.0001),pearl,7,3)
group('Windward verge  |  seed heads','grass')
for sign in (-1,1):
    for j in range(63):
        x=sign*u(2.8,7.9);y=u(-10.,-7.)
        h=(abs(x)/7.9)**2*u(.4,1.95)
        start=V((x,y,grass(x,y)-.04))
        tip=offset(start,-.33*h,.17*h,h)
        stroke([start,offset(start,-.04*h,.11*h,.6*h),tip],(.022,.009,.002),('182326','52603a'),5,3)
        stroke([tip,offset(tip,-.037,0,.1),offset(tip,-.1,0,.24)],(.004,.029,.003),('2c3323','91935e'),6,3)
# Foreshortened scales across the cheek, rounded shoulders, slivers of rim light.
group('Guardian  |  grooves and windward edge','gouache')
for sign in (-1,1):
    for j in range(4):
        z=5.67+.29*j
        start=V((.021+sign*(.095+.032*j),-2.53+.13*j,z))
        end=offset(start,sign*(.41+j*.042),.33,.39)
        stroke([start,offset(start,.19*sign,.061,.14),end],(.002,.018,.001),navy,6,3)
        stroke([offset(start,.016*sign,-.01,.033),offset(start,.21*sign,.055,.196),end],
               (.001,.012,.0001),('6782a7','fffae2'),5,3)
    p0=(.74*sign,.53,7.42)
    stroke([offset(p0,-.2*sign,-.65,-.31),offset(p0,.17*sign,-.41,.16),offset(p0,.69*sign,.15,.38)],
           (.17,.14,.005),('334469','f9f3d6'),9,5)
    for j in range(5):
        t=j*.39
        stem=V((sign*(1.14+t),-.31+.18*t,7.45+.107*t))
        stroke([offset(stem,-.09*sign,.03,.2),stem,offset(stem,.113*sign,.24,-.23)],
               (.003,.024,.001),shade,6,3)
# A ragged dark grass line brings both feet back into the knoll.
group('Near verge  |  wind-bent dark grasses','grass')
for i in range(228):
    x=u(-6.8,6.8);y=u(-10.3,-8.01)
    h=u(.26,.68)+.19*abs(x)/7.44
    if abs(x)<2:h*=.73
    tussock((x,y,grass(x,y)-.05),h,[('121a21','28352e'),('111823','384530'),('1e2930','414632')],6,-.55)
# A second layer of sunlit cloud against the gap below the tail.
cloud(-.08,12.1,2.23,2.97,.55,('8b9eb0','fff3d3'),17,.17,3)
cloud(-5.9,24.,4.14,3.2,.49,('7a98c1','dbe0ea'),14,.35,3)

render(__file__,'Whole six-winged guardian; joint and breast visible on a three-quarter pass. Meadow and clear sky continue beyond both ends of the span.',
       'Grass-tufted broken slab on the right', (1600,900),
       ((7.3,-25.3,4.45),(.21,.3,5.18),21.1),
       ((.7,-26.,5.08),(.26,0.,4.82),20.25),
       'A06-feature. The slab and its grass are absent only in addition-off. The thin solar ring is separate from the eyes.')
