"""A08 | Heavy dew. Two separate lights in a valley, no source branding."""
import sys
from pathlib import Path

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'A06'))
from pigment import *

init('A08  |  Heavy dew',(-.72,.16,.96),80723)
sky([(-8,'82a8c3'),(2.,'9dd6dd'),(4.9,'afdfef'),(7.4,'92d5ff'),
     (9.4,'4194df'),(16,'225ab5')],(-.56,8.28,3.1),'fff4cc',.36)
group('Cobalt  |  distant moon','silk')
orb(aim(-3.48,41.,7.76),1.41*(1+41/D),'185fc6',80,48,
    shade=lambda x,y,z,h:tint('1b72bf','65c4e8',.53-.22*x-.26*z))
for x,y,z,w,h in [(-10.,25,7.8,4.1,1.49),(-2.81,21.,6.77,4.77,1.27),(7.1,26.,7.8,6.1,1.03),
                   (2.66,17.,8.34,2.11,.77),(-5.36,16.,4.45,3.,1.33),(8.1,14.,5.2,3.5,1.3)]:
    cloud(x,y,z,w,h,('a1c2ea','fffffa'),23,.12,4)
streaks(14,21,6.6,8.82,-12.,4.,('caeafb','fff7eb'),.07)
jade=('185972','54cc92')
mint=('1c8191','78e89b')
deep_leaf=('081931','1b5755')
limestone=('5569a0','dfdfa5')
blue_crag=('254578','67b1b8')
violet=('394781','8e92c2')
bronze=('604762','e0ac4c')
sun=('95774a','fff3a7')
pearl=('5b70c9','fff8ee')
aqua=('0c65a6','75f9fb')
cyan=('0bc8df','f2ffff')
blk=('131e46','355580')
dots=['ffb582','ffd37b','ff84ab','f2a6ee','ffefd4','ec63aa']

# High, irregular crystalline cliffs. Warm seams and floating garden shelves.
group('Estuary  |  receding cuts','stone')
for i in range(28):
    x=u(-14,14);y=u(10,20);h=u(2.34,5.)*(1.5 if abs(x)>4 else .9)
    crag(aim(x,y,1.27),u(.6,2.23),h,tone(pick((limestone,violet,blue_crag)),'bedaea',.46),u(-.76,.91),.21,10,False,2)
for j,(x,y,r,h,drift) in enumerate([(-9.26,6.47,1.3,7.1,.63),(-7.8,7.6,1.8,8.9,.54),
        (-6.4,8.8,1.25,7.6,-.22),(-5.54,9.1,.73,6.27,.02),(2.56,6.55,1.8,8.8,.42),
        (3.33,7.94,1.45,9.5,.71),(4.3,8.2,1.62,7.41,-.6),(8.8,5.,1.42,6.35,-.34),
        (-3.15,7.52,.78,3.9,.78),(1.27,6.48,1.84,4.1,.63),(-.98,7.0,1.25,3.1,-.2)]):
    p=aim(x,y,1.5)
    group('Estuary  |  amethyst flanks','stone')
    tip=crag(p,r,h,pick((limestone,violet,blue_crag)),drift,.26,16,True,11)
    if j in (1,4,6):
        for i in range(4):
            q=offset(tip,-.11*r,-.65*r,-.28*h-u(.14,1.46))
            stroke([q,offset(q,-.35,-.1,-.42),offset(q,.16,-.076,-.93),
                    offset(q,-.24,-.28,-1.57)],(.0001,.017,.025,.001),'59e6fe',5)
    group('Hanging garden  |  ledge trees','grass')
    for i in range(4):
        f=u(.34,.71)
        p2=offset(p,drift*f+u(-r,r),-r*.86,h*f)
        leaves(p2,u(.53,1.24),u(.36,.83),pick((jade,mint,deep_leaf)),14)

