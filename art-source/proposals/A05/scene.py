"""A05 • The guide. A sweeping jaw, pearlescent throat and suspended basalt."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'A01'))
from atelier import Atelier, catmull, clamp, col, mix, ramp, tint, sin, cos, pi, tau, Vector


a=Atelier(__file__, 10, 5312, 'Mossy floating outcrop isolated beyond the right tail tip.')
r,pick,P=a.r,a.pick,a.p
a.camera('wide',P(10,0,4.25),20,size=(1920,816))
a.camera('side',P(9.42,.1,4.28),16.34,yaw=18,tilt=6.58)
a.camera('addition',P(13.04,1,4.84),11.52,yaw=-3,tilt=9.2)
a.sky(20,['7e9abc','a4bdd4','abcde3','80b1dc','71a0ca','5784b0'],8.5,.47,'d2edfc',.42)
a.layer('White canyon | morning cloud',.55)
for x,h,s,t in [(-.64,4.3,3.6,3.7),(2.5,3.4,2.4,1.7),(4,3.2,2,1),
               (9.2,2.8,5.6,1.32),(13.47,2.91,3.21,1.93),(16.98,3.81,2.94,3.68),
               (19.2,6.17,3.43,2.17),(12.6,9.04,4.4,.58),(5.14,8.94,4.43,.39)]:
    a.cloud(x,18,h,s,t,['7996b2','a2b8cb','d8e0e5','eff5f8','fffef3'],26)
a.layer('Gorge | fir-blue distant folds',.69)
for i in range(28):
    x,y=r(-9,31),r(10,14.38)
    height = r(1.21,2.62)
    palette = ['677f9a','7e9baf','a7b8c0','becac8','dee7dc']
    a.stone(P(x,y,1.41),(r(.66,1.81),1.14,height),palette,rough=.23,power=.54,
            skew=r(-.27,.36),slope=r(-.38,.19),n=17,m=13)
moss=['1c3b30','3e622d','7aa32d','a7d539','e2f451']
rock=['202235','353441','554f4a','958366','c9b58e','f7e9be']
def crag(x,y,z,w,h,lean,pal,greens,density):
    # An eroded basalt throat thickens below a broken cap.
    rings=[]
    phase=r(-pi,pi)
    count=27
    for j,(f,k) in enumerate([(0,1.01),(.12,.91),(.25,.77),(.31,.81),(.46,.57),(.57,.59),
                              (.72,.54),(.82,.47),(.9,.396),(.96,.307),(1,.22),(1.086,.021)]):
        row=[]
        for i in range(count):
            ang=tau*i/count
            rr=k*w*(1+.16*sin(ang*3+phase+j*.14)+.11*sin(ang*8+phase)+r(-.069,.074))
            bend=sin(x*2.69+y*.19)
            rr*=1+.17*cos(f*9.37+x*3.1)+.13*bend*sin(5*ang)
            co=(x+rr*cos(ang)+f*lean+bend*w*.32*sin(f*pi),y+.83*rr*sin(ang),
                z+h*(f+(.016+.061*f)*cos(ang*3+f)+.022*sin(ang*6+.19*j)))
            c=ramp(pal,.5-.28*cos(ang)+.16*sin(ang*6+phase)+.17*(f-.51)+r(-.093,.087))
            if j>=9:
                green=ramp(greens,.34+.27*f-.21*cos(ang)+r(-.16,.18))
                c=mix(c,green,clamp(.22+.42*bend+.59*sin(ang*3.51+f)+.31*(j-9)))
            row.append(a.b.vtx(co,c))
        rings.append(row)
    a.b.close(rings)
    for j in range(3+density//4):
        k=r(0,tau)
        xx=x+lean+w*cos(k)*.21
        yy=y+w*sin(k)*.21
        zz=z+h+r(-.19,.021)
        a.stone((xx,yy,zz),(w*.076,w*.063,w*.052),greens,n=8,m=5,rough=.29)
        if j%3==1:
            a.grasses(xx,yy,zz,w*.13,w*.082,greens,12,-.18)
a.layer('Stacks | lime crests',.92)
for x,y,z,w,h,k in [(4.9,7,-.31,1.82,3.48,-.2),(10.1,8,-.57,2.35,3.38,.66),
                 (12.05,9,-.36,1.19,2.12,-.35),(15.4,6,-.71,1.39,3.35,-.57),
                 (8.12,8,-.31,.77,1.83,.29)]:
    crag(x,y,z,w,h,k,['2d3d52','435468','667182','8e9295','bfc3b0'],
         ['314b47','5a7e50','85a55a','abc368'],17)
a.layer('Mountain brook | teal glaze',.55)
a.sea(10,-6,.26,39,13,['244150','28737b','318894','82cdcd','bdede0'],
      ['d5f8e4','99e0cf','469f88','6895a9'],560)
for i in range(115):
    x,y = r(3.79,15.2),r(-2.34,4.1)
    if 7<x<12 and r(0,1)<.81: continue
    w=r(.041,.49)
    a.stone((x,y,.27),(w,.67*w,r(.38,1)*w),rock,rough=.27,power=.68,n=10,m=7)
a.layer('Olivine foothills | flanking rock',1.15)
for x,y,z,w,h,lean in [(-.56,-2.7,-.3,2.13,7.48,.34),(1.51,-.61,-.5,1.69,3.8,.48),
                 (16.16,-.11,-.38,1.46,3.16,-.66),(18.71,-1,-.56,2.29,6.15,1.86),
                 (19.27,-2.59,.16,2.64,9.72,1.03),(6.2,1.53,-.18,1.07,2.15,.07),
                 (13.72,.61,-.39,.95,1.76,.65)]:
    crag(x,y,z,w,h,lean,rock,moss,29)
for s in (-1,1):
    for i in range(55):
        u = r(.04,1.12)
        h = (u**2)*(2.73 if s<0 else 4.93)
        x = 10+s*(4.69+5.88*u)
        y = r(-5.36,-1.3)
        z=.86+.081*(-y)+h
        w = r(.29,1.16)
        a.stone((x,y,z-.66),(w,1.02,w*1.57),rock,rough=.27,power=.69,skew=s*.49)
        a.foliage(x,y,z+.03,r(.24,.63),moss,46,.65,-.39)
        a.grasses(x,y-.21,z+.12,.39,r(.17,.61),moss,37,-.43)
for i in range(31):
    x,y=r(-.5,20.5),r(-6.43,-4.38)
    if 7.34<x<12.19: continue
    a.foliage(x,y,1.08+.37*sin(x*.74),r(.39,.88),moss,125,.61,-.51)
for i in range(19):
    x,y=r(3.11,6.13),r(-2.43,-.36)
    a.stone((x,y,.88),(r(.44,.86),.49,.51),rock,rough=.16,power=.54)
# A worn, shadowed lip anchors both pairs of feet. Low contrast on
# its top keeps the two rucksacks and their hot edge-light readable.
a.layer('Landing | tilted shelf at the stream',1.18)
slate=['121623','171d26','242931','34373b','52513f','786853']
a.stone((4.09,-2.32,1.1),(1.63,.97,.653),slate,rough=.073,slope=.026,
        power=.29,n=19,m=10)
for j in range(24):
    x=2.93+j*.105
    u=abs(x-4.11)
    h=r(.27,.86)
    a.stone((x,-2.92,1.71-h-.084*u),(r(.14,.39),r(.18,.47),h),
            slate,n=10,m=6,power=.46,rough=.23,skew=-.23,slope=.085)
for j in range(31):
    x,y=r(3.34,5.26),r(-2.98,-2.01)
    a.leaf((x,y,1.761),(x+r(.042,.16),y-.056,1.762),.011,'4e4931')
a.layer('Two companions at the water',.91)
for x,z,body,sz in [(3.78,1.759,['1c2736','3c3a32','74593e','bda678'],1.25),
                    (4.38,1.776,['111623','2a2123','4e3929','866734'],1.04)]:
    y=-2.54
    for s in (-1,1):
        a.sweep([(x+s*.064,y,z,.048),(x+s*.049,y,z+.39*sz,.066)],body,8)
    a.vase((x,y,z),[(.095*sz,.174*sz),(.19*sz,.167*sz),(.43*sz,.121*sz),
                   (.58*sz,.167*sz),(.66*sz,.067*sz)],body,19,irregular=.05)
    a.stone((x+.018,y,z+.757*sz),(.089*sz,.087*sz,.123*sz),body,n=13,m=8)
    a.stone((x+.034,y-.14,z+.004),(.27,.165,.019),'1c1b20',n=17,m=5)
    for s in (-1,1):
        a.sweep([(x+s*.121,y,z+.58*sz,.045),(x+s*.181,y-.049,z+.417*sz,.05),
                 (x+s*.157,y-.022,z+.264*sz,.031)],body,8,3)
        a.stone((x+s*.073,y,z+.024),(.058,.097,.039),'161920',n=10,m=4)
    # A narrow amber rim separates the travellers from the grey ridge.
    a.sweep([(x-.069,y-.07,z+.813*sz,.002),(x+.012,y-.072,z+.875*sz,.012),
             (x+.073,y-.078,z+.844*sz,.009),(x+.103,y-.084,z+.793*sz,.001)],
            'fbde9e',6,3)
    a.sweep([(x+.069,y-.066,z+.632*sz,.002),(x+.164,y-.072,z+.588*sz,.018),
             (x+.187,y-.087,z+.48*sz,.003)],'f0bf76',5,4)
    if x<4:
        a.stone((x,y-.169,z+.484*sz),(.181,.126,.242),body,rough=.035,power=.38)
        for h in (.38,.59):
            a.sweep([(x-.176,y-.29,z+h*sz,.022),(x+.174,y-.29,z+h*sz,.022)],'564433',6)
        a.sweep([(x-.151,y-.163,z+.716*sz,.051),(x+.153,y-.163,z+.716*sz,.051)],body,10)
        for s in (-1,1):
            a.sweep([(x+s*.091,y-.267,z+.337,.014),(x+s*.083,y-.305,z+.651,.016),
                     (x+s*.118,y-.239,z+.781,.009)],'a6825b',5)
            a.solid([(x+s*.096-.025,z+.46),(x+s*.096+.025,z+.46),
                     (x+s*.096+.025,z+.507),(x+s*.096-.025,z+.507)],y-.319,.017,'bba070')
        a.stone((x,y-.139,z+.739*sz),(.183,.08,.028),'967446',n=17,m=5)
    else:
        for i in range(4):
            a.sweep([(x-.11,y-.063,z+.13,.014),(x+.25+i*.028,y-.109,z+.78+r(-.04,.09),.012)],
                    ['332521','775031','ad854e'],6)

# A custom dorsal loft. Each station describes x, y, projected backbone height,
# vertical half-height, and beam. Sigmoid tilt and colored ventral grooves are
# independent of camera position.
a.layer('Guide | nacreous dorsal loft',.47)
control=[(4.72,-.14,6.95,.025,.031),(5.02,-.21,6.85,.194,.264),(5.53,-.23,6.59,.423,.504),
         (6.18,-.21,6.34,.574,.629),(7.08,-.14,6.06,.697,.741),(8.21,-.04,5.85,.692,.791),
         (9.27,.01,5.79,.63,.728),(10.41,.1,5.57,.491,.569),(11.41,.24,5.31,.333,.37),
         (12.07,.34,5.19,.184,.256),(12.92,.54,5.39,.154,.209),
         (13.48,.69,5.5,.119,.188),(14.59,.82,5.28,.009,.016)]
# Fifth coordinate is interpolated along the same body stations as the other four.
trunk=catmull([q[:4] for q in control],8)
beams=catmull([(q[0],q[4]) for q in control],8)
def surf(i,t,extra=0):
    x,y,h,rz=trunk[i]
    width=beams[i][1]
    d=y-(width+extra)*cos(t)
    v=h+(rz+extra)*sin(t)
    return P(x,d,v)
body=['575974','716e8b','9f9dad','d6d7d9','eeeee4','fffff6']
rings=[]
for i,(x,y,h,k) in enumerate(trunk):
    row=[]
    for j in range(58):
        t=tau*j/58
        light=.536+.402*sin(t)+.064*cos(t)-.079*cos(5*t+x*.92)+.024*sin(x*7.1+t*.45)
        pigment=ramp(body,light)
        algae=sin(x*4.13+1.38*cos(13*t))*.38+sin(t*7+x*.94)*.46+.39*cos(t*3.71-x*2.3)
        if .27<t<2.61 and algae>.48:
            pigment=mix(pigment,'cdf260',min(.89,(algae-.47)*1.74))
        if -.4 < sin(t) < .2 and i<33:
            pigment=mix(pigment,'bdb3bb',.27)
        row.append(a.b.vtx(surf(i,t),pigment))
    rings.append(row)
a.b.close(rings)
# Fold lines of the throat, jaw, luminous freckles, tender narrow eye.
for j in range(9):
    th=-.13-.135*j
    path=[]
    for i in range(3,40):
        t=th-.15*sin((i-3)*pi/37)
        path.append((*surf(i,t,.007), .001+.011*sin(pi*(i-3)/37)))
    a.sweep(path,pick(['b3adbd','9e99ae','7c7b91','cbc9ce']),4)
for side in (0,pi):
    mouth=[(*surf(i,side+(.15-.23*i/26)*cos(side),.017),.003+.019*sin(i/26*pi))
           for i in range(1,27)]
    a.sweep(mouth,'514a66',7)
    x,y,z=surf(20,side+.36*cos(side),.029)
    a.stone((x,y,z),(.107,.027,.047),['1e2331','19293a','306477'],rough=.013,n=18,m=9,slope=-.31)
    a.stone((x-.04,y-.017*cos(side),z+.01),(.019,.008,.012),'dffff6',n=8,m=5)
    a.sweep([(x-.155,y-.017*cos(side),z+.102,.001),(x-.05,y-.034*cos(side),z+.071,.019),
             (x+.129,y-.03*cos(side),z+.041,.009),(x+.216,y,z+.093,.001)],
            ['858093','d2c9bf','fffddd'],7,4)
for i in range(315):
    j = a.R.randrange(6,77)
    t = r(.19,1.42)
    if j<30 and t<.61: continue
    q=r(.006,.048)
    c=pick(['f7ffdf','f3ffcc','d3f18c','eef4f1','a7ae9d'])
    a.stone(surf(j,t,.01),(q*r(.52,1.85),q*.41,q),c,rough=.13,n=6,m=4)
for i in range(10):
    k=8+i*2
    x,y,z=surf(k,-.81,.003)
    l=r(.17,.5)
    a.sweep([(x,y,z,.051),(x+.046,y-.023,z-l*.57,.036),
             (x+.185,y-.03,z-l,.002)],['645c74','a0a1b3','c6c5cc'],8,4)

def ribbon(path,palette,speckled=False):
    """Tapered flipper blade swept along a spline, with visible raised rays."""
    channel=catmull(path,7)
    loops=[]
    outside=[]
    for i,(x,y,h,w) in enumerate(channel):
        u=channel[max(0,i-1)]; v=channel[min(len(channel)-1,i+1)]
        vec=Vector((v[0]-u[0],v[2]-u[2])).normalized()
        row=[]
        for j in range(22):
            th=tau*j/22
            q=w*cos(th)
            point=P(x-vec.y*q,y+.31*w*sin(th),h+vec.x*q)
            t=i/(len(channel)-1)
            lum=.46+.22*cos(th)+.34*t-.12*sin(th)+.039*sin(t*19+th*2)
            c=ramp(palette,lum)
            if speckled:
                f=sin(t*11+.89*sin(th*3))*.38+.64*cos(th*3-t*14)
                c=mix(c,'b7ed4e',clamp((f-.26)*1.84))
                if f>.35 and j>11 and 4<i<len(channel)-2: outside.append(point)
            row.append(a.b.vtx(point,c))
        loops.append(row)
    a.b.close(loops)
    for point in outside[::2]:
        q=r(.008,.038)
        a.stone((point[0],point[1]-.009,point[2]),(q,.01,q*r(.4,1.33)),
                pick(['f9ffef','c1f168','f8fff5']),n=6,m=3)
    for ix in (0,12,16):
        path=[(*a.b.v[row[ix]],.001+.008*sin(pi*i/len(loops))) for i,row in enumerate(loops)]
        a.sweep(path,ramp(palette,pick([.61,.72,.91])),5)

a.layer('Long pectorals | jade motes',.61)
ribbon([(6.99,-.46,5.94,.076),(7.73,-.95,5.52,.34),(8.93,-1.47,4.66,.466),
        (9.77,-1.63,3.73,.258),(10.33,-1.53,3.22,.002)],body,True)
ribbon([(7.66,.17,5.81,.21),(8.19,.59,4.97,.33),(8.52,1.05,3.99,.368),
        (9.03,1.1,3.2,.005)],['444c66','676b82','7d849e','aeb3bb'])
ribbon([(9.93,-.28,5.66,.17),(10.63,-.69,5.16,.302),(11.54,-.93,4.37,.24),
        (12.12,-.98,3.99,.004)],body,True)
ribbon([(10.14,.22,5.61,.17),(10.67,.68,5.11,.25),(11.41,.94,4.22,.01)],
       ['444b65','7a8093','a6a6ab','dadfe3'])
ribbon([(7.83,0,6.28,.072),(8.69,-.013,6.82,.203),(9.84,-.16,7.27,.162),
        (10.91,-.34,7.16,.013)],body,True)
ribbon([(8.62,.022,6.31,.072),(9.43,.172,6.82,.108),(10.71,.29,7.19,.163),
        (11.62,.31,7.01,.009)],body)
ribbon([(10.22,.12,5.94,.14),(11.13,.11,6.03,.173),(11.97,.12,6.02,.207),
        (12.61,.13,6.34,.006)],body,True)
ribbon([(12.66,.5,5.38,.084),(13.61,.42,5.59,.19),(14.71,.28,5.41,.127),
        (15.5,.14,4.98,.003)],body)
ribbon([(12.62,.56,5.34,.09),(13.51,1.03,5.62,.154),(14.02,1.73,5.94,.047),
        (14.35,2.31,5.97,.003)],body)
ribbon([(5.83,.09,6.69,.151),(6.49,.11,6.67,.203),(7.69,.23,6.57,.142),
        (8.59,.14,6.84,.013)],['2c576b','38868c','4fc7c9','a6f9d5'])
a.layer('Halo | cloudy turquoise',.12)
for j in range(2):
    coords=[]
    for i in range(131):
        th=tau*i/130
        co=P(6.76+2.29*cos(th),-.37+1.02*sin(th),7.62+.326*sin(th)-.12*cos(th)+.024*j)
        coords.append((*co,.012 if j==0 else .003))
    a.sweep(coords,'8df7ed' if j==0 else 'dcffff',7)
for i in range(47):
    th=r(-pi,pi)
    co=P(6.76+2.28*cos(th),-.37+1.02*sin(th),7.62+.326*sin(th)-.12*cos(th)+r(-.027,.036))
    a.stone(co,(.015,.014,.015),pick(['daffff','71edee']),n=5,m=3)

a.layer('Weightless fragments | broken stream',.83)
for i in range(64):
    x,y,h=r(4.87,14.71), r(.2,3.88), r(3.09,4.72)
    if 7<x<10.6: continue
    w=r(.015,.139)
    a.stone(P(x,y,h),(w,w*.83,w*r(.53,1.68)),
            ['53637b','82909b','bcc3c4','d9d6c8'],n=8,m=5,rough=.33,slope=r(-.44,.65))
a.birds(12,4.64,6.79,11,1.31,.067,'43586a')
a.layer('Addition | mossed satellite',1.08,True)
x,y,z=P(16.71,1.12,5.43)
a.stone((x,y,z),(.5,.48,.53),rock,n=19,m=11,rough=.3,power=.61,skew=.26,slope=.27)
for i in range(22):
    u = r(-.34,.38)
    a.foliage(x+u+.09,y+r(-.29,.22),z+.48+u*.25,r(.086,.19),moss,19,.74,-.14)
    if i%5==0:
        a.sweep([(x+u+.12,y-.45,z+.47+u*.3,.019),(x+u+.07,y-.54,z+.22,.013),
                 (x+u+.01,y-.48,z+r(-.27,.16),.004)],moss,5,4)
for i in range(13):
    u=r(-.55,.48)
    w=r(.023,.084)
    a.stone((x+u,y+.13,z+r(-.94,-.45)),(w,w*.81,w*1.21),rock,n=7,m=4,rough=.32)
# Charcoal fins of basalt split the rounder mass of the central ridge.
# An icy band of haze sits well behind the figures, not across their faces.
a.layer('Pinnacles | cold belt of trees and stone',.71)
cold=['283745','394957','515f6b','797f79','a2aaa2','d1cdaf']
pine=['192f35','2d4b40','4d7050','6c8557','adb864']
for x,y,z,w,amount in [(4.7,6.73,3.29,1.43,1),(10.5,7.96,2.99,2.17,1.2),
                       (11.79,9.13,1.92,1.15,.44),(14.9,6.14,2.77,1.38,.78),
                       (8.37,8,1.7,.75,.45)]:
    for i in range(int(w*13)):
        u=r(-1.17,1.17)
        h=max(.29,z*(1-abs(u)*r(.41,.92)))
        yy=y-r(.21,.78)*w
        xx=x+u*w
        rad=r(.14,.42)*w
        a.stone((xx,yy,h*.43),(rad,rad*.88,h*.56),cold,
                rough=.27,power=.53,slope=r(-.34,.17),skew=.51*u,n=8,m=7)
        if i%3==1:
            a.foliage(xx+rad*.51*u,yy,h*.96,r(.074,.28)*amount,pine,31,.61,-.47)
        if i%5==1:
            for j in range(4):
                u=xx+r(-.22,.21)
                sz=r(.071,.26)
                a.sweep([(u,yy,h-.11,sz*.28),(u-.034,yy,h,sz*.36),
                         (u,yy,h+sz*1.42,.003)],pine,n=6)
    for i in range(int(11*w)):
        xx,yy=x+r(-1.31,1.32)*w,y-r(.83,1.06)*w
        k=r(.16,.48)
        a.stone((xx,yy,.23),(k,.51*k,k*.63),cold,n=9,m=4,rough=.18,skew=.24)
        if i%3:
            a.foliage(xx,yy,.34,k*.68,pine,28,.76)
# Churns and reflections cluster below the spires, leaving a clear,
# saturated ribbon of water running towards the camera.
a.layer('Stream | light ripples over the ford',.28)
a.sea(10,6.96,.255,39,4.62,['a6d9d5','94b4b6','92b9c6','b4d6dc'],
      ['84bfbd','d6f8df'],177,ripple=.005)
for i in range(620):
    x,y=r(4.92,15.7),r(-1.83,6.54)
    xx=x+.29*sin(y*6.4)
    l=r(.026,.45)
    th=r(-.23,.23)
    c=pick(['205663','24949c','3cc2b9','5cae98','b0ecd7','edffe7'])
    if y>3.68 and abs(xx-10.83)<2.63:
        c=pick(['2b6472','338489','62867a','8ebda8'])
    a.leaf((xx,y,.291),(xx+l,y+th,.295),r(.001,.008),c,lean=1.1)
for j in range(17):
    x,y=r(5.81,14.06),r(-1.26,4.87)
    w=r(.13,.46)
    a.stone((x,y,.23),(w,.83*w,.37*w),cold,n=9,m=5,slope=.21,rough=.23)
    for i in range(5):
        s=r(.87,1.54)
        pts=[(x+w*s*cos(t),y+.77*w*s*sin(t),.304,.005+.003*cos(t)) for t in
             [pi+.22*k+r(-.012,.012) for k in range(13)]]
        a.sweep(pts,pick(['9acccc','f3fff4','74bdb0']),4)
# Chiaroscuro on the gorge walls. Growth arrives in irregular shelves
# and crack gardens rather than identical green crowns.
a.layer('Gorge | root shelves and hanging leaves',1.19)
lichen=['13242c','253b2c','4f6a21','86ac24','c8e346','f0ff88']
bark=['131a22','25242a','4c3e31','886946','b79459']
for x,y,z,w in [(-.17,-3.41,4.46,.73),(1.72,-.88,2.61,.39),(1.18,-2.5,2.53,.57),
                (5.91,1.13,1.46,.39),(16.24,-1.31,2.12,.58),(18.65,-1.98,3.32,.8),
                (19.13,-3.17,4.19,.74),(19.11,-3.62,5.61,.97),(19.48,-3.61,6.83,.73),
                (13.93,-.21,1.11,.36),(15.09,-3.29,1.6,.36)]:
    s=-1 if x>9.5 else 1
    for j in range(9):
        xx=x+s*w*r(.01,.82)
        yy=y+r(-.26,.23)
        size=w*r(.21,.64)
        zz=z-.38*w+size*.6+s*(xx-x)*.56
        a.stone((xx,yy,zz-size*.68),(size,size*.68,size*.83),
                slate if j%3 else bark,rough=.24,skew=s*.38,power=.51,n=10,m=6)
        a.foliage(xx,yy,zz+.02,size,lichen,48,.68,-s*.26)
        a.grasses(xx,yy-.12,zz+.021,size*.8,size*.66,lichen,34,-.7)
        if j%4==0:
            for k in range(5):
                u=xx+r(-.04,.22)
                length=r(.16,.81)
                a.sweep([(u,yy-.21,zz,.015),(u-.01,yy-.3,zz-length*.42,.011),
                         (u-.09,yy-.32,zz-length,.002)],lichen,5,3)
# Splayed tree at upper right and a blasted stump by the travellers.
for x,y,z,height,s in [(19.61,-3.64,5.78,1.73,-1),(.21,-2.89,2.18,1.54,1),
                        (2.47,-2.21,1.04,1.77,-1)]:
    for j in range(9):
        xx,yy,zz=x+height*r(.19,1.19)*s,y+r(-.34,.43),z+height*r(.49,1.24)
        if x==2.47:
            xx=x+r(-.34,.28)
            zz+=.42
        a.sweep([(x,y,z,.147),(x-.039*s,y-.11,z+height*.32,.116),
                 (x+.27*(xx-x),y-.17,z+height*.55,.062),
                 (xx+.14*s,yy,zz-.08,.027),(xx,yy,zz,.004)],bark,7,3)
        if x!=2.47:
            a.foliage(xx,yy,zz,r(.21,.53),lichen,91,.76,s*.5)
for i in range(55):
    x,y=r(-.33,20.29),r(-6.94,-4.73)
    if 6.88<x<11.76: continue
    z=1.01+.39*sin(x*.74)+r(-.17,.18)
    a.grasses(x,y,z,.47,r(.18,.52),lichen,71,-.69)
    if i%2:
        a.foliage(x,y,z,r(.21,.57),lichen,67,.72,-.07)
# Break the blue and silver of the throat with tiny sea-green sparks.
a.layer('Nacre | glints in the ventral pleats',.27)
for i in range(144):
    j=a.R.randrange(7,35)
    on=surf(j,r(-1.24,-.41),.018)
    w=r(.003,.017)
    a.stone(on,(w*1.32,w*.65,w),pick(['b3efe3','d4ffef','f7edfa','9ee3d4']),
            rough=.13,n=6,m=4)
# Between the larger stacks, the river disappears behind a wooded bend
# instead of meeting a flat horizon. Broad shadow, narrow glints.
a.layer('Pinnacles | distant river bend',.56)
for x,y,z,w in [(6.63,10.94,1.18,1.45),(7.26,11.53,.85,.99),(7.93,12.84,1.64,.93),
                (8.48,12.49,1.22,1.2),(3.07,9.77,1.39,1.36),(12.91,9.63,.94,.9),
                (14.44,10.15,1.38,1.66),(16.61,9.41,2.21,1.67)]:
    a.stone((x,y,.1),(w,1.31,z),['355869','3e6675','548592','87a99e','a6bf9d'],
            power=.42,skew=-.29,slope=-.39,n=13,m=8,rough=.24)
    for j in range(14):
        t=r(-.89,.81); xx=x+w*t-.22*w
        h=z*(1-.48*abs(t)-.21*t)+r(-.064,.083)
        a.foliage(xx,y-.47,h,r(.09,.22),pine,17,.93,-.32)
# Irregular moss pockets and a narrow freshet cross the face of the main
# ridge. The brightest strokes land on the bank, away from the silhouette.
a.layer('Pinnacles | moss cuts and sheep tracks',.81)
for x,y,z,w,dx in [(4.06,5.72,2.16,.47,.34),(5.19,5.33,1.89,.63,-.28),
                    (9.83,5.43,1.43,1.47,.39),(10.96,5.15,2.08,.7,.44),
                    (11.47,5.84,1.03,.82,-.33),(14.33,4.78,1.81,.79,.58),
                    (15.36,4.93,1.04,.72,-.63)]:
    for i in range(22):
        t=r(-1,1)
        xx=x+t*w
        zz=z+t*dx+r(-.08,.09)
        k=r(.071,.23)
        if i%3==1:
            a.stone((xx,y+.48,zz*.42),(k*1.59,.87,zz*.49),cold,n=9,m=5,
                    power=.56,rough=.18,skew=.22,slope=-.11)
        a.stone((xx,y+.13,zz-.6*k),(k*1.8,.66,k),cold,n=8,m=5,power=.51,
                slope=dx,rough=.23,skew=.27)
        if i%5!=0: a.foliage(xx,y-.27,zz,k,pine,12,.51,-.33)
# A shoulder glen at the foot of the large right outcrop, rooted through
# an old crack. Brighter leaves spill over its windward edge.
a.layer('Gorge | root gardens',1.07)
for x,y,z,w in [(15.51,-.91,2.32,.52),(15.81,-.77,2.77,.34),
                (14.68,-1.17,1.79,.53),(16.88,-2.47,2.47,.73),
                (17.63,-2.74,2.93,.44),(18.72,-2.74,3.51,.72),
                (6.13,1.18,1.9,.19),(1.44,-1.49,2.91,.27)]:
    for j in range(12):
        t=r(-.91,.88)
        u=x+w*t
        h=z+w*.48*t+r(-.08,.086)
        k=w*r(.26,.69)
        a.stone((u,y,h-.81*k),(k,.53,k*1.07),slate,n=7,m=5,rough=.23,skew=.31)
        a.foliage(u,y-.117,h,k,lichen,38,.79,-.46)
        a.grasses(u,y-.12,h,k,.11,lichen,18,-.67)
# The broken end of the floating stone is part of the optional group.
a.layer('Addition | split basalt and filament roots',.89,True)
x,y,z=P(16.71,1.12,5.43)
for i in range(13):
    t=r(-.77,.58)
    k=r(.052,.147)
    xx,yy,zz=x+t*.51,y-.32,z+.38*t-.11
    a.stone((xx,yy,zz),(k,k*1.31,k*r(1.15,2.34)),rock,n=10,m=6,power=.53,
            rough=.21,slope=-.16,skew=.42)
for i in range(7):
    xx,yy,zz=x+r(-.14,.31),y-.45,z+.45
    a.sweep([(xx,yy,zz,.008),
             (xx-.045,yy-.11,zz-r(.12,.27),.012),
             (xx-.16,yy-.09,zz-r(.34,.74),.001)],
            ['4b6328','63ab38','cce974'],5,3)
# Keep the flanks deep and the leading edge of each leaf sunlit. A
# pedestal at the bank protects the companions' line of sight.
for b in a.layers:
    distant=b.name.startswith(('Gorge | fir','Pinnacles','Stacks','White canyon'))
    near=b.name.startswith(('Olivine','Gorge | root','Landing'))
    if not (near or distant or b.name.startswith('Mountain brook')): continue
    for i,(x,y,z) in enumerate(b.v):
        c=b.c[i]
        if distant:
            veil=clamp((y-3.9)/10.6)
            if b.name.startswith('White canyon'):
                c=mix(c,'92b1ce',.23*clamp(1-(z+3)*.21))
            else:
                if b.name.startswith(('Pinnacles','Stacks')):
                    c=tint(c,.78+.113*cos(x*3.4+y*1.1+z*6.92))
                c=mix(c,'b0ccde',.12+veil*.56)
                c=mix(c,'d3e4ed',.36*clamp((5.32-x)*.36)*clamp(y/7.31))
        if near:
            if b.name.startswith('Olivine') and 2.38<x<5.29 and y<-2.09:
                z=min(z,1.55-.11*sin(x*2.74))
                b.v[i]=(x,y,z)
            deep=clamp((abs(x-10)-2.6)/6.7)
            nearshore=clamp((-y-1.59)/3.28)
            cover=.49+.21*cos(x*1.93+z*2.58)+.1*sin(x*5.78+y*2.72+z*5.43)
            sun=clamp((c[1]-c[0]+.018)*6.42)
            shade=clamp(.21+.38*deep+.26*nearshore+cover*.52-.35*sun)
            if b.name.startswith('Gorge | root'): shade*=.54 if x>14 else .6
            if b.name.startswith('Landing'): shade*=.35
            c=mix(c,'11192a',.76*shade)
            if sun>.67: c=tint(c,1.02+.17*sun*clamp(1.21-cover))
        if b.name.startswith('Mountain brook') and z<.32:
            c=mix(c,'146978',.32)
        b.c[i]=c

a.contact=.33
a.finish()
