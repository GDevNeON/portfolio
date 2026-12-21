"""Fluvial details on the in-place water and cataract meshes."""
from workshop import *

def pool(x,y):
    return pos(x,y,65280/(y-184))

def waterheight(y):
    # Invert the authored cleft's sloping bed, extended beyond the foreground.
    return -9.665 + .00803*y

def lagoon():
    b=Carving('07')
    for cx,cy,rx,ry,n in [(723,338,69,18,140),(967,316,65,26,224),(1269,350,87,37,306),
                          (782,431,108,29,330),(595,358,79,21,133),(441,287,120,23,75)]:
        for _ in range(n):
            a=r(0,tau)
            x=cx+rx*cos(a)*r(.08,1.17);y=cy+ry*sin(a)*r(.11,1.14)
            v=pool(x,y)
            size=r(.084,.71)
            tone=pick(['20a3b4','0f7e94','66dddb','bcf4e7','4bbac3','7bdcdf','c6f5fa','4fb8d6'])
            if x<676:tone=blend(tone,'375078',.56)
            if y>410:tone=tint(tone,.84)
            w=size*r(.078,.23)
            q=V((1,.46*sin(a),.001))*size
            v.z+=r(.026,.082)
            b.vein([v-q,v,v+q*1.12],[w*.06,w,w*.12],tone,4,.6)
    # Limestone lips on the east side. Each is an irregular level ring
    # around a shallow basin. Columns return all the way into the bed.
    for j,(x,y,rx,ry) in enumerate([(1373,393,12,6.1),(1388,401,16,9.6),(1356,409,10,5),
                (1369,418,17,7.3),(1395,424,19,9.6),(1375,436,21,10.8),(1356,457,23,11.2)]):
        center=pool(x,y)
        center.z+=1.9-.2*j
        radius=rx*center.y/focal
        outer=[];inner=[];base=[];crest=[]
        for i in range(43):
            a=tau*i/43
            d=radius*(1+.11*sin(a*3+j)+.053*sin(a*7+.7)+.031*sin(a*11+.3))
            u=V((cos(a)*d,sin(a)*d*1.53,0))
            p=center+u
            crest.append(p)
            outer.append(b.pt(p+up*.03,pick(['ffe4ba','fff4ea','fcd9c3'])))
            base.append(b.pt(p-u*.17-up*3.7,pick(['705267','915f6b','925e5a'])))
            inner.append(b.pt(p-u*.078-up*.052,pick(['42c8c7','4ca1ab','6cc8c9'])))
        b.rings([base,outer,inner])
        b.vein(crest+[crest[0]],.097,'fff1d2',6)
    b.apply()

def falls():
    b=Carving('11')
    for x,y,w,d in [(787,365,15,248),(870,300,12.4,368),(1334,341,6.4,296)]:
        head=pos(x,y,d)
        foot=head.copy();foot.z=waterheight(foot.y)
        for j in range(42):
            u=(j/41-.5)*w
            a=pos(x+u+r(-1.5,1),y+r(-1.9,1.2),d+.68)
            drift=V((r(-.58,.58),r(-3.1,-1.44),0))
            h=a.z-foot.z+.28
            shade=pick(['57adbd','99e3e6','f2ffff','dafbf7','7bc1d8','b5efeb','d0ecff'])
            size=w*d/focal*r(.006,.041)
            path=[];width=[];colors=[]
            for i in range(16):
                t=i/15
                p=a+drift*t-up*(h*t*t)+V((.061*sin(t*8+j),.12*cos(j+t*7),0))
                path.append(p)
                width.append(size*(1.36-.61*t+.13*sin(j+14*t)+.41*t**9))
                colors.append(blend(shade,'ffffff',.06+.51*t**4))
            b.vein(path,width,colors,5,.67)
        foot.y-=2.3
        for j in range(146):
            t=r(0,tau)
            v=foot+V((cos(t)*r(.25,2.4),sin(t)*r(.1,1.8),r(.06,.51)))
            s=r(.06,.29)
            b.stone(v,(1.38*s,s,s*.79),pick(['e1f9f7','a3dbdd','8bd5e1','f7ffff']),t,5,.18)
            if j%3==0:
                vel=V((r(-.77,.77),r(-.98,.22),r(.44,1.8)))
                b.vein([v,v+vel*.5+up*.33,v+vel],[s*.33,s*.15,s*.043],'ecfffc',4)
        for j in range(23):
            a=r(0,tau);d=r(2,7)
            points=[]
            for i in range(9):
                t=a+r(.09,.102)*i
                p=foot+V((d*cos(t),d*.48*sin(t),.071+.022*sin(6*t)))
                points.append(p)
            b.vein(points,[.005+.047*sin(pi*i/8) for i in range(9)],pick(['dffff4','88dfe8','5ad1c5']),4)
    b.apply()