def jewel(x,y,z,r,feature=False):
    group('Proposed  |  crystal cluster by the fall' if feature else 'Prism garden  |  veins','gouache',feature)
    for k in range(5):
        a=tau*k/5
        wi=1.12 if k==0 else u(.36,.88)
        if feature and k:wi=(.81,.67,.89,.76)[k-1]
        h=r*1.17*wi
        p=(x+r*(.08 if k==0 else .32)*cos(a),y+r*(.08 if k==0 else .25)*sin(a),z)
        c=u(.083,.154)*r*wi**.53
        dx=cos(a)*r*(.07 if k==0 else .33)
        shell(p,[(-.08*r,c*.78,c*.97,0.,0.),
                 (h*.61,c*1.32,c*1.22,dx*.66,.05*r),(h*.83,c*.9,c,dx*.85,.083*r),
                 (h,.002,.002,dx,.12*r)],aqua,6,turn=.15+u(-.32,.32),smooth=False,
              paints=[('205a8a','2db6c2'),('06699b','a7ffff'),('0b8ddd','9ffcff'),('3beafa','ffffff')])
        stroke([(p[0],p[1]-c,z),(p[0]+dx*.67,p[1]-1.12*c,z+h*.62),
                (p[0]+dx,p[1]+.122*r,z+h)],(.001,.012*r,.0001),cyan,5)
    for i in range(19):
        q=V((x+u(-.4,.41)*r,y-u(.07,.35)*r,z+u(.13,1.1)*r))
        orb(q,u(.003,.012)*r,pick(('ffffff','8cfff7','7dffff')),5,4)

# Marble currents hug a real sphere; tapered gilt arms stop short of closing the halo.
def marble(name,p,r,small=False):
    group(name+'  |  opal shell','silk')
    def marbling(x,y,z,h):
        t=sin(5.6*x+3.2*z-2.1*y+sin(6.*z-1.43*x+sin(8*y+7*x)))
        a=.5+.5*cos(8*t+1.3*x-5*z)
        shade=sat(.4-.29*x+.69*z)
        c=tint('8773d2','fffce6',shade)
        c=tint(c,'ff65c2',.71*(a**4))
        c=tint(c,'43e8eb',.51*((1-a)**2))
        c=tint(c,'c6fffb',.54 if small else .08)
        return tone(c,'fffef1',.42*sat((-.7*x-.3*y+.69*z-.45)*2.))
    orb(p,r,pearl,126,86,shade=marbling)
    def marble_pt(a,zf):
        return offset(p,r*cos(zf)*cos(a),r*cos(zf)*sin(a),r*sin(zf))
    for j in range(19):
        a0=u(-pi,-.3);h=u(-1.3,1.2);freq=u(1.2,4.5);w=u(.46,1.29)
        pts=[marble_pt(a0+w*i/48.,h+.13*sin(freq*i/14)+.08*cos(i/7))
             for i in range(49)]
        stroke(pts,(.0001,.005*r,.008*r,.0001),pick(('fff5cf','ab76df','66e2fe','f692c9')),6)
    group(name+'  |  folded iridescent streams','silk')
    for k in range(3):
        H=.55-k*.47
        def track(t,q):
            a=-pi-.34+3.78*t
            lat=H+.29*sin(7.3*t+2.94*k)+.36*(t-.5)
            lat+=q*(.08+.129*(k==1))*(sin(pi*t)**.65)
            return p+(marble_pt(a,lat)-p)*(1.046+.055*sin(5.*t+k))
        def strand_color(s,t,face):
            c=tint('a04ec4','6543be',sin(pi*t)**.35)
            return tint(c,'29e9f8',sat(.36+.38*sin(7*s+1.81*k))*(1-.9*t))
        curved_sail(83,5,track,pearl,strand_color,.003*r)
        for q,c in [(0,'cc80e1'),(1,'fffbd2')]:
            stroke([track(i/79.,q) for i in range(80)],(.0003,.012*r,.0001),c,5)
    if not small:
        group(name+'  |  gilt crooks','gold')
        for sign in (-1,1):
            center=offset(p,0,.17,-.14)
            def crook(t,dy=0.,dr=0.):
                a=-.87+2.13*t
                dist=1.72*r+dr
                return offset(center,sign*dist*cos(a),dy-.2*r*sin(t*2.5),dist*.79*sin(a))
            pts=[crook(i/46.) for i in range(47)]
            stroke(pts,(.14*r,.107*r,.066*r,.001),bronze,16,squash=1.,axis=(1,0,0))
            stroke([crook(i/46.,-.042*r,-.085*r*(1-i/47.)) for i in range(47)],
                   (.13*r,.069*r,.04*r,.0002),sun,12)
            stroke([crook(i/46.,.11*r,.087*r) for i in range(47)],
                   (.094*r,.071*r,.043*r,.0002),('325a78','cca443'),10)
            for i in range(11):
                t=.036+i*.07
                q=crook(t,-.09*r)
                stroke([crook(t,-.078*r,-.16*r*(1-t)),q,crook(t+.024,-.06*r,.137*r*(1-t))],
                       (.004,.019*r,.003),pick((sun,bronze)),7,3)
            q=crook(.27,-.14*r)
            orb(q,(.087*r,.07*r,.124*r),aqua,17,13)
            band(q,.093*r,.13*r,.014*r,sun,n=36,tilt=pi/2)
