"""A03 • The windward path. Basalt shelves, sunlit turf and a falling veil."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'A01'))
from atelier import Atelier, catmull, clamp, col, mix, ramp, tint, sin, cos, pi, tau, Vector


a=Atelier(__file__, 14, 3291, 'Flowering spur breaking out from the western lip of the gorge.')
r,pick,P=a.r,a.pick,a.p
a.camera('wide',P(8,0,4.5),16,size=(1600,900))
a.camera('side',P(8.05,.55,4.38),11.8,yaw=-23,tilt=12.8)
a.camera('addition',P(6.59,.42,4.56),11.7,yaw=10,tilt=16.1)
a.sky(16,['80c9dd','a7dfeb','c0e7ef','d9f1f6','fffef8','ffffff'],9,.46,'ffffff',.64)
a.layer('Gorge | airy stone',.43)
for i in range(23):
    x,y=r(-9,26),r(17,21)
    if 6.15<x<8.91: continue
    h=7.41+abs(x-7.4)*.22+r(-.25,1.8)
    a.stone(P(x,y,h-3),(r(.8,2.88),2.1,3.3),
            ['7dbccd','74b8cf','9bd9e1','e1f2ed'],rough=.16,power=.39,slope=r(-.14,.14))
a.layer('Luminous canyon floor',.57)
for i in range(29):
    x,y=r(-2,20),r(10,14)
    p=['477591','76b5ce','b8dfed','def4fa'] if abs(x-8)>3 else ['9ad4e8','cbe6ea','fdfffb']
    a.stone(P(x,y,r(.28,1.9)),(r(2.23,4.42),1.32,r(1.36,2.81)),
            p,rough=.17,power=.93,slope=.32,skew=.17)

def shelf(x,y,z,w,d,depth,basalt,meadow,light,lean=0,lush=0):
    count = max(39,int(15*w))
    phase = r(-pi,pi)
    rings=[]
    drift = [r(-.043,.046)+.101*sin(5*tau*i/count+phase)+.067*cos(11*tau*i/count)
             for i in range(count)]
    for j,(radius,level) in enumerate([(.79,-1),(.84,-.76),(.92,-.58),(.901,-.32),
               (.95,-.11),(.964,-.05),(1,-.02),(1.007,0),(.974,.018),(.89,.019),(.76,.021),(.63,.024),(.46,.027),(.31,.029),(.175,.031),(.06,.033)]):
        row=[]
        for i in range(count):
            t=i*tau/count
            q=(1+drift[i])*radius
            u,v=cos(t)*q,sin(t)*q
            ridge = .08*sin(t*5+phase) + .05*cos(t*11)
            co = x+w*u+lean*level,y+d*v,z+level*depth+ridge*radius
            lum = .44+.21*cos(t)*light+.21*level +.18*cos(16*t+phase)+r(-.065,.065)
            c=ramp(basalt,lum)
            if j>=7:
                c=ramp(meadow,.45+.38*u*light+.1*v+.08*cos(6*t)+r(-.09,.11))
            row.append(a.b.vtx(co,c))
        rings.append(row)
    a.b.close(rings)
    if lush:
        for j in range(int(lush*540)):
            t = r(0,tau)
            q = r(.08,.98)**.5
            u,v=cos(t)*q,sin(t)*q
            xx,yy=x+w*u,y+d*v
            zz=z+depth*(.031-.011*q)+q*(.08*sin(t*5+phase)+.05*cos(t*11))
            h=r(.01,.127)
            c=ramp(meadow,.61+.29*u*light+r(-.32,.32))
            a.leaf((xx,yy,zz),(xx+r(-.23,.042),yy+r(-.05,.05),zz+h),r(.008,.027),c)
        for j in range(int(lush*68)):
            t=r(pi,tau)
            q=1+drift[int(count*t/tau)%count]
            xx, yy = x+w*q*cos(t), y+d*q*sin(t)
            zz=z+.08*sin(t*5+phase)+.05*cos(t*11)
            h = r(.08,.41)
            a.sweep([(xx,yy,zz,.013),(xx+.026,yy-.02,zz-h,.022),
                     (xx-.015,yy-.02,zz-1.86*h,.001)],ramp(basalt,r(.13,.81)),4)

a.layer('Distant headlands | cool ledges',.73)
stone=['426580','4b7d94','71a7bd','a4cede','d1eee9']
skygrass=['628b8c','93b0a4','d1d5b0','fffbd7']
shelf(3.04,10.48,4.44,4.43,2.28,6.1,stone,skygrass,1,-.3,.34)
shelf(13.06,10.03,5.32,4.0,2.09,7.4,stone,skygrass,-1,.13,.52)
shelf(1.16,6,4.79,5.17,2.23,5.5,['33415b','3d6e86','7aa6b1','aad8e1'],
      ['536882','918b7d','dace8a','ffefb5'],1,.47,.55)
shelf(15,5.6,4.27,3.3,2.61,5.3,['39516c','517791','6da8bd','9bd5db'],
      ['365878','5f8689','8ab18a','ccce7f'],-1,-.3,.46)
for j in range(43):
    y = r(8.2,10.36)
    x = r(9.94,15.11) if j%2 else r(-.32,5.15)
    z=5.54 if j%2 else 4.61
    a.stone((x,y,z),(r(.15,.42),.21,r(.09,.28)),['3c687b','6c9692','b8c6ab'],rough=.21)
a.layer('Waterfall | basalt lip, turbulent spill and silver aeration',.42)
# Water runs across the bed of the upper river, rolls over the crest and
# fans out in a vertical sheet. Unequal strands pick up the low sun.
rockwall=['345a71','4b748a','669db1','9dc8cf','e4faf7']
for i in range(26):
    x=r(6.26,9.92)
    y=r(10.98,11.85)
    a.stone((x,y,1.45),(r(.4,.83),1.32,r(2.58,2.89)),rockwall,
            power=.32,skew=.29,rough=.17,n=8,m=6)
for i in range(29):
    t=i/28
    x=6.91+2.23*t
    y=9.21+.16*sin(13*t)+.12*sin(17*t+.6)
    a.stone((x,10.62,3.74),(.38,1.21,.53),rockwall,power=.36,
            rough=.17,n=10,m=6,skew=.16,slope=-.23)
    a.sweep([(x-.18,14.25,4.27,.14),(x-.22,11.52,4.294,.13),
             (x,y+.9,4.253,.11),(x,y+.41,4.234,.11),(x,y-.031,4.17,.096),
             (x-.035,y-.25,3.93,.087),(x-.069,y-.52,3.28,.093),
             (x-.13,y-.84,2.24,.139),(x-.22+(.44*t-.21),y-1.17,1.2,.198),
             (x-.49+(1.17*t-.66),y-1.53,.53,.24)],
            ['468a9d','84d4da','edfbfb','a9dce3','85c8d5','d5f7f7','f5ffff'],7,3,along=True)
for i in range(94):
    t=r(0,1)
    x=6.93+2.22*t
    y=9.15+.16*sin(13*t)+.12*sin(17*t+.6)-r(.013,.085)
    w=r(.006,.031)
    c=pick(['e6ffff','fcfffc','fbffff','85bbc9','c2e3e9','ddf6ef'])
    a.sweep([(x-.19,y+1.4,4.337,.001),(x-.11,y+.56,4.369,w*.8),
             (x,y,4.237,w),(x-.015,y-.24,4.006,w*.92),
             (x-.04,y-.54,3.31,w*1.36),(x-.137,y-.88,2.28,w*1.38),
             (x-.28+.48*t-.21,y-1.3,1.14,w*2.14),
             (x-.53+.83*t-.42,y-1.59,.63,w*3.43)],
            [c,'fcffff',c,'e9feff'],5,4,along=True)
# Recessed banks frame the aerated plunge pool. The veil never rises
# high enough to hide the lip, and no streak starts in open sky.
a.layer('Vapour | inner plunge and curling filaments',.39)
for k in range(136):
    x,y=r(2.1,14.2),r(5.93,7.85)
    t=1-clamp(abs(x-7.75)/3.94)
    p=[mix(c,'f6fffb',t*.81) for c in ['5aa7bd','77c2d1','97d9e2','cbefef']]
    h=r(1.38,2.72)+t*.82+sin(1.5*x)*.4
    a.stone(P(x,y,h),(r(.44,1.17),.71,r(.29,.77)),p,
            rough=.23,power=1.24,slope=.54,skew=.34,light=(-.31,.12,.94))
for j in range(340):
    t=r(0,1)
    x,y,z=P(7.91+r(-1.64,2.16)*(.72+.78*t),r(6.33,7.45),5.15-t*1.69+r(-.55,.43))
    k=r(.011,.34)*(.32+.81*t)
    a.leaf((x,y,z),(x+k,y+.09,z+k*r(.2,1.2)),k*r(.017,.126),
           pick(['b9e0e0','ccede8','e0faf9','f0ffff','ffffff']),lean=.39)
for j in range(840):
    x,y,h=r(5.3,10.34),r(4.15,7.61),r(3.68,6.24)
    if abs(x-7.66)>1.17 and h>5.61: continue
    xx,yy,zz=P(x,y,h)
    a.leaf((xx,yy,zz),(xx+r(.001,.043),yy,zz+r(.004,.056)),
           r(.0012,.0081),pick(['e4ffff','fbfffe','e2f8f7','c0e5ee']))
a.layer('Swifts | river arc',.3)
a.birds(10.46,4.1,6.2,30,1.75,.084,'fffef0')
a.birds(5.36,4.6,5.24,18,1.29,.071,'fffeee')

rock=['1c223d','302143','522f4c','a45448','db815c','ffd481']
gold=['6f5136','aa7131','de9c39','eecd6c','ffeaa2','fff7d6']
purple=['251d3b','4e3663','8961ab','be89cd','f2bddf']
teal=['111c31','153449','1a5561','1d8589','44b9b7','6de7ce']
a.layer('Foreground basalt and corn silk',1.14)
shelf(6.17,-.5,3.61,2.88,2.25,4.33,rock,gold,1,-.31,2.13)
shelf(3.07,-2.42,3.36,4.53,3.08,4.77,rock,gold,1,.21,2.44)
shelf(5.17,-5.69,3.34,2.51,2.94,4.34,rock,gold,1,.38,2.43)
shelf(12.66,-3.62,3.18,3.42,3.19,4.31,rock,gold,-1,-.26,2.16)
shelf(13.84,-2.65,3.53,3.11,2.72,4.42,rock,gold,-1,-.16,1.31)
shelf(8.7,-10.18,3.05,10.81,5.11,4.83,rock,gold,1,.8,3.04)

def windtree(x,y,z,h,pal,extra=1):
    bark=['132335','254451','286268','729f8f']
    for i in range(7):
        k=r(-1,1)
        dx=(.44*k-.19)*h
        dz=r(.44,.97)*h
        a.sweep([(x,y,z,.051*h),(x+dx*.17,y-.08,z+dz*.36,.031*h),
                 (x+dx*.66,y-.16,z+dz*.69,.015*h),(x+dx,y-.2,z+dz,.001)],bark,6,3)
        a.foliage(x+dx,y-.2,z+dz,h*r(.17,.37),pal,int(56*extra),r(.82,1.41),-.41)
a.layer('Junipers | gust from the east',1.02)
for x,y,z,h in [(5.72,-.36,3.72,.93),(4.88,-.45,3.66,.49),(11.96,-.75,3.49,.8),
             (12.69,-.68,3.49,1.1),(15.17,-1.22,3.75,1.52),(.59,-2,3.36,1.39)]:
    windtree(x,y,z,h,teal)
for x,y,z,h in [(3,-4,3.5,.26),(5.9,-5,3.43,.31),(12.6,-4.7,3.5,.31),(10.4,-6.5,3.23,.34),
                 (7.8,-7.3,3.2,.42),(13.8,-8,3.26,.47),(3.03,-8,3.29,.37)]:
    for j in range(12):
        a.foliage(x+r(-1,1),y+r(-.47,.47),z+r(-.14,.21),r(.17,.43),purple,38,.7,-.29)
for i in range(37):
    x,y=r(.5,15.5), r(-8.36,-4.44)
    a.grasses(x,y,3.23,.47,.29,gold,45,-.58)
a.layer('Addition | western tongue, tiny violet saxifrage',1.15,True)
shelf(3.53,1.44,3.78,1.81,1.65,3.63,rock,gold,1,-.55,1.2)
for i in range(39):
    x,y=r(2.36,4.64),r(.4,2.19)
    a.foliage(x,y,r(3.82,4.09),r(.1,.31),purple,38,.9,-.35)
a.grasses(4.76,1,3.92,.44,.29,gold,140,-.66)

a.layer('Pilgrim | staff, torn cloak and sash',.74)
x,y,z=8.03,.11,3.776
a.stone((x-.17,y-.17,z-.006),(.4,.23,.009),'7b4d37',n=19,m=4)
robe=['181a2b','292138','402a39','714447','c88970']
red=['412133','8f3339','c4523a','fb8751','ffd28a']
a.vase((x,y,z),[(0,.153),(.055,.166),(.18,.119),(.36,.08),(.421,.112),(.469,.055)],robe,21,irregular=.081)
a.stone((x+.012,y,z+.53),(.077,.068,.085),['2a243c','473249','89758f','e1d3e2'],n=16,m=9)
a.sweep([(x+.05,y,z+.413,.06),(x+.119,y,z+.312,.041),(x+.203,y,z+.39,.027)],robe,n=10,smooth=4)
a.sweep([(x+.11,y-.014,z,.011),(x+.204,y-.023,z+.42,.011),(x+.275,y-.034,z+.79,.007)],'392739',7)
a.stone((x+.276,y-.034,z+.808),(.024,.025,.053),['664970','ffc37d','fffde1'],n=8)
for j in range(8):
    f=j/8
    l=r(.41,.69)
    a.sweep([(x+.036,y-.056,z+.46-.036*f,.028),
             (x-.15,y-.13,z+.43-.12*f,.063),(x-.39,y-.094,z+.502-.25*f,.063),
             (x-l,y-.08,z+.54-.28*f+r(-.051,.051),.002)],ramp(red,.94-f*.68),6,5,flat=.27)
a.layer('Autumn gust | leaves in flight',.8)
for i in range(97):
    x,y,h=r(-.3,16.25),r(-9,-2),r(.5,8.5)
    if 6.5<x<10.5: continue
    xx,yy,zz = P(x,y,h)
    length = r(.017,.19)*(1 if y<-6 else .41)
    a.leaf((xx,yy,zz),(xx-length,yy+.061,zz+length*r(-.14,.94)),length*r(.08,.31),
           pick(['302c42','573846','234c57','d5ad59','202c3b']),lean=r(-.3,.9))
# The trail is a strip of slanted afternoon light. Shards of basalt,
# orange rock and broken roots interrupt the shelf's elliptical outline.
a.layer('Rift | dark facets on the fault',1.07)
basalt=['111a2e','2a1d37','43243f','743846','b95d47','df944e']
for x,y,z,w,d in [(6.17,-.5,3.61,2.88,2.25),(3.07,-2.42,3.36,4.53,3.08),
                  (5.17,-5.69,3.34,2.51,2.94),(12.66,-3.62,3.18,3.42,3.19),
                  (13.84,-2.65,3.53,3.11,2.72),(8.7,-10.18,3.05,10.81,5.11)]:
    for k in range(int(w*17)):
        th=pi+r(-.21,3.33)
        f=r(.91,1.053)
        xx=x+w*f*cos(th)
        yy=y+d*f*sin(th)
        sz=r(.39,1.54)
        offset=r(-.1,.11)
        a.stone((xx,yy,z-sz+offset),(r(.09,.36),r(.09,.26),sz),basalt,
                rough=.187,n=7,m=5,power=.35,slope=r(-.16,.035),skew=r(-.52,.21))
        if k%2:
            a.grasses(xx,yy,z+offset,.112,.13,gold,14,-.51)
            for j in range(6):
                dx,dy=r(-.11,.11),r(-.055,.055)
                a.leaf((xx+dx,yy+dy,z+offset),(xx+dx-.18,yy+dy-.06,z+offset+r(-.16,.09)),
                       r(.005,.034),ramp(gold,r(.24,.82)))
# Near clumps, not a row of repeating silhouettes. Dark at the roots.
a.layer('Fleabane | western roots, lilac petals and straw',1.06)
for x,y,z,size in [(2.3,-7.86,3.21,.79),(3.64,-9.21,3.23,.56),(6.63,-10.4,3.12,.73),
                   (12.83,-8.3,3.2,.74),(13.56,-9.78,3.15,.84),
                   (10.81,-10.26,3.22,.78),(14.81,-5.86,3.34,.48),
                   (11.71,-3.91,3.42,.39),(4.2,-5.2,3.44,.38)]:
    for i in range(9):
        xx,yy=x+size*r(-1.73,1.41),y+size*r(-.81,.92)
        g=size*r(.31,.84)
        a.foliage(xx,yy,z+r(-.08,.13),g,purple,42,.67,-.42)
        for j in range(38):
            th=r(0,tau); d=r(.04,.96)
            u,v=xx+g*d*cos(th),yy+g*d*sin(th)
            h=z+g*(.84-.51*d)+r(-.06,.069)
            a.leaf((u,v,h),(u+r(-.08,.046),v-.021,h+r(.027,.11)),
                   r(.007,.03),ramp(purple,r(.46,.98)))
    a.grasses(x-.34,y-.21,z-.09,size*1.74,size*.74,gold,169,-.82)
a.layer('Driftwood | broken bole',1.13)
trunk=['110f1e','25212b','392e32','67493c','8c7344']
for i in range(4):
    x,y,z=1.91+i*.077,-9.73+r(-.4,.19),3.12+i*.07
    a.sweep([(x-2.3,y-.62,z-.27,.43),(x-.2,y,z,.21),
             (x+.78,y+.32,z+.08,.17),(x+1.16,y+.87,z+.51,.107),
             (x+1.22,y+1.22,z+.66,.088),(x+1.74,y+1.64,z+.74,.008)],trunk,8,4)
a.layer('Upper bend | shale and white water traces',.42)
# The higher bend continues into backlight. Foreshortened ridges and
# reflected sky dissolve its upper boundary, not a cut-off turquoise slab.
for i in range(25):
    f=i/24
    xx=6.18+f*3.39
    a.sweep([(xx,11.17,4.255,.113),(xx+.05,13.4,4.241,.14),
             (xx+.37,15.2,4.246,.18),(xx+1.47,16.7,4.26,.22),
             (xx+.89,19.7,4.25,.21),(xx-2.43,24.2,4.21,.31)],
            ['91d0d5','b5e8e7','dff6f5','f8fffa','fefffd'],7,5,along=True)
for j in range(87):
    x,y=r(5.86,9.53),r(11.56,16.67)
    u,v=r(.03,.65),r(.051,.16)
    if 6.99<x<8.37 and y<12.65: continue
    a.stone((x+.29*(y-12),y,4.28),(u,r(.17,.36),v),
            ['72b3c4','a1d7dd','def4ee','fafffd'],rough=.32,n=8,m=4,power=.75)
for j in range(115):
    x,y=r(7.03,9.02),r(9.49,12.9)
    a.leaf((x,y,4.398),(x-.062,y-r(.26,.82),4.398+r(-.082,.019)),
           r(.002,.016),pick(['c2dfde','f6fffc','d3fcf9','a5d4d6']),lean=.82)
for layer in a.layers:
    if layer.name.startswith('Waterfall'):
        for i,(x,y,z) in enumerate(layer.v):
            v=clamp((y-10.1)/3.96)
            if z>3.8 and y>10.1:
                layer.c[i]=mix(layer.c[i],'e4fcfa',.89*v)
            if z>1.37 and 7.2<y<9.75 and z<4.36:
                c=layer.c[i]
                waves=sin(10.26*x+z*.67)*.47+sin(26.36*x-1.01*z)*.42
                lower=clamp((3.34-z)*.54)
                blue=mix(c,'7ebdc6',.23*clamp(waves+.33))
                layer.c[i]=mix(blue,'ecfcfd',.64*lower)
                layer.v[i]=(x+.091*(4.32-z)*sin(1.24*x)+.029*sin(14.1*z+2.2*x),
                            y+.044*sin(8.13*x+z*.76),z)
a.layer('Distant headlands | supporting buttress',.58)
for j in range(24):
    side=(-1,1)[j%2]
    x=7.83+side*r(1.07,2.58)
    y=r(12.44,16.19)
    z=r(4.01,4.37)
    a.stone((x,y,z-.57),(r(.47,.92),r(.8,1.72),r(.53,1.18)),
            ['71aebc','9bc6ce','c3dedc','e6f5ef'],rough=.24,n=11,m=5,power=.47,skew=.27)
for j in range(37):
    x,y=r(10.96,16),r(5.46,6.89)
    h=r(3.21,4.26)
    a.stone((x,y,h-2.54),(r(.34,1.37),r(.56,1.12),2.56),
            ['20546d','38687c','4e8597','72abb6','8fb4b4'],rough=.23,power=.44,
            slope=r(-.061,.11),skew=.24)
# Wide layers of reflected cyan and drifting spray, painted into the
# rocks themselves. The distant flanks dissolve around the fall.
for layer in a.layers:
    if layer.name.startswith(('Distant air','Pilgrim','Swifts','Autumn gust')):
        continue
    for i,(x,y,z) in enumerate(layer.v):
        c=layer.c[i]
        h=z*.97+y*.242
        if y>3.3:
            if layer.name.startswith(('Gorge','Distant headlands','Luminous','Driftwood')):
                near=clamp(1.2-abs(x-7.83-.34*(h-5))*.18)
                low=clamp(1.39-abs(h-4.3+.61*sin(x*1.9+y))*.51)
                veil=clamp(.79*low+.32*clamp((y-10)/6)+.21*near)
                if layer.name.startswith('Distant headlands'):
                    c=mix(tint(c,.77),'174259',.17)
                    veil*=.8
                c=mix(c,mix('74b7cb','f2fdfa',near),veil)
            if layer.name.startswith('Gorge'):
                c=mix(c,'e1f6f3',.54*clamp(1-abs(x-7)/4.26))
        else:
            light=6.21+.191*y+1.52*cos(y*.72-.09)+.39*sin(1.52*y-.31)
            off=clamp((abs(x-light)-.14)/3.88)
            edge=clamp((abs(x-8.11)-3.01)/4.15)
            d=clamp((-y-3.61)/7.96)
            patch=sin(3.39*x+2.06*y+.79*cos(3*y))*.093+.067*cos(x*8.7+y*4.12)
            shadow=clamp((off*.59+edge*.25+d*.37+patch)*.93)
            if x>9.77:
                shadow*=.84-.47*clamp(1-abs(x-10.47-.19*y)/1.74)
            if layer.name.startswith('Junipers'):
                shadow*=.76
            if layer.name.startswith('Fleabane'):
                shadow=clamp(shadow*.67+.33*clamp((3.56-z)*3.1))
            c=mix(tint(c,1.03-.12*shadow),'15102a',shadow*.83)
            c=mix(c,'fffad9',.42*clamp(.81-off*2.58)*clamp((z-3.45)*5))
        layer.c[i]=c

a.contact=.35
a.finish()
