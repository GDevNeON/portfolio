"""Additional carving for the large contours visible at the inspection camera."""
from workshop import *

def supports():
    b=Carving('13')
    # Jointed basalt descends from the garden, with a wider toe inside the riverbed.
    for j in range(27):
        t=j/26
        x=1417+125*t; y=351-26*t-6*sin(t*pi)+r(-2.8,2.8)
        p=pos(x,y,131-5*t+r(-.8,.66))
        width=r(.48,1.07)
        base=V((p.x-.34,p.y,-10))
        shade=r(.74,1.1)
        palette=['44334a','584059','76505d','8b6162','976a69','b97c6d','e2b98c']
        rows=[]
        a0=r(0,1.5)
        front=r(.74,1.9)
        for k,(u,size) in enumerate([(0,2.8),(.57,1.71),(.80,1.43),(.93,1.16),(.98,1.19),(.994,.97),(1,.86)]):
            q=base.lerp(p,u)
            row=[]
            for i in range(7):
                a=a0+tau*i/7
                z=r(-.1,.12)
                pt=q+V((cos(a)*width*size,sin(a)*front*size,z))
                light=.89+.11*sin(a*3)-.18*cos(a)+.08*sin(a*11)
                row.append(b.pt(pt,tint(palette[k],light*shade)))
            rows.append(row)
        b.rings(rows)
        for i in range(6):
            a=p+V((r(-.43,.41),-front*r(.58,1.11),r(-1.23,.15)))
            s=r(.1,.35)
            b.stone(a,(s,s,s*r(.69,1.63)),pick(['876466','734e5d','cf9d7a']),r(0,pi),5,.25)
        for i in range(3):
            q=p+V((r(-.53,.51),-front*.84,r(0,.35)))
            c=pick(['42602b','96a322','66852d','ada118','cad236'])
            b.stone(q,(.52,.48,.24),c,r(0,pi),7,.25)
            for l in range(6):
                v=V((r(-.71,.77),r(-.68,.06),r(-.11,.86)))
                b.leaf(q,q+v,r(.06,.19),tint(c,r(.49,1.27)),roll=r(-1,1),n=4)
    # Small lookout on the original outer palace spur.
    p=pos(1334,374,265)
    for j in range(8):
        u=r(-1.9,1.8);v=r(-1.4,1.4)
        a=p+V((u,v,-4.1-r(.1,2.7)))
        b.stone(a,(1.42,1.6,4.8),pick(['6c5558','9b847b','795954']),r(0,pi),6,.15)
    rows=[]
    for h,w,c in [(-3,1.44,'8e8870'),(-1.3,1.26,'dfc190'),(0,.93,'b5a4a9'),(.21,.81,'ead5c8'),
                  (3.66,.57,'fff8ec'),(3.78,.83,'776482'),(4.02,.85,'cee3f8'),(4.14,.51,'594981'),
                  (4.71,.51,'fff3b6'),(4.84,1.11,'536bb7'),(6.35,.06,'31438b')]:
        rows.append([b.pt(p+V((w*cos(tau*i/12),w*sin(tau*i/12),h)),tint(c,.87-.32*cos(tau*i/12))) for i in range(12)])
    b.rings(rows)
    b.vein([p+up*6,p+up*7],[.058,.017],'fddeaf')
    b.apply()

def puff():
    b=Carving('02')
    for cx,cy,d,w,h in [(441,61,2030,64,51),(511,77,2015,48,32),(1017,62,2026,62,32),
                        (1094,92,2070,70,35),(1182,119,2130,59,14),(1507,87,2040,53,26)]:
        for j in range(46):
            x=r(-1,1)
            y=r(-.6,.84)*(1-x*x)
            radius=r(4,21)*(1-.46*abs(x))
            s=d/focal
            p=pos(cx+w*x,cy+h*y,d+r(-58,98))
            q=r(.0,.54)
            rows=[]
            base=blend('edcde1','f6ddef',q)
            for i in range(9):
                a=(i/8-.5)*pi*.986
                row=[]
                for k in range(12):
                    t=tau*k/12
                    v=V((cos(a)*cos(t)*1.32,cos(a)*sin(t),sin(a)*(.83+.17*cos(t*3+j))))
                    c=blend(base,'fffefd',min(1,max(0,.51+v.z*.34-.11*v.x-.4*y)))
                    row.append(b.pt(p+s*radius*r(.95,1.07)*v,c))
                rows.append(row)
            b.rings(rows)
    b.apply()

def highcity():
    b=Carving('12')
    for x,y,w,d in [(777,235,5,517),(796,237,4,519),(815,219,7,515),(827,231,4,516),(842,224,5,516),(852,237,3,518)]:
        p=pos(x,y,d)
        h=w*d/focal
        rows=[]
        for z,radius,c in [(-2.6,.71,'887cbd'),(-.34,.65,'eee5f8'),(-.18,.72,'fff4fa'),
                            (0,.78,'a3afea'),(.24,.78,'686ed3'),(1.26,.07,'838dec')]:
            rows.append([b.pt(p+V((radius*cos(tau*i/9),radius*sin(tau*i/9),z))*h,
                              tint(c,.93-.32*cos(tau*i/9))) for i in range(9)])
        b.rings(rows)
        b.vein([p+up*h*1.15,p+up*h*1.76],[h*.058,h*.018],'fff4d4',4)
        for j in (-1,0,1):
            q=p+V((j*.29,-.59,-1.17))*h
            b.vein([q,q+up*h*.44],[h*.088,h*.052],'6963a5',5)
    b.apply()