marble('Mid-valley  |  heart',aim(-.77,3.6,6.69),1.39)
for x,y,z,r in [(-2.,2.72,4.85,.79),(.13,2.55,4.93,.66),(7.56,3.08,6.21,1.55),(9.3,2.2,6.93,1.35)]:
    jewel(x,y,z,r)

# The water rolls over a freestanding lip then falls in bundled, tapering strands.
group('West  |  basalt and runoff','stone')
for i in range(13):
    x=-9.46+i*.427
    crag((x,2.1,1.83),u(.54,1.08),u(3.33,4.04),pick((blue_crag,limestone,violet)),u(-.42,.13),.19,11)
for i in range(4):
    x=-6.84+i*.42
    prism((x,1.16,5.78),(.59,.86,.28),('358597','7ae6d9'),-.058)
for i in range(93):
    t=i/92
    x=-6.79+1.79*t+u(-.03,.03)
    h=5.91+.08*cos(t*9.42)
    group('West  |  bright threads','silk')
    path=[(x,1.76,h),(x,1.14,h+.005),(x+.06,.69,h-.17),
          (x+.085,.41,h-.75),(x+.14,.18,h-1.51),(x+.22,-.03,3.07+u(-.22,.3))]
    stroke(path,(.023,u(.013,.062),.023,u(.008,.034)),
           pick((('3b94c5','f6fff3'),('acf5fa','ffffff'),('62cef5','dfffff'))),6,4,
           paints=lambda f,c,s:tone(pick(('96eaf2','dcfaff','b0fbf3','b4eaff')),'408cd1',sat((f-.54)*1.18)))
for j in range(23):
    orb((-6.2+u(-1.1,1.2),u(-.4,.4),u(3.1,3.41)),(u(.12,.49),.18,u(.09,.29)),('70b1d0','dbffff'),10,7,.19)
group('West  |  reflecting boughs','grass')
for i in range(19):
    x=-10+i*.37
    if -6.66<x<-5.5:continue
    leaves((x,1.03,u(5.8,6.25)),u(.34,.85),.53,pick((jade,mint,deep_leaf)),11)

# An ascending, softly furrowed field catches pools of yellow light.
def field(x,y):
    return (3.59+.121*y+.129*x+.234*max(0.,x)+.29*sin(.44*x+y*.53)+
            .11*cos(.41*x-1.6*y)+.063*sin(2.*x+1.56*y)-.53*exp(-.44*((x+5.8)**2+y*y)))
def herb(x,y,z):
    t=.52+.28*sin(.66*x+.76*y)+.21*cos(1.14*x-.42*y)+.04*sin(8.1*x-2.6*y)
    return (tint('145a77','398972',t),tint('5ac18e','ecf36a',t))
group('Bloom  |  rising hill','grass')
patch((-13.,14.),(-1.36,4.45),168,64,field,herb)
group('Bloom  |  broken cut','stone')
for i in range(29):
    x=-12.+i*.86
    y=-1.13+u(-.21,.33)
    h=field(x,y)-1.82
    if h>.14:
        crag((x,y,1.67),u(.48,.83),h,blue_crag,u(-.18,.18),.24,9,False,2)
