"""Finishing touches checked against the original offset camera."""
from workshop import *

def oak():
    b=Carving('19')
    # Continue the visibly cut limb to the far side of the crown.
    for x,y,d,dx,dy,diam in [(1984,149,44,164,41,48),(1973,125,44,116,-36,21),
                             (1921,99,44,46,62,9),(1818,48,44,144,-39,11)]:
        pts=[pos(x+dx*i/13,y+dy*i/13+sin(i*.63)*3,d+.08*i) for i in range(14)]
        b.vein(pts,[diam*d/focal*(1.13-.71*i/13) for i in range(14)],'261f17',11)
        for j in range(23):
            t=r(0,tau)
            path=[]
            for i,q in enumerate(pts):
                a=t+sin(i*.61)*.072
                vec=V((dy,-sin(a)*104,-dx)).normalized()
                path.append(q+vec*cos(a)*diam*d/focal*(1.15-.72*i/13))
            b.vein(path,r(.008,.046),pick(['151818','33251b','4a3926','514022']),4)
    for x,y,d,w,h in [(1977,140,41,51,42),(2020,109,46,45,56),(1939,115,46,33,37),(1806,73,51,42,17)]:
        for j in range(17):
            u=x+r(-w,w);v=y+r(-h,h)
            a=pos(x,y,d+1)
            q=pos(u,v,d+r(-.55,1.2))
            b.vein([a,a.lerp(q,.53)+up*.19,q],[.065,.047,.012],'39291a',5)
            for i in range(18):
                t=r(0,tau);length=r(6,19)
                c=pick(['1b2821','324023','3b4b24','273121','1c2315','43441f','56672b'])
                b.leaf(q,q+V((cos(t),r(-.9,.8),sin(t)*.55))*length*d/focal,r(.048,.15),c,n=4)
    b.apply()

def bedrock():
    b=Carving('13')
    # Anchor the lookout with broken rock and a low apron of scree.
    p=pos(1334,374,265)
    for i in range(123):
        t=r(0,tau)
        height=r(0,1)
        w=2.85-1.13*height+.52*sin(3*t)
        q=p+V((cos(t)*w,sin(t)*w,-10.6+height*10.32))
        s=r(.28,1.16)
        c=pick(['5e4352','644654','583e50','986864','926e5c','b28667'])
        if i%4==1:c=blend(c,'c6b232',height**4)
        b.stone(q,(.72*s,s,s*1.27),c,t,5,.21)
    for i in range(22):
        a=r(0,tau);d=r(2.9,5.4)
        q=p+V((cos(a)*d,sin(a)*d,-9.4))
        s=r(.48,1.24)
        b.stone(q,(s,s*.75,s*.71),'694a50',a,6,.22)
    # Scarps alongside the house footings. Darker vertical splits give way
    # to smaller ledges, terraces and wind-scoured plantings at the cornice.
    for i in range(122):
        x=r(1398,1509)
        y=356-(x-1413)*.23+sin(.29*x)*2.7
        p=pos(x,y,127.1-.036*(x-1416))
        s=r(.17,.68)
        h=r(.46,1.33)
        q=p+V((0,r(-1.2,.45),r(-6.1,.2)))
        c=pick(['4d3b49','966460','865c62','96675c','c78873','af7973'])
        b.stone(q,(s,s*1.18,h),c,r(0,pi),6,.24)
        if i%2:
            b.vein([q+up*h,q+V((.07,-s*.82,-.1)),q-up*h*1.76],
                   [.018,.041,.012],tint(c,.54),4)
            b.stone(q+up*h,(s*.69,s*.9,.19),pick(['726526','9ca52d','b7b53a']),r(0,pi),5,.18)
    b.apply()

def margin():
    b=Carving('10')
    # Tangled wildflower patches break the hard turn in the foreground bank.
    for x,y,w,h,n in [(1149,416,24,37,187),(1171,445,30,29,217),(1012,416,29,17,119),
                      (1097,354,19,9,72),(1209,332,15,7,56),(942,358,24,11,65)]:
        for i in range(n):
            a=r(0,tau);q=sqrt(r(0,1))
            u=x+cos(a)*w*q;v=y+sin(a)*h*q
            h0=hit('10',u,v)
            if not h0:continue
            p,normal,idx=h0
            if p.y>340:continue
            light=.66+.23*cos(.21*u+.08*v)
            s=survey(p)[2]/focal
            c=tint(pick(['ad9b2f','bba533','c9ae37','e3c138','edbd46','a38321']),light)
            size=r(1.4,4.9)*s
            b.stone(p,(size*.94,size*.75,size*.38),c,r(0,pi),5,.26)
            for j in range(4):
                e=V((r(-.46,1.03),r(-.62,.35),r(.71,1.21)))*size
                b.vein([p,p+e*.56+up*.032,p+e],[s*.28,s*.64,s*.03],
                       [tint(c,.41),c,tint(c,1.47)],3)
            if i%3==0:
                b.stone(p+e,(s*1.14,s*.89,s*.84),pick(['ffe2a1','fff6c1','fe9922','f37526']),0,5)
    for i in range(198):
        x=r(1143,1193)
        y=447+10*sin(.18*x)+.82*(x-1161)+r(-8,6)
        h=hit('10',x,y)
        if not h:continue
        p,n,_=h
        s=r(.077,.55)
        b.stone(p+n*s*.12,(s,s*.91,s*.73),pick(['83645a','886e5e','a98a70','d1ad80']),r(0,pi),5,.13)
    b.apply()

def mineral():
    # Hairline mica fissures follow the existing exposed high ridges. Split a
    # strand when the ray would cross to the next blade, leaving air gaps clear.
    for k,count,bounds,pal in [
        ('04',523,(-10,485,-20,337),['897985','b4a096','584d5e','c9ad9e']),
        ('05',808,(372,1033,-30,254),['ebe6ff','c1dbfe','49b9dc','98bbeb','5475a8']),
        ('06b',296,(498,977,109,236),['aeccfb','e8dbfd','4ca8c1']),
        ('03',233,(1253,1490,-30,207),['eddbff','eee8fc','ab9eda'])]:
        b=Carving(k)
        for j in range(count):
            x,y=r(*bounds[:2]),r(*bounds[2:])
            if k=='04':
                dx=r(9,44);dy=dx*r(.26,1.2)
            elif k=='03':
                dx=r(-18,1);dy=r(9,34)
            else:
                dx=(781-x)*r(.014,.15);dy=r(7,37)
            pts=[]
            for i in range(8):
                t=i/7
                h=hit(k,x+t*dx+1.08*sin(t*pi),y+t*dy-.55*sin(t*tau))
                if not h:break
                p,n,_=h
                if pts and (p-pts[-1]).length>max(2.4,.013*p.y):break
                pts.append(p+n*(.076*p.y/focal))
            if len(pts)<4:continue
            size=r(.11,.51)*pts[0].y/focal
            c=pick(pal)
            b.vein(pts,[size*(.07+sin(t*pi/(len(pts)-1))) for t in range(len(pts))],c,4,.67)
        b.apply()
