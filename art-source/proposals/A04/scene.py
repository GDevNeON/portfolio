"""A04 • Afternoon, in the salt wind. Two moorings and one seated cat."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'A01'))
from atelier import Atelier, catmull, clamp, col, mix, ramp, tint, sin, cos, pi, tau, Vector


a=Atelier(__file__, 6, 42135, 'Shallow wave-arches in the coping and paired mooring posts.')
r,pick,P=a.r,a.pick,a.p
a.camera('wide',P(8,0,4.5),16,size=(1600,900))
a.camera('side',P(10.48,.2,4.13),15.14,yaw=0,tilt=7.04)
a.camera('addition',P(8,.1,2.64),6.45,yaw=0,tilt=8.5)
a.sky(16,['53b5e2','3695ce','297bb4','1e6094','104a81','103b70'],9,.59,'549bcd',.11)
a.layer('Scudding cirrus',.2)
for j in range(42):
    x,y,z=P(r(9.1,19),24,r(6.83,7.65))
    width=r(.26,3.35)
    a.leaf((x,y,z),(x+width,y,z+r(.062,.23)*width),r(.004,.023),
           pick(['90b4d0','9cbdd8','6699bc','5487af']))
for x,h,w in [(2.9,2.49,1.56),(4.5,2.64,.67),(11.5,2.81,.86),(13.5,2.35,2.04),(15,2.46,.67)]:
    a.cloud(x,19,h,w,.64,['448dc1','6fa7d4','c2dff0','fbffff'],11)
# Cumulus is a sculpted diagonal stack, not a sky bitmap. Silver windward
# rim, blue core and stepped glazes keep the lit side legible at distance.
a.layer('Cumulus | leeward core',.59)
for x,h,w,t in [(7.7,2.46,3.9,1.15),(8.14,2.84,2.59,2.13),
                (8.43,3.78,1.94,2.07),(8.61,5.25,1.43,1.55),(8.22,5.93,.99,.96)]:
    a.cloud(x,16.15,h,w,t,['23558c','316c9e','4887b7','82b2d3','f4fbff'],29,lean=.36)
a.layer('Cumulus | bright ascending rim',.71)
for x,h,w,t in [(6.25,2.93,1.7,1.12),(6.63,3.57,1.45,1.98),(7.44,4.74,1.22,1.94),
                (8.16,5.94,.83,1.27),(8.35,6.74,.63,.46),(5.27,2.66,.87,.45),
                (8,2.53,.97,.61),(9.63,2.49,.86,.45),(10.24,3.82,.46,.41)]:
    a.cloud(x,14.68,h,w,t,['6592bb','84add0','c4deef','edfafb','ffffff'],21,lean=.32)
for i in range(73):
    h=r(2.82,6.99)
    x=5.12+(h-2.82)*.69+r(.1,1.2)
    y=13.72+r(-.43,.64)
    k=r(.068,.43)
    a.stone(P(x,y,h),(k,k*.69,k*r(.74,1.68)),['bfd5e9','dcecf6','f9ffff','ffffff'],
            rough=.27,n=11,m=7,skew=.31,slope=.36)
for j in range(780):
    h=r(2.65,7.18)
    xv=(h-2.65)*.65
    x=5.16+xv+r(-.35,1.99)*(1.64-.15*xv)
    if h>6.2 and x>9.21: continue
    xx, yy, zz = P(x,r(12.6,13.76),h)
    length=r(.017,.32)
    lit=clamp(.94-(x-5.47-xv)*.34+r(-.21,.23))
    c=ramp(['447baa','6c9fc5','a2c9e1','e7f6fb','ffffff'],lit)
    a.leaf((xx,yy,zz),(xx+length,yy,zz+length*r(.35,1.47)),length*r(.042,.22),c,
           mix(c,'ffffff',.14),lean=r(-.55,.55))
for i in range(9):
    x,y,z=P(r(9.63,11.07),11.57,r(4.16,4.33))
    a.leaf((x,y,z),(x+r(1.2,3.6),y,z+r(.13,.24)),r(.002,.012),'eaffff')
a.layer('Terns over the pass',.17)
a.birds(6.13,8.2,5.35,7,.56,.086,'f9ffff')
a.birds(9.95,9.1,5.39,13,.64,.078,'faffff')

a.layer('Sea | horizontal azure',.26)
a.sea(8,-5.35,.515,47,22.16,['46ceec','42c4e9','3ea9de','2b89bd','1b5a91'],
      ['a2f5ff','e5ffff','359fd7'],920,ripple=.005)
for j in range(22):
    x,y,z=r(-2,17),r(3.1,10.6),.53
    length=r(.34,1.28)
    a.sweep([(x,y,z,.001),(x+length*.34,y+.25,z,.009),(x+length*.69,y+.22,z,.006),
             (x+length,y+.36,z,.001)],pick(['bbf2fb','d5f7ff','91deee']),4,2)
a.layer('Quay | cool, worn paving',.66)
porcelain=['6a6371','9a918b','d3c5ac','f2e5cb','fff3da']
brass=['594437','957247','c59154','fcd785']
blue=['284363','38546c','64839a','a4acac']
# Tide basin: the straight bench wraps around a cove on the east.
# A sideward camera truck exposes the turn without rolling the horizon.
def setback(x):
    q=max(0,x-9.84)
    return -1.72*(1-cos(min(pi, q*.679)))+.29*max(0,q-4.62)
for i in range(46):
    x=-10.13+i*.79
    rise=(setback(x+.395)-setback(x-.395))/.79
    bias=(setback(x+.395)+setback(x-.395))*.5-x*rise
    # Bed joints sit just behind the carved margins. No slivers of sea
    # show through the narrow vertical seams when the camera moves.
    a.solid([(x-.403,.27),(x+.403,.27),(x+.403,1.214),(x-.403,1.214)],
            bias+.284,.986,['101d32','203048','26354f','39495c'],slope=rise)
    a.solid([(x-.406,1.199),(x+.406,1.199),(x+.406,1.333),(x-.406,1.333)],
            bias+.237,1.197,['504958','74736e','978d7b'],slope=rise)
    for k in range(5):
        top=1.206-.181*k
        p=[tint(c,r(.79,1.02)-.053*k) for c in blue]
        a.solid([(x-.393,top-.181),(x+.393,top-.181),(x+.393,top-.015),
                 (x+.373,top),(x-.378,top),(x-.393,top-.015)],
                 bias+.251,.985,p,slope=rise)
    top=1.34+r(-.002,.003)
    a.solid([(x-.394,1.197),(x+.394,1.197),(x+.394,top-.012),
             (x+.383,top),(x-.38,top),(x-.394,top-.01)],bias+.21,1.19,
            [tint(c,r(.89,1.046)) for c in porcelain],slope=rise)
    a.solid([(x-.394,1.138),(x+.394,1.138),(x+.394,1.19),(x-.394,1.19)],
            bias-.268,.062,['203249','364860','68839b'],slope=rise)
    if x>9.61:
        a.solid([(x-.397,.34),(x+.397,.34),(x+.397,.675),(x-.397,.675)],
                 bias-.123,.63,['0b304d','154064','2b6a83','3e8e9e'],slope=rise)
        for j in range(18):
            u=x+r(-.39,.39)
            y=bias+u*rise-.45
            zz=r(.524,.652)
            a.leaf((u,y,zz),(u+r(.012,.058),y-.004,zz+r(-.043,.005)),
                   r(.002,.011),pick(['234461','1b4360','35748a','578f96']))
    if i%3==2:
        a.solid([(x-.073,.34),(x+.073,.34),(x+.065,1.103),(x-.065,1.103)],
                bias-.229,.29,['162946','284467','5f8290','7f968f'],slope=rise)
# A shallow road steps down at the eastern water gate, exposing the base.
a.solid([(-24,0),(10.07,0),(10.07,.961),(-24,.961)],-10.79,21.254,
        ['101e34','172d48','1b3555','233d61'])
for j in range(5):
    x=10.07+j*.241
    z=.961-j*.102
    a.solid([(x,.11),(x+.246,.11),(x+.246,z-.018),(x+.231,z),(x,z)],-6.26,12.13,
            ['142f48','34536b','677888','989b94'])
    # Staggered risers and slender dark seams in the direction of the tide.
    for k in range(8):
        yy=-.61-k*1.43-.43*(j%2)
        a.solid([(x,z-.013),(x+.24,z-.013),(x+.24,z+.004),(x,z+.004)],
                yy,.019,'3a536a')
    a.solid([(x+.209,z-.04),(x+.243,z-.04),(x+.243,z-.017),(x+.209,z+.001)],
            -6.27,12.1,['30465c','5e6c7a','b0ab9a'])
# Broad hard-edged shadow on the seafront walk.
for i in range(49):
    xx=-3.975+i*.29
    d=-1.49-1.1*sin((xx-7)*.6)-.068*sin(xx*2)
    a.solid([(xx-.147,.954),(xx+.147,.954),(xx+.147,.968),(xx-.147,.968)],
            (d-.29)/2,max(.06,-d-.27),mix('bfb0a1','3c5269',.16+.2*cos(xx*1.02)))
for i in range(610):
    x,y=r(-1,10.1),r(-8.2,-.39)
    a.leaf((x,y,.969),(x+r(.01,.43),y+r(-.045,.04),.969),r(.001,.007),
           pick(['1d324b','223d57','35526b','3c5871']))
# Scumbled sea-green seams, salt and a few waterline ripples pick out
# the curved return. The lower stone courses extend below the tide.
a.layer('Inlet | waterline, salt and evening reflections',.41)
a.sea(16,-14,.512,12,8.9,['0d3a59','10486c','1d6381','2b7894','3fbbd1'],
       ['367e94','bedcde','61c6cf'],270,ripple=.008)
for i in range(250):
    x=r(11.23,18.24)
    y=setback(x)-r(.49,1.33)
    z=.534
    k=r(.023,.34)
    a.leaf((x,y,z),(x+k,min(y+.023,setback(x+k)-.52),z),
           r(.002,.008),pick(['17627c','0c5674','257697','2e8caa','55bbcc','f2ffff']))
for i in range(74):
    x=r(11.24,17.7)
    t=r(.046,.28)
    a.sweep([(x,setback(x)-.508,.541,.001),(x+t,setback(x+t)-.514,.537,r(.006,.012)),
             (x+t*2,setback(x+t*2)-.507,.534,.001)],pick(['97dedf','d3f4ef','72bccb']),4,2)

a.layer('Moorings | turned limestone',.76)
for x in (6.88,9.12):
    a.vase((x,.25,1.336),[(0,.115),(.038,.118),(.062,.089),(.091,.084),(.45,.072),
           (.491,.079),(.516,.086),(.541,.083),(.557,.072)],porcelain,32)
    a.vase((x,.25,1.336),[(.462,.079),(.484,.082)],blue,32)
    a.vase((x,.25,1.336),[(.02,.119),(.028,.12)],brass,32)
    a.stone((x+.19,.19,1.345),(.25,.071,.002),['8e7b69','806f69','aca298'],n=16,m=4)
a.layer('Addition | wave arches and marine carving',.52,True)
for i in range(7):
    x=6.815+.395*i
    for s in (-1,1):
        pts=[]
        for k in range(17):
            t=k/16
            u=x+s*(.166*(1-t)+.052*sin(pi*t))
            zz=1.216+.091*sin(t*pi*.86)
            pts.append((u,-.392,zz,.0065))
        a.sweep(pts,brass,6)
        a.sweep([(u,v+.004,w-.011,.005) for u,v,w,q in pts],blue,5)
    a.stone((x,-.397,1.25),(.017,.008,.036),brass,n=11,m=6)
for x in (6.88,9.12):
    for j in range(7):
        th=tau*j/7
        coords=[]
        for k in range(14):
            t=k/13
            phi=th+.91*t
            z=1.459+.226*sin(pi*t)**.78
            coords.append((x+.084*cos(phi),.25+.084*sin(phi),z,.009))
        a.sweep(coords,blue,6)
        a.sweep([(xx,yy,zz+.02,.005) for xx,yy,zz,w in coords],brass,5)
    for z in (1.444,1.744):
        a.vase((x,.25,z),[(0,.086),(.019,.086)],brass,28)

a.layer('Sentinel | ink cat, upright ears',.42)
pelt=['101522','161b24','252730','4b4847','837063']
x,y,z=8,.055,1.346
a.stone((x+.034,y-.05,z),(.184,.095,.004),'776958',n=20,m=4)
a.stone((x-.028,y,z+.105),(.099,.089,.111),pelt,rough=.035,n=24,m=13,skew=.11)
a.stone((x-.001,y+.007,z+.187),(.079,.063,.147),pelt,rough=.029,n=23,m=15,skew=.15)
a.stone((x+.027,y+.014,z+.319),(.069,.063,.069),pelt,rough=.025,n=24,m=13)
for s in (-1,1):
    u=x+.027+s*.043
    a.solid([(u-.026,z+.35),(u+.026,z+.35),(u+s*.017,z+.424)],y+.01,.037,pelt)
    a.stone((x+.031+s*.039,y+.054,z+.021),(.027,.042,.023),pelt,n=13,m=6)
a.sweep([(x-.042,y-.046,z+.047,.027),(x+.077,y-.042,z+.021,.022),
         (x+.14,y-.057,z+.042,.019),(x+.182,y-.05,z+.121,.018),
         (x+.209,y-.051,z+.134,.015),(x+.243,y-.056,z+.116,.007)],pelt,10,5)
# Streaming wisps break the long mass into sunward billows and a cool core.
a.layer('Cumulus | broken silver edges',.57)
for x,h,s in [(6.1,3.24,.58),(7.14,4.32,.52),(6.92,5.31,.43),
              (8.12,6.59,.62),(8.62,6.81,.42),(8.73,5.88,.37),
              (9.32,5.33,.26),(9.72,4.93,.21),(9.64,3.61,.17)]:
    for i in range(19):
        u=x+r(-.76,.83)*s
        v=h+r(-.63,.68)*s
        k=s*r(.087,.49)
        p=['8bb6d6','b5d5e8','f1f9fb','ffffff','ffffff']
        if x>8.61: p=['588abb','7ea8ca','b5d2e3','ffffff']
        a.stone(P(u,r(12.46,12.81),v),(k,k*.89,k*1.15),p,rough=.21,
                n=11,m=6,slope=.37,skew=.24)
    for j in range(42):
        q=r(0,tau)
        u,v=x+s*.89*cos(q),h+s*.81*sin(q)
        k=s*r(.011,.16)
        xx,yy,zz=P(u,r(12.09,12.39),v)
        a.leaf((xx,yy,zz),(xx+k,yy+.014,zz+k*r(.21,1.53)),k*r(.03,.28),
               pick(['87acc7','aac7df','d4e7f3','f1fdff','ffffff']))
for layer in a.layers:
    if layer.name.startswith(('Cumulus','Scudding')):
        for i,(x,y,z) in enumerate(layer.v):
            h=y*.10453+z*.99452
            t=clamp((h-2.2)/4.81)
            # Fold the summit left, as in the central vertical composition.
            layer.v[i]=(x-.68*t+.06*sin(5*h),y,z+.144)
            c=layer.c[i]
            if layer.name.startswith('Scudding') and h<3.55:
                c=mix(c,'467da7',.28)
            if layer.name.startswith('Cumulus | leeward'):
                c=mix(c,'275687',.22+.24*clamp((x-7.84)*.5))
            layer.c[i]=c
# Shorten only broad, isolated lower plumes. Keep the thin, long
# streamers against the blue. A folded leaf is eight triangular faces;
# stone and cloud cells use quad rings and are left intact.
for layer in a.layers:
    if not layer.name.startswith('Cumulus'):
        continue
    tips=sorted({j for f in layer.f if len(f)==3 for j in f})
    for k in range(0,len(tips),6):
        group=tips[k:k+6]
        if len(group)!=6: continue
        x,y,z=layer.v[group[0]]
        h=.10453*y+.99452*z
        if x>6.56 or h>5.16: continue
        span=max(layer.v[j][0] for j in group)-min(layer.v[j][0] for j in group)
        if span<.13: continue
        u,v,w=layer.v[group[1]]
        for j in group:
            xx,yy,zz=layer.v[j]
            # Anchor the clipped streamer on its cloudward end.
            layer.v[j]=(u+(xx-u)*.69,yy,w+(zz-w)*.36)
            layer.c[j]=mix(layer.c[j],'598fbd',.19)
a.contact=.245
a.finish()