group('Bloom  |  groundcover','grass')
for i in range(1830):
    x=u(-10.,11.24);y=u(-1.34,3.04);h=field(x,y)
    if -7<x<-4.8 and y>.03:continue
    if i%7==0:
        tussock((x,y,h-.03),u(.077,.24),[herb(x,y,h),mint,sun],6)
    else:
        v=.73*sin(x*.4+.41)
        if abs(y-v)>.91:continue
        c=pick(dots)
        r=u(.014,.051)
        orb((x,y,h+.049),(r*1.6,r,r*.87),c,5,4)
for j in range(17):
    x=u(-9.,9.6)
    if -7.1<x<-4.65:continue
    y=u(-.47,1.21)
    leaves((x,y,field(x,y)),u(.19,.73),.16,pick((mint,jade)),7)
for x,y,z,r in [(-1.04,-1.61,2.31,1.14),(-3.2,-.76,3.29,.76),(5.71,1.47,5.33,.83),
                 (2.48,-2.81,2.27,1.28),(3.7,-2.6,2.12,.94)]:
    jewel(x,y,z,r)
cloud(-4.15,-2.31,2.46,3.32,.59,('84bddd','f5fff8'),18,.18,4)
cloud(4.84,-1.42,3.53,2.04,.55,('7faacf','fbffed'),17,.21,4)
cloud(8.08,-2.45,4.14,3.83,1.01,('8caad5','feffff'),17,.33,4)
cloud(-1.8,-1.42,1.86,2.46,.58,('9396bf','e1fff5'),12,.1,2)
jewel(-5.12,-2.06,3.29,1.16,True)

# The small light belongs in front of the valley, distinct from the central orb.
basin=V((1.92,-4.12,2.51))
group('Spring  |  basalt plinth','stone')
shell(basin,[(-2.4,1.21),(-.46,1.55),(-.37,1.83),(-.18,1.7),(-.064,1.84),(-.014,1.6)],
      ('152755','649797'),32,rough=.045)
group('Spring  |  tiered ripples','silk')
orb(basin,(1.65,1.49,.079),('1363b0','6ceae5'),70,14)
for j in range(16):
    r=.3+j*.092
    band(offset(basin,z=.08),r,r*.93,u(.004,.014),pick(('50dbc8','3d7da4','6aeafa','dcfff7')),
         start=u(-pi,pi),arc=u(1.7,5.7),n=47)
marble('Spring  |  low pearl',offset(basin,z=.454),.317,True)
group('Spring  |  dewdrops','halo')
for i in range(247):
    t=u(0,tau);r=u(.24,1.37)
    pt=offset(basin,r*cos(t),r*sin(t),u(.139,.212)+u(.03,.59)*(1.-r/1.4))
    orb(pt,u(.003,.012),pick(('acfbff','fffdad','79eafe','fff9fc')),5,4)
    if i%19==0:
        stroke([pt,offset(pt,0,0,u(.49,1.03))],(.004,.00002),'94ecfe',4)
for i in range(11):
    p=(-6.35+i*.38+u(-.24,.11),u(-3.64,-2.95),3.41-.44*(i/11)+u(-.33,.41))
    bird(p,u(.16,.34),pick(('fff3da','ffffef','ffe0e1')),u(-.36,.59),u(-.57,.8))
    stroke([p,offset(p,-.29,0,.04),offset(p,-.67,0,-.07)],(.018,.014,.0001),'ff9e9e',4,3)
bank_of_birds(18,(-5.11,-3.16,2.82),(3.24,.04,-.13),.167,['fff0c9','ffebeb','ffffff'])

# Frame the luminous middle distance with dark foliage, not a black overlay.
group('Canopy  |  near slopes','grass')
for j in range(37):
    x=-9+j*.54;y=u(-7.37,-4.61)
    if .02<x<3.83:continue
    z=.85+.128*abs(x)+.76*(abs(x)/8.)**2+u(-.25,.26)
    orb((x,y,z-.64),(1.34,1.27,.97),('12203f','1a625d'),15,10,.27)
    leaves((x,y,z),u(.39,.86),.56,pick((deep_leaf,('163567','258978'),('182656','156168'))),9)
