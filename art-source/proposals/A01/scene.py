"""A01 • The summer span. No banners; spurs, water and a white city."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'A01'))
from atelier import Atelier, catmull, clamp, col, mix, ramp, tint, sin, cos, pi, tau, Vector


a = Atelier(__file__, 14, 1471, 'Grass-covered return arch linking the castle bank to the bridge.')
r, pick, P = a.r, a.pick, a.p
sun = ['524157','8c6769','d8b080','fff5bd']
shade = ['212841','393553','72617c','ba9491','e6c5a5']
grass = ['454a2e','87783a','c7ad42','e9d270','fef1ad']
wall = ['504674','8c87bb','d3cce4','ffeddc','fffaf4']
roof = ['211a4a','342874','5149b2','7364db','acb1fc']
a.camera('wide',P(10,0,4.25),20,size=(1920,816))
a.camera('side',P(13,3.9,3.95),15.6,yaw=23,tilt=17)
a.camera('addition',P(13.0,4.3,3.08),9.86,yaw=17,tilt=11)
a.sky(20,['ffd29d','ffdbbf','ffe9e5','dfc0e7','9982d5','766bcb'],8.5,.48,'fff3e7',.52)
a.layer('High cirrus and rising cloud',.38)
for x,h,w,t in [(-2,4.7,5,2.2),(4,4.1,3,3.9),(10.8,4.8,2.3,2.8),(19,4.5,5,2.5)]:
    a.cloud(x,22,h,w,t,['b99eca','eecce0','fff2e9','ffffff'],32)
for i in range(46):
    x,d,h = P(r(-3,20),18,r(4.65,8.8))
    k = r(.4,3.4)
    a.leaf((x,d,h),(x+k,d,h+.2*k),r(.004,.028),pick(['fff7eb','efdcff','ffddeb']))

a.layer('Serpentine horizon',.48)
for i in range(24):
    x, y = r(-9,28), r(14,17)
    a.stone(P(x,y,r(3.8,4.59)), (r(1.4,4),1,r(.23,.75)),
            ['9189aa','c29698','f3c28d','ffcfa1'],rough=.18,power=.71)
a.layer('River | turquoise channels',.48)
a.sea(10,-7,1.08,45,20.6,['19365c','235580','2ca8b3','63d4d2','c7eff1'],
      ['d7fff0','79fffa','498ec5','78bdce'],930)
for x,y,sz in [(7.1,.3,1.55),(10.5,5.5,1.8),(14,1.2,1.8),(4,2.5,1.95),(9.2,2.4,1.1)]:
    for k in range(12):
        b = r(-.2,1.2)*pi
        rr = r(.52,1)*sz
        coords = [(x+rr*cos(t),y+rr*sin(t),1.101,(.009 if i in (1,2) else .001))
                  for i,t in enumerate([b,b+.19,b+.4,b+.66])]
        a.sweep(coords, pick(['fcffec','9cf9ff','cdffff']),4,2)

# Fluted folded mountains; each rib sweeps from its own heel to a different windward tip.
def fan(x,y,h,dx,dz,w,depth,pal):
    phase = r(0,tau)
    centers = []
    for k in range(15):
        t = k/14
        sz = max(.006,(1-t)**.58*(.93+.23*sin(pi*t)))
        centers.append((x+dx*(.58*t+.42*t*t)+.17*w*sin(t*tau), y+.42*sin(pi*t),
                        h+dz*t,sz))
    rings = []
    n = 23
    for j,(xx,yy,hh,sz) in enumerate(centers):
        ring = []
        for i in range(n):
            th = tau*i/n
            f = 1+.31*sin(th*5+phase+j*.045)+.154*cos(th*8+j*.215)
            u = w*sz*cos(th)*f
            z = hh + u*r(.12,.27)*dx/max(dz,.15)
            lum = .28 + j*.026 + .18*sin(3*th+phase) + .13*f - .13*cos(th) + r(-.085,.085)
            ring.append(a.b.vtx(P(xx+u,yy+depth*sz*sin(th)*f,z),ramp(pal,lum)))
        rings.append(ring)
    a.b.close(rings)
    for i in range(14):
        th = r(pi,2*pi)
        k0 = int(r(1,9))
        path = []
        for j in range(k0,15):
            xx,yy,hh,sz = centers[j]
            f = 1+.31*sin(th*5+phase+j*.045)+.154*cos(th*8+j*.215)
            u = w*sz*cos(th)*f
            path.append((*P(xx+u,yy+depth*sz*sin(th)*f-.012,hh+u*.19*dx/dz),max(.001,w*.005*sin(pi*(j-k0)/(14-k0)))))
        a.sweep(path,ramp(pal,r(.71,1)),n=4)
a.layer('Distant feather ridges',.72)
for i in range(8):
    fan(14.5+r(-.4,.5),14+r(0,.4),4.0,r(-.2,1.6),r(1.3,2.8),r(.2,.58),.5,
        ['ae8eb6','c9b5d9','ffe2cf','fff4d5'])
a.layer('Blue escarpment | enamel ridges',1.02)
spines = [(-6,3.3),(-4.9,4.2),(-4,5.7),(-2.35,5.82),(-1.15,6.3),(.17,6.4),
          (1.2,5.84),(2.3,5.59),(3.0,4.8),(3.85,3.74)]
for k,(offset,height) in enumerate(spines):
    fan(8.1+offset*.36,12.9+r(-.3,.8),3.05,offset*.69,height,r(.7,1.1),1,
        ['293855','333f68','425683','6989a7','899dc3','ded6e0'])
for i in range(35):
    t = r(-1,1)
    fan(8+t*2.76,10.7+r(-.55,.9),2.75,t*r(1.4,3.1),r(1.35,4.5)-abs(t)*.56,r(.25,.87),r(.32,.81),
        ['19334f','254a6a','395782','6397b2','bfccdf','fcdfdc'])
for i in range(24):
    fan(3+r(-1,2),r(5,9),r(1.5,2.1),r(-4,-1),r(1.05,3.4),r(.33,1),r(.3,1),
        ['1b2e4c','3e536a','467383','81bdc0','e7d7ca'])

def bank(x,y,z,w,d,sz,pal,lit=1):
    """Broken undercut bank and a patinated sun-catching meadow lip."""
    phase = r(0,tau)
    n = max(20,int(w*16))
    rim = [1 + .132*sin(i*tau/n*5+phase)+.083*cos(i*tau/n*9)+r(-.071,.07) for i in range(n)]
    rings = []
    for k,(s,h) in enumerate([(1.05,-1),(.88,-.64),(.93,-.33),(.97,-.04),(1,0),(.93,.053),(.62,.084),(.17,.1)]):
        row = []
        for i in range(n):
            t = tau*i/n
            q = rim[i]*s
            xx, yy = x+w*cos(t)*q, y+d*sin(t)*q
            zz = z+sz*h +.073*sin(t*5+phase)+.046*sin(t*12-phase)
            c = ramp(pal,.33+.3*sin(4*t+phase)+.22*h+r(-.05,.14))
            if k >= 4:
                c = ramp(grass,.13+lit*(.46+.18*cos(t*3)+r(-.25,.31)))
            row.append(a.b.vtx((xx,yy,zz), c))
        rings.append(row)
    a.b.close(rings)
    for i in range(int(80*w)):
        t, dist = r(0,tau), r(.14,.88)
        xx, yy = x+w*cos(t)*dist, y+d*sin(t)*dist
        zz = z+sz*.102+.023*sin(t*5+phase)
        length = r(.017,.154)
        a.leaf((xx,yy,zz),(xx+length,yy+.05,zz+.018),r(.002,.014),ramp(grass,r(.2,1)*lit))

a.layer('Sunlit garden shelves',1)
for args in [(11,11,1.79,5,1.45,1.45,shade,.88),(8.3,8.9,1.86,2.35,1.48,1.5,shade,1),
             (5.9,6.6,1.53,2.78,.83,1.05,shade,.73),(11.2,4.6,2.09,1.17,1.6,2,shade,1),
             (11.1,1.4,1.86,2.07,2.11,1.55,shade,1),(8.8,1.92,1.94,2.32,1.05,1.7,shade,1),
             (9.6,-1.54,1.54,2.83,1.71,2,shade,.76),(17.84,2.85,2.22,2.67,2,2.42,shade,.92),
             (18.4,.52,2.13,2.6,1.52,1.75,shade,.49),(17,-3.2,1.39,3.4,.95,1.58,shade,.53)]:
    bank(*args)
for i in range(68):
    k = pick([(5,1),(7,.4),(15,3.6),(13,-.6),(8,6.8),(2,-1),(12,8.4)])
    x,y = k[0]+r(-1,1),k[1]+r(-.63,.63)
    w = r(.06,.52)
    a.stone((x,y,1.08),(w,w*.8,w*r(.6,1.5)),shade,power=.65,rough=.28)
for x,y,z in [(8, .79,2),(8.75,.9,1.94),(7.34,1.42,1.94),(8.21,7.36,2),(12.6,.38,1.95)]:
    for j in range(22):
        dx=r(-.14,.14)
        a.sweep([(x+dx,y,z,.009),(x+dx,y-.13,z+.033,.012),(x+dx*1.16,y-.27,z-.21,.015),
                 (x+dx*1.33,y-.3,1.1,.009)],pick(['eafefb','acdfef','72bdce','fff9e4']),4,3)
    for j in range(23):
        a.stone((x+r(-.23,.23),y-.32+r(-.1,.1),1.11),(.07,.045,.047),
                ['70becb','d7f8ef','ffffef'],n=6,m=4)

def arch(x,y,z,w,height,depth,stone,crown,edge):
    # Closed masonry with a real opening and a segmented ring on the visible return.
    radius = .397*w
    rise = height*.68
    spring = z+height-rise-.13
    contour = [(x-.51*w,z),(x-.51*w,z+height),(x+.51*w,z+height),(x+.51*w,z),
               (x+radius,z)]
    for i in range(29):
        th = pi*i/28
        contour.append((x+radius*cos(th),spring+rise*sin(th)))
    contour.append((x-radius,z))
    a.solid(contour,y,depth,stone)
    a.solid([(x-w*.515,z+height-.04),(x-w*.515,z+height+.095),
             (x+w*.515,z+height+.095),(x+w*.515,z+height-.04)],y,depth+.045,crown)
    for j in range(19):
        u,v = (j+.05)*pi/19,(j+.96)*pi/19
        bow = [(x+(radius+k)*cos(t),spring+(rise+k)*sin(t))
               for k,t in [(.002,u),(.002,v),(.086,v),(.086,u)]]
        a.solid(bow,y-depth/2-.023,.05,tint(edge,r(.77,1.04)))
    for s in (-1,1):
        x0=x+s*w*.456
        a.vase((x0,y,z),[(0,.176*w),(.13,.15*w),(.18,.121*w),(.23,.116*w),
               (height-.3,.074*w),(height-.23,.097*w),(height-.15,.078*w)],stone,count=8)
    for i in range(92):
        xx = r(-.5,.5)*w+x
        zz = z+height+.092
        a.leaf((xx,y-depth*.48,zz),(xx+r(.004,.11),y-depth*.53,zz+r(.012,.083)),r(.003,.019),ramp(crown,r(.2,1)))

def spire(x,y,z,sz,small=False):
    a.vase((x,y,z),[(v*sz,u*sz) for v,u in [(0,.53),(.12,.57),(.18,.49),(1.44,.49),
           (1.52,.535),(1.61,.548),(1.67,.49),(1.75,.46),(2.17,.44),(2.21,.48)]],wall,28)
    for m in [.18,1.52,1.67,2.22]:
        a.vase((x,y,z+m*sz),[(0,.54*sz),(.052*sz,.552*sz)],roof if m > 1 else wall,28)
    a.vase((x,y,z+2.22*sz),[(0,.593*sz),(.12*sz,.54*sz),(.48*sz,.241*sz),
           (.74*sz,.122*sz),(1.09*sz,.017*sz)],roof,34)
    a.vase((x,y,z+3.29*sz),[(0,.04*sz),(.14*sz,.009*sz)],sun,12)
    if not small:
        for j in range(13):
            angle=tau*j/13
            xx,yy = x+.447*sz*cos(angle),y+.447*sz*sin(angle)
            a.vase((xx,yy,z+1.78*sz),[(0,.056*sz),(.27*sz,.047*sz),(.36*sz,.004*sz)],
                   ['282447','332e6f','6666a0'],9)
            p1=(x+.555*sz*cos(angle),y+.555*sz*sin(angle),z+2.307*sz)
            p2=(x+.239*sz*cos(angle),y+.239*sz*sin(angle),z+2.712*sz)
            a.sweep([(*p1,.014*sz),(*p2,.005*sz)],ramp(roof,r(.63,.91)),n=4)
        for i in range(78):
            th = r(pi,2*pi)
            h = r(.19,1.43)*sz
            xx,yy = x+.491*sz*cos(th),y+.491*sz*sin(th)
            a.leaf((xx,yy,z+h),(xx+.057*sz,yy-.002,z+h+.003),.006*sz,ramp(wall,r(.24,.84)))

a.layer('City at the root of the mountain',.61)
for i in range(47):
    x,y = r(7.3,9.53),r(8.2,9.95)
    sz = r(.034,.138)*(.8+.77*max(0,1-abs(x-8.38)*1.7))
    if i % 3 != 0: spire(x,y,1.91,sz,True)
a.layer('Viaduct | old spans and toothed masonry',.76)
for i in range(2):
    arch(11.77+i*1.67,4.35,1,1.67,1.59,.76,shade,grass,'c79c80')
a.layer('Addition | sunlit return span',.86,True)
arch(15.11,4.35,1,1.67,1.59,.76,shade,grass,'c79c80')
a.grasses(15.1,4.11,2.677,.77,.09,grass,150)
a.layer('Citadel | indigo and plaster',.66)
for x,y,z,h in [(17.5,2.24,2.31,1.49),(18.66,2.65,2.32,1.11),(16.04,3.06,2.36,.79),
                (16.23,2.32,2.34,.58),(19,1.53,2.2,.86),(18.07,1.24,2.17,.65)]:
    spire(x,y,z,h)
for i in range(4):
    arch(15.89+i*.75,1.61,2.1,.76,1.05,.46,wall,wall,'ffecd0')
for i in range(2):
    arch(17.16+i*1.36,.49,2.15,1.36,1.9,.53, wall, roof, 'f6dee0')
for j in range(15):
    x, y, z = 16.05-.026*j, .52-.106*j, 2.48-j*.079
    a.solid([(x-.41,z-.1),(x+.41,z-.1),(x+.41,z),(x-.41,z)],y,.16,wall)
a.layer('Cleft foreground | wind ribbons of granite',1.08)
for i in range(24):
    fan(r(-1,1.9),r(-5,-1),r(-2,-.7),r(1.3,4.2),r(2.2,4.2),r(.58,1.3),.79,
        ['17263c','203754','374960','61768a','989cac'])
for i in range(9):
    fan(-2.1+r(-.82,.34),r(-4,-1.4),r(4.8,6.7),r(3.2,5.4),r(3,5.2),r(.38,1),.95,
        ['291f36','45435a','846862','b79c85','e6c9a5'])
a.layer('Arboretum and singing leaves',1.04)
leaves = ['132b30','314747','586833','a3ae35','e9db4a']
a.sweep([(21,-2,1.4,.77),(19.9,-2.2,5.32,.58),(19.8,-2.1,7.6,.39),
         (18.25,-2.4,8.45,.24),(15.1,-2.13,9.41,.048)],shade,10,4)
for i in range(10):
    x,y,h = r(15.3,20.4),r(-3,-1),r(8.05,9.35)
    a.foliage(*P(x,y,h),r(.42,1.4),leaves,110,.63,-.42)
for i in range(25):
    x, y = r(18.16,20.6), r(-1.93,-.5)
    a.foliage(x,y,r(1.68,2.9),r(.27,.94),leaves,115)
for i in range(27):
    x, y = r(15.84,16.44), r(.6,1.5)
    a.foliage(x,y,r(2.18,2.51),r(.063,.264),['7c4334','d6752a','eabb2d','fff6a3'],46)
for i in range(84):
    x,y,z = P(r(.5,8),r(-6,-2),r(-.08,3.6))
    a.leaf((x,y,z),(x+r(.047,.23),y+.09,z+r(-.12,.22)),r(.014,.052),
           pick(['c47426','ce9445','f59a21','dbaa27','96aa32','d7d9ac']),lean=r(-.7,.7))

a.layer('Citadel | tracery, pilasters and the old hall',.57)
softwall=['2c3354','685a79','968fa8','cfc6c8','fff3db']
cerulean=['172040','243669','414f89','6878b5','b9c9ea']
# The lower return is a square hall beneath the slender, round watch tower.
def hall(x,y,z,w,height,depth,pitch):
    a.solid([(x-w*.5,z),(x+w*.5,z),(x+w*.5,z+height),(x-w*.5,z+height)],y,depth,softwall)
    eave=z+height
    a.solid([(x-.57*w,eave-.045),(x+.57*w,eave-.045),(x+.55*w,eave+.09),
             (x+.19*w,eave+pitch),(x-.19*w,eave+pitch),(x-.55*w,eave+.09)],y,depth+.19,cerulean)
    front=y-depth*.5-.024
    for edge in [eave-.12,eave-.068,z+.12]:
        a.sweep([(x-w*.51,front,edge,.031),(x+w*.51,front,edge,.031)],softwall,8)
    for k in range(5):
        xx=x+w*(-.393+.197*k)
        high=eave-.21
        low=z+.26
        half=w*.053
        a.solid([(xx-half,low),(xx+half,low),(xx+half,high-.092),(xx,high),(xx-half,high-.092)],
                front,.031,['1d283f','2b3c61','404679'])
        for s in (-1,1):
            a.sweep([(xx+s*half,front-.019,low,.012),(xx+s*half,front-.019,high-.092,.012),
                     (xx,front-.019,high,.008)],sun,6)
        a.sweep([(xx,front-.019,low,.007),(xx,front-.019,high-.037,.006)],wall,5)
        a.sweep([(xx-.01,front-.111,eave+.053,.008),(x+(xx-x)*.42,front-.111,eave+pitch-.022,.005)],
                ramp(cerulean,.73),5)
hall(17.16,1.42,2.35,1.59,2.16,.9,.46)
hall(18.81,.86,2.19,1.41,1.41,.75,.59)
hall(16.6,2.73,2.4,1.21,1.28,1.13,.37)
# The main tower's stone buttresses extend past its shaded band, its windows
# read as a group at distance rather than repeated flat painted rectangles.
for j in range(12):
    phi=pi+j*pi/11
    x=17.5+.732*cos(phi)
    y=2.24+.732*sin(phi)
    if j%3==1:
        a.vase((x,y,2.37),[(0,.13),(.25,.113),(1.03,.074),(1.75,.063),(1.91,.1),(2,.037)],softwall,9)
    if j%3==2:
        a.vase((x,y,3.32),[(0,.05),(.61,.055),(.79,.004)],cerulean,8)
# Blue slate scales, staggered by row. Copper crest catches the eastern light.
for j in range(9):
    t=j/9
    z=2.31+(2.34+.365*t)*1.49
    radius=(.54-.302*t)*1.49
    for i in range(22):
        phi=pi+(i+.25*(j%2))*pi/22
        x,y=17.5+radius*cos(phi),2.24+radius*sin(phi)
        c=ramp(cerulean,r(.34,.96))
        a.leaf((x,y-.002,z),(x-.044*cos(phi),y-.056*sin(phi),z+.063),.027,c)
# Weathered debris, weeds and visible wedge stones articulate each spring.
def bridge_dress(x,y,z,w,h,depth,extra):
    a.layer('Added arch | undercroft' if extra else 'Old arch | undercroft',.97,extra)
    spring=z+h-.68*h-.13
    for j in range(19):
        angle=(j+.5)*pi/19
        xx=x+.398*w*cos(angle)
        zz=spring+h*.68*sin(angle)
        a.sweep([(xx,y-depth*.5-.019,zz,.015),(xx,y+depth*.5,zz,.015)],
                ['25273e','4c4151','835e55'],5)
    for s in (-1,1):
        px=x+s*w*.46
        for layer in range(6):
            a.vase((px,y,z+.144*layer),[(0,.156),(.02,.154)],shade,9)
        for k in range(8):
            q=r(-.14,.16)
            a.stone((px+q,y-.34+r(-.17,.04),1.121),(r(.041,.14),.115,r(.071,.21)),
                    ['203344','4c4c5e','8b7975'],rough=.25,n=7,m=5,power=.64)
        for j in range(11):
            d=r(-.21,.21)
            a.sweep([(px+d,y-.404,z+h+.087,.011),(px+d+.017,y-.461,z+h-.054,.013),
                     (px+d+.04,y-.467,z+h-r(.14,.36),.002)],
                    ['474330','9b8732','bfb04b'],5,2)
    for j in range(8):
        xx=x+w*(-.47+j*.134)
        a.solid([(xx-.099,z+h-.056),(xx+.099,z+h-.056),
                 (xx+.099,z+h+.008),(xx-.099,z+h+.008)],y-.412,.017,ramp(shade,r(.44,.81)))
for j in range(3):
    bridge_dress(11.77+j*1.67,4.35,1,1.67,1.59,.76,j==2)
a.layer('Plunge pools | pale ribbons and white spray',.68)
for x,y,z in [(8,.79,2),(8.75,.9,1.94),(7.34,1.42,1.94),(8.21,7.36,2),(12.6,.38,1.95)]:
    for j in range(73):
        xx=x+r(-.28,.28)
        yy=y-.45+r(-.49,.27)
        w=r(.006,.056)
        a.stone((xx,yy,1.122+r(.002,.073)),(w*1.62,w,w*.65),['4c98a4','94d7da','fffbed'],n=6,m=3)
    for j in range(19):
        k=r(-.3,.3)
        a.sweep([(x+k,y-.35,1.122,.003),(x+k*1.41,y-.54,1.122+r(.07,.21),.008),
                 (x+k*1.57,y-.81,1.128,.001)],pick(['e4fffa','93dae2','6eafc8']),4,3)
    for j in range(18):
        k=r(-.18,.18)
        a.sweep([(x+k,y+.55,z+.147,.021),(x+k*1.14,y+.14,z+.159,.018),
                 (x+k,y-.13,z+.081,.019),(x+k*.87,y-.19,z-.22,.012),
                 (x+k*1.11,y-.37,1.158,.011)],
                pick(['9dd8db','ebfffc','78b8c7','57afbe']),5,4)


# Return to the plinths after blocking in the valley. Eroded ledges,
# broken brush lines and trailing plants keep the banks from reading as discs.
a.layer('Stonework | broken shale returns and seagrass',1.08)
for x,y,z,w,d in [(8.3,8.9,1.86,2.35,1.48),(5.9,6.6,1.53,2.78,.83),
                  (11.2,4.6,2.09,1.17,1.6),(11.1,1.4,1.86,2.07,2.11),
                  (8.8,1.92,1.94,2.32,1.05),(9.6,-1.54,1.54,2.83,1.71),
                  (17.84,2.85,2.22,2.67,2),(18.4,.52,2.13,2.6,1.52),
                  (17,-3.2,1.39,3.4,.95),(11,11,1.79,5,1.45)]:
    for j in range(int(w*13)):
        th=pi+r(-.32,3.37)
        xx=x+w*cos(th)*1.021
        yy=y+d*sin(th)*1.016
        if 14.47<xx<15.81 and yy>2: continue
        if 7.07<xx<8.83 and .6<yy<1.26: continue
        h=r(.18,.6)
        p=['172941','303446','48435a','866e71','c5a292']
        if cos(th)<-.33: p=['223043','4e5263','795f5e','b99077','d8bd96']
        a.stone((xx,yy,z-h*.95),(r(.12,.49),r(.12,.33),h),p,rough=.29,power=.62,
                slope=r(-.37,.15),skew=.29,n=8,m=6)
        if j%4==0:
            a.foliage(xx,yy,z,r(.074,.181),['464128','7e812e','b39d31','f0d567'],26,.67)
        if j%5==2:
            a.grasses(xx,yy,z,.16,.13,grass,23,.61)
        for k in range(5):
            a.leaf((xx+r(-.11,.11),yy-.055,z+.036),
                   (xx+r(.04,.21),yy-.06,z+r(.057,.16)),
                   .011,ramp(grass,r(.3,.9)))
    for j in range(int(3*w)):
        xx,yy=x+r(-.54,.56)*w,y+r(-.53,.37)*d
        a.stone((xx,yy,z+.15),(r(.047,.16),.084,r(.047,.18)),shade,
                slope=.3,rough=.19,power=.54,n=8,m=4)
        a.foliage(xx,yy,z+.17,r(.081,.19),['4f5927','8e8630','d6c542','fff3a2'],25,.61)
# Shadows at the lip of the river. Interlocking washes are real tapered
# meshes just above the water, not a source photograph or screen overlay.
a.layer('Water | curling reflections and foam',.82)
for x,y,z,w in [(12.78,3.48,1.11,.38),(14.24,3.48,1.11,.37),(15.81,3.4,1.11,.33),
               (7.24,.85,1.11,.36),(8.63,.2,1.11,.32),(4.16,2.14,1.11,.69),
               (14.12,-.6,1.11,.57),(6.36,-1,1.11,.77),(17.27,-1.56,1.11,.44)]:
    for j in range(43):
        xx,yy=x+r(-w,w),y+r(-1.23,.3)
        a.leaf((xx,yy,z),(xx+r(.034,.34),yy+r(-.06,.09),z+.002),
               r(.003,.017),pick(['374b64','357784','96cfce','83bebb','257a83','36afb4']))
# Variable bank across the central channel, opening to the large span.
a.layer('Return walls | channel and landing',.84)
for k in range(9):
    x=15.72+k*.134
    z=1.12+k*.151
    a.stone((x,-.61+.126*k,1.12),(.24,.48,.17+.138*k),
            ['19293c','454154','79616b','aa8573'],rough=.17,power=.61,skew=.08)
for j in range(76):
    x,y=r(10.87,14.26),r(3.9,4.66)
    a.leaf((x,y,2.696),(x+r(.04,.19),y-.021,2.702+r(.011,.049)),
           .009,ramp(grass,r(.46,1)))
for j in range(24):
    t=r(0,1)
    x,y=13.52+r(-.66,.92),9.14+r(-.59,.37)
    a.foliage(x,y,2+r(-.03,.12),r(.086,.34),['643a35','a56430','c08833','f3bd52'],30,.67)
# Scale the distant city with gables and belfries beneath the high needles.
a.layer('Distant roofs | clusters and shadow courts',.43)
for i in range(87):
    x,y,z=r(7.19,9.56),r(7.95,9.24),1.953
    h,w=r(.072,.29),r(.024,.094)
    a.solid([(x-w,z),(x+w,z),(x+w,z+h),(x,z+h+w),(x-w,z+h)],y,w*1.61,
            ['565076','8984a7','d4bbcc','eed7c4'])
    a.solid([(x-w*1.18,z+h),(x,z+h+w*1.2),(x+w*1.18,z+h)],y,w*1.91,
            ['4f4578','5c5c99','9b96d4'])
# Crooked, layered boughs cut the negative space over the citadel.
a.layer('Frame | mossy boughs and gilt flecks',1.21)
bark=['162525','2b302e','473d31','866039']
tree=['10262a','224037','52622f','95933c','c6bf5d']
for i in range(23):
    x,y,z=r(14.53,20.46),r(-3.1,-1.9),r(7.43,9.33)
    if x<16 and z<8.27: continue
    a.sweep([(20.62,-2.8,7.29,.124),(18.93,-2.35,7.87,.079),
             (x+.64,y-.03,z-.17,.034),(x,y,z,.005)],bark,7,3)
    a.foliage(x,y,z,r(.27,.73),tree,108,.62,-.53)
for i in range(38):
    x,y,z=r(18.7,20.71),r(-3,-1.63),r(.09,4.47)
    a.foliage(x,y,z,r(.28,.73),tree,105,.81,-.52)
for i in range(23):
    x,y,z=r(15.89,16.89),r(-1.33,-.12),r(1.28,2.11)
    a.foliage(x,y,z,r(.1,.36),['2c3421','5e6928','abc03d','ebdf69'],47,.78,-.3)
# Patches of shade under rock and limb are part of the vertex pigments.
for layer in a.layers:
    if layer.name.startswith(('Distant air','High cirrus','Serpentine','Distant feather','Distant roofs')):
        continue
    for i,(x,y,z) in enumerate(layer.v):
        u=clamp((3.74-x-.052*y)/3.2)
        v=clamp((x-17.1-.16*y)/3.45)
        d=clamp((-y-1.54)/3.86)
        shade_strength=max(u*.76,v*.86,d*.73)
        c=layer.c[i]
        if layer.name.startswith('Blue escarpment'):
            value=.76+.17*clamp((z-1.5)/4)+.081*sin(9.41*x+z*2.7)
            c=mix(tint(c,value),'35557e',.15)
        if layer.name.startswith('Citadel'):
            shade_strength=max(shade_strength,.21*clamp((x-15.93)/3.58))
        if layer.name.startswith('Sunlit garden') and z>1.33:
            c=mix(c,'826e39',.07+.13*clamp(sin(x*3.1+y*.91)))
        if layer.name.startswith('River'):
            c=mix(c,'15425c',.28*clamp((x-11)/4))
        if shade_strength:
            c=mix(c,'142338',shade_strength*.84)
        layer.c[i]=c

a.contact = .47
a.finish()
