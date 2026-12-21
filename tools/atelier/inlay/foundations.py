"""Seat the high palace on stepped bedrock below the existing original drums."""
from workshop import *

def footings():
    b=Carving('13')
    # The supports overlap the existing plinths. Cross sections are in
    # metres in plan; no dependence on screen axes or a view matrix.
    locations=[(86.35,219,22.1,2.12),(90.25,219,24.7,2.63),(94.71,219,29.2,2.34),
               (97.73,219,31.8,1.97),(92.95,200,32.9,8.85),(75.72,184,25.02,3.73),
               (84.54,190,27.25,5.5),(92.32,180,23,7.92),(97.3,165,23.8,10.4),
               (79.54,152,28.1,7.83),(75.87,133,25.8,6.92),(82,146,28.,8.6),
               (106.9,190,27.3,12.4),(119,182,27.3,13.7)]
    for j,(x,y,z,w) in enumerate(locations):
        rows=[];segments=20 if w>4 else 13
        colors=['283645','3c4257','53455d','735760','755b68','c39580','ffe7c4','e9dbcb']
        for k,(height,radius) in enumerate([(-13,1.92),(-7,1.77),(1,1.55),(z-8,1.29),
                                           (z-2.3,1.04),(z-1.58,1.09),(z-.67,.97),(z,.99)]):
            row=[]
            for i in range(segments):
                a=tau*i/segments
                q=radius*w*(1+.068*sin(5*a+j)+.041*cos(3*a))
                p=V((x+q*cos(a),y+q*sin(a),height+(.18 if k<6 else .033)*cos(3*a+j)))
                c=tint(colors[k],.91-.24*cos(a)+.095*sin(i*45))
                row.append(b.pt(p,c))
            rows.append(row)
        b.rings(rows)
        for i in range(segments):
            a=tau*i/segments
            for h in (z-1.64,z-.68):
                path=[V((x+1.065*w*cos(t),y+1.065*w*sin(t),h)) for t in (a,a+pi/segments,a+tau/segments)]
                b.vein(path,.085,'d6ab82' if h>z-1 else 'ab7973',5)
            if i%2==0:
                q=V((x+w*cos(a)*1.31,y+w*sin(a)*1.31,z-8))
                b.stone(q,(w*.21,w*.28,w*.48),pick(['af7e72','806054','806372']),a,7,.18)
    b.apply()