for x,y,z,w in [(-6.53,-6.52,1.39,3.52),(-5.67,-6.8,1.19,2.94),(5.23,-6.73,1.44,2.31),(6.1,-5.1,1.19,2.91)]:
    stem=V((x,y,z));sgn=-1 if x>0 else 1; lean=sgn
    stroke([stem,offset(stem,sgn*.13,.12,w*.6),offset(stem,sgn*.32,.04,w)],
           (.047,.023,.007),deep_leaf,6,4)
    for i in range(8):
        k=.29+i*.096;sgn=-sgn;q=offset(stem,lean*.32*k,.083*k,w*k)
        end=offset(q,sgn*u(.73,1.54)*(1.42-k)*1.02,.05,.14+.38*sin(1.6*i))
        path=[q,sideway(q,end,.55)+V((0,-.12,.064)),end]
        stroke(path,(.028,.229,.156,.001),pick((deep_leaf,('081b37','19564b'))),10,4,squash=.87,axis=(0,1,0))
        stroke([offset(v,0,-.07,.09) for v in path],(.01,.006,.0001),('062535','1c7668'),5,4)

# Rounded folds continue down beyond the near lip. The lower bank is a
# continuous surface: the light blue pool no longer hangs over empty space.
def terrace(x,y):
    d=max(0.,-1.31-y)
    z=field(x,-1.31)
    fall=.59+.47*sat(.2*x)+.13*sin(x*.91)
    return (z-d*fall+.13*sin(3.1*y+x*.34)*sin(1.7*d)+.11*sin(1.3*d+.37*x)*
            min(1.,d)-.54*exp(-1.1*(y+3.4)**2-.21*(x-1.8)**2))
def apron(x,y,h):
    r=.41+.25*sin(2.3*y+.49*x)+.32*cos(1.31*x-.6*y)
    t=sat((-1.41-y)*.49)
    return (tint(tint('224580','217564',r),'16305a',t),
            tint(tint('5fdb99','fff59c',r),'2c9186',t))
group('Bloom  |  knitted terraces','grass')
patch((-13.,14.),(-6.2,-1.31),152,31,terrace,apron)
for i in range(640):
    x=u(-9.1,10.36);y=u(-2.51,-1.33)
    z=terrace(x,y)
    if i%7==0:
        tussock((x,y,z-.014),u(.052,.164),[mint,jade,herb(x,y,z)],4,-.26)
    elif sin(.8*x+.46*y)+cos(.9*x+2.8*y)>-.94:
        r=u(.014,.045)
        orb((x,y,z+.033),(r*1.39,r,r*.86),pick(dots),6,4)
group('Bloom  |  tongues of slate','stone')
for x,y,r in [(-9,-1.81,.88),(-8.15,-1.57,.77),(-7.15,-1.84,.53),
              (-2.32,-1.82,.46),(.02,-1.69,.57),(.9,-1.81,.56),(1.74,-1.66,.43),
              (3.36,-1.86,.71),(4.4,-1.73,.71),(5.11,-1.69,.54),(7.65,-1.81,.86),(8.88,-1.86,.93)]:
    z=terrace(x,y)
    for k in range(4):
        p=(x+u(-.39,.37)*r,y-.16*k,z-(.16+.32*k)*r)
        crag(p,r*u(.53,.87),r*u(.25,.62),pick((limestone,violet,blue_crag)),u(-.23,.17),.24,8,False,1)
    leaves((x,y-.14,z+.041),r*.53,.24,pick((jade,mint)),8)
# Heart of the basin. Low stone connects the two horn roots but leaves the
# luminous hemisphere legible from the side as well as on the centreline.
group('Heart  |  lower cradle and west escarpment','stone')
for x,y,z,r,h in [(-2.12,2.31,3.52,.82,1.52),(-1.57,2.93,3.32,.98,1.67),
                  (-.9,2.47,3.21,.76,1.68),(-.31,2.22,3.42,.76,1.57),
                  (.19,2.41,3.34,.85,1.78),(.83,2.62,3.42,.83,1.46),
                  (-3.34,2.84,3.31,.68,1.37),(-4.13,3.13,3.37,.76,1.34),
                  (-2.74,2.71,3.32,.54,1.11),(1.57,2.67,3.71,.84,1.56)]:
    tip=crag((x,y,z),r,h,pick((blue_crag,violet,limestone)),u(-.23,.23),.27,11,False,4)
    leaves(offset(tip,0,-.13,.04),r*.57,.31,pick((jade,mint)),11)
for x,y,r,h in [(-8.94,5.87,1.94,7.84),(-8.19,4.53,1.53,6.61),(-6.66,7.67,1.24,8.16),
                  (-5.62,6.71,.94,7.22),(3.68,5.72,1.23,8.36),(4.27,5.22,1.46,7.01),
                  (4.98,5.63,1.12,6.37),(8.63,5.74,1.46,6.61)]:
    start=V((x,y,2.41))
    tip=crag(start,r,h,pick((blue_crag,limestone,violet)),u(-.83,.64),.3,12,False,5)
    for j in range(6):
        q=offset(start,u(-.63,.63)*r,-.72*r,h*u(.33,.57))
        crag(offset(q,z=-.76),r*.48,.86,pick((violet,blue_crag)),u(-.19,.27),.22,9,False,2)
        leaves(q,r*u(.46,.73),.37,pick((jade,mint)),11)
# Broad blue shadows below the little spring. A low wall of moss hides the
# cylinder edge, keeping the viewpoint in a garden rather than on a podium.
group('Spring  |  iris banks','grass')
for j in range(47):
    a=u(-pi*1.06,pi*.08);r=u(1.49,2.65)
    z=2.41+.17*sin(a*4.31)-.37*abs(sin(a))-.18*(r-1.59)
    p=offset(basin,r*cos(a),r*sin(a),z-basin.z)
    col=pick((deep_leaf,('10245b','206b69'),('103951','308b78')))
    orb(offset(p,z=-.49),(.69,.68,.64),col,12,8,.26)
    leaves(p,u(.25,.55),.37,col,9)
for j in range(37):
    x=u(-7.93,7.34)
    y=u(-8.65,-6.19)
    p=(x,y,.99+.57*abs(x)/7+u(-.04,.35))
    orb(offset(p,z=-.46),(1.,.79,.66),('092044','133757'),12,8,.22)
    leaves(p,u(.34,.78),.37,pick((deep_leaf,('0f1643','125256'))),9)
for j in range(105):
    x=u(-7.6,7.6);y=u(-7.46,-5.92)
    z=1.09+.51*abs(x)/7
    if j%5==0:wildflowers((x,y,z),u(.09,.25),['942f85','c453ae','4256bf'],'11534d',.19)
    else:tussock((x,y,z),u(.18,.47),[deep_leaf,('0d1352','084778')],5)
# The flock has a rising then trailing silhouette. White bodies sit above a
# coral underside; small shapes turn on slightly different banks.
group('Estuary  |  swallowtail reflections','silk')
for i in range(24):
    t=i/23.
    p=V((-5.83+3.61*t,u(-4.11,-3.51),3.36+.21*sin(t*5.84)+u(-.24,.16)))
    w=u(.092,.228)
    bird(p,w,'fffcf1',u(-.65,.78),u(-.64,.5))
    stroke([p,offset(p,-.12,.02,-.043),offset(p,-.386,.09,.14*u(-1,1))],
           (.013,.014,.0001),'ffa6b0',4,4)
# A distant cloud crosses the cobalt disc, with a thin sun edge. Off-centre
# clouds below conceal only some of the lower terrace to keep it breathable.
cloud(-4.51,16.1,7.71,1.12,.69,('8cb8e0','edfff8'),16,.062,4)
cloud(-2.78,16.4,7.21,1.31,.71,('9ccbe8','fffdf1'),16,.2,4)
cloud(-1.6,5.76,2.89,3.73,.81,('80bee5','eafcf4'),19,.03,4)
cloud(-5.1,2.31,1.49,4.13,.57,('79a7cd','dcecf7'),13,.11,3)
cloud(5.66,-3.26,3.27,2.06,.8,('6395c8','c0e1fa'),17,.13,3)
cloud(5.06,-2.9,4.03,1.74,.52,('95c5e2','effdfe'),11,.31,3)

# Break the vertical faces with small ledges, summer foliage and cyan veins.
group('Canopy  |  folded emerald cliffs','stone')
for x,y,z,r,drift,face in [
    (-8.47,3.18,5.17,1.27,.52,-1),(-8.16,3.66,6.34,.91,.21,1),
    (-5.97,4.14,6.01,.76,.24,-1),(3.54,3.5,5.68,.91,.25,1),
    (4.14,3.43,6.36,1.18,-.17,-1),(8.38,3.7,6.33,.79,-.2,-1),
    (-7.47,.52,3.38,.89,.46,1),(-3.98,.87,3.51,.79,-.39,-1),
    (-2.09,1.63,4.09,.67,-.27,-1),(-1.2,1.95,4.13,.86,.21,1),
    (-.41,1.72,4.19,.71,.21,1),(.63,1.53,4.48,.74,.23,-1)]:
    p=V((x,y,z))
    tip=crag(offset(p,z=-.32*r),r,.97*r,pick((blue_crag,violet)),drift,.21,13,False,4)
    for j in range(3):
        m=offset(tip,u(-.71,.68)*r,u(-.55,.27)*r,.033*r)
        leaves(m,u(.32,.74)*r,.29*r,pick((deep_leaf,jade,mint)),13)
    # Small patches interrupt the continuous cliff. Widely separated
    # fractures follow each exposed rock, never a painted repeating band.
    state=R.getstate()
    edge=offset(p,-.24*r,-.64*r,.27*r)
    d=1 if cos(x*4.38+y*.57)>0 else -1
    pts=[edge,offset(edge,.116*d*r,-.043,-.20*r),offset(edge,-.067*d*r,-.086,-.276*r),
         offset(edge,-.18*d*r,-.03,-.47*r),offset(edge,-.11*d*r,-.023,-.58*r)]
    if x<-.7 or x>1.4:
        stroke(pts,(.0001,.008,.014,.006,.0001),('315675','627aa6'),5)
        stroke([pts[2],offset(pts[2],.107*d*r,-.004,-.057),
                offset(pts[2],.192*d*r,-.019,-.161)],(.004,.008,.0001),('30486d','89b7bf'),4)
    for i in range(2):
        q=offset(edge,u(-.21,.41)*r,u(.011,.124)*r,u(.12,.36)*r)
        leaves(q,.29*r,.16*r,pick((jade,deep_leaf,mint)),8)
    R.setstate(state)
group('Canopy  |  carried light','silk')
for x,y,z,r in [(-8.72,2.85,8.36,1.1),(-6.71,3.84,8.73,.77),
                 (3.61,3.52,8.9,.82),(4.08,3.18,8.05,1.06)]:
    q=V((x,y,z))
    for j in range(2):
        stroke([q,offset(q,u(-.43,.32),-.11,-.39*r),offset(q,u(-.31,.43),-.05,-.55*r),
                offset(q,u(-.62,.56),-.04,-.98*r)],(.0001,.013,.009,.001),
               pick(('63e4e7','41bedc')),5)
        q=offset(q,.03,-.031,-.52*r)
group('Bloom  |  wet path','grass')
for j in range(940):
    x=u(-2.7,10.42)
    y=.23+sin(.78*x)*.64+sin(2.17*x)*.11+u(-.47,.57)
    r=u(.011,.039)
    p=(x,y,field(x,y)+.039)
    c=pick(('ffde5c','f8869a','fff285','ff93bd','f582e8','ffc480'))
    orb(p,(r*1.41,r,r*.83),c,5,3)
for j in range(71):
    x=u(-7.71,7.71)
    y=u(-5.81,-4.31)
    if -.16<=x<=3.61:continue
    z=terrace(x,y)
    if not 1.19<z<3.66:continue
    leaves((x,y,z),u(.31,.62),.33,pick((jade,deep_leaf,('113950','2c976f'))),9)
group('Spring  |  windblown flowers','grass')
for j in range(107):
    a=u(-pi,-.13);r=u(1.8,2.31)
    p=offset(basin,r*cos(a),r*sin(a),-.054-.21*abs(sin(a)))
    c=pick(('324791','128ba5','27acda','26adbf'))
    wildflowers(p,u(.13,.26),[c],'295e78',.21)
# The crystal extension reads as a fan even against the bright falls.
group('Proposed  |  blue seam and three glints','halo',True)
for j,(x,y,z,r) in enumerate([(-5.08,-2.11,4.43,.064),(-5.43,-2.08,4.19,.039),(-4.84,-2.05,4.36,.03)]):
    sunbeam((x,y,z),r,r*1.7,'e3fffb')

# Seat the horn ends in separate cradles. Their sheltered inner returns
# remain visible on the side camera, not just in the front projection.
p=aim(-.77,3.6,6.69)
for sign in (-1,1):
    group('Heart  |  mossed bronze footings','gold')
    root=offset(p,sign*1.72*1.39*cos(-.87),.17,-.14+1.72*1.39*.79*sin(-.87))
    shell(root,[(-.63,.32),(-.31,.34),(-.27,.41),(-.213,.36),(-.14,.26),(.016,.19),(.082,.16)],
          bronze,14,turn=.17,paints=[blk,blk,bronze,sun,bronze,bronze,sun])
    band(offset(root,z=-.18),.31,.31,.017,sun,n=26)
    group('Heart  |  living roots','grass')
    leaves(offset(root,sign*.21,-.16,-.27),.27,.174,jade,9)
    for i in range(5):
        q=offset(root,sign*u(.19,.36),u(-.18,.0),u(-.43,-.22))
        stroke([q,offset(q,.08*sign,0,-.21),offset(q,.14*sign,.093,-.66)],
               (.035,.022,.001),jade,6,3)
group('Spring  |  dew on the far side','halo')
for i in range(49):
    a=u(-pi,.01);d=u(1.33,1.53)
    pt=offset(p,cos(a)*d,-.77,sin(a)*d)
    orb(pt,u(.003,.017),pick(('72f8ff','fbf9cf','d5fef7')),5,4)
for j in range(7):
    angle=u(-pi,0)
    q=offset(basin,cos(angle)*1.23,sin(angle)*1.13,.124)
    sunbeam(q,u(.017,.048),u(.034,.078),'d7fcff')
# Trailing dark leaves bridge the near green ridges.
group('Canopy  |  broken leaf edge','grass')
for i in range(31):
    x=u(-5.76,-.36)
    y=u(-6.32,-4.73)
    h=1.45+.19*abs(x)/4+.061*cos(x*3.4)
    leaves((x,y,h),u(.29,.72),.24,pick((deep_leaf,('0e2058','1a5d63'),('0e1942','1c6371'))),8)

# Delicate, partly obscured star-flowers and vein lines at the darker
# near edge. These frame the spring instead of crossing its reflection.
group('Canopy  |  shadowed columbines','grass')
for j in range(71):
    x=u(-7.47,6.94);y=u(-6.02,-4.33)
    if -.87<x<3.42:continue
    z=u(1.22,1.94)+.45*abs(x)/6.
    r=u(.17,.47)
    if j%3:
        leaves((x,y,z),r,.27,pick((('082354','155c77'),('1c284f','075559'),deep_leaf)),6)
    else:
        for k in range(5):
            p=(x+u(-.29,.26),y+u(-.28,.19),z+u(-.12,.08))
            wildflowers(p,u(.1,.28),['933ed5','bd68b0','1ca99a'],'193256',.21)

render(__file__,'Return ribs on the two open gilt arcs, beveled rock behind the western cascade and an extended, rising meadow.',
       'Blue crystal fan by the left cascade',(1920,832),
       ((-7.48,-25.21,5.97),(-1.21,.16,5.35),18.81),
       ((-.57,-26.65,5.11),(-.49,.12,5.1),18.67),
       'A08-feature. Only a small blue fan toggles; the two existing illuminated spheres stay fixed. No branding, attribution or extra light source.')
