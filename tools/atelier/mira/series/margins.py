"""Fill geometry that only becomes visible past the east edge on camera travel."""
import numpy as np
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from random import Random
from math import sin,cos,tau

# Camera-space ranges only choose seeds. Roots attach to actual triangles.
edges={
 'A05':('24 • Refuge',.920,.55,360,11,8,.17,['415723','59772c','81933b','3c5223','354724']),
 'A06':(('10 | Last step | cut bank','09 | Moor | middleground'),.90,.756,850,10,13,.038,['3d4322','333a22','606039','323721','4b4c23']),
 'A08':('15 | Ridge | blue shadows',.945,.60,730,11,21,.33,['0a2448','10375a','105053','173759','0a2348']),
 'A09':('13 | Road | uncut',.883,.878,285,8,12,.14,['17292f','132536','1e4039','1b3643','16343f'])
}
def dress(sc,id,collection):
    prefix,x0,y0,count,blades,size,aspect,palette=edges[id]
    name={'A05':'Wood sorrel','A06':'Field grass','A08':'Indigo canopy','A09':'Roadside moss'}[id]
    cam=sc.objects['Inspection | offset']
    fx,fy=np.max([(v.x/-v.z,v.y/-v.z) for v in cam.data.view_frame(scene=sc)],axis=0)
    mat=cam.matrix_world
    frame=mat.to_3x3()
    eye=cam.location
    up=V((0,0,1))
    rng=Random(605+int(id[-1]))
    r=rng.uniform
    colors=[(np.array(list(bytes.fromhex(c)))/255)**2.2 for c in palette]
    deps=bpy.context.evaluated_depsgraph_get()
    banks=[]
    for ob in sc.objects:
        if ob.name.startswith(prefix):
            assert ob.matrix_world.is_identity
            banks.append(BVHTree.FromObject(ob,deps))
    assert banks
    pts=[];tris=[];ink=[]
    def shell(rings,tone):
        count=len(rings[0])
        start=len(pts)
        for row,ring in enumerate(rings):
            for i,v in enumerate(ring):
                pts.append(tuple(v))
                ink.append(tone*(.47+row*.29)*(.8+.39*cos(tau*i/count+.9)))
                a=start+row*count+i;b=start+row*count+(i+1)%count
                if row:tris.extend([(a-count,b-count,b),(a-count,b,a)])
        last=start+(len(rings)-1)*count
        for j in range(1,count-1):tris.extend([(start,start+j+1,start+j),(last,last+j,last+j+1)])
    def leaf(root,delta,wide,color):
        length=delta.length
        axis=delta.normalized()
        x=axis.cross(V((r(-.25,.25),-1,r(-.21,.21)))).normalized()
        y=axis.cross(x)
        rings=[]
        for t,k in [(0,.18),(.45,.92),(.74,.82),(1,.044)]:
            p=root+delta*t+up*(.18*length*sin(t*3.14159))
            rings.append([p+x*(k*wide),p+y*(k*wide*.53),p-x*(k*wide),p-y*(k*wide*.20)])
        shell(rings,color)
    # Carry the ground past the two camera frusta. The crest meets the old
    # grass bank behind the nearer flowers. Keep the footing fully closed.
    extension=False
    if id=='A09':
        direction=frame@V(((2*.958-1)*fx,(1-2*.984)*fy,-1))
        p=eye+direction*14.26
        rings=[]
        for h,k in [(-1.15,.86),(-.28,1),(.05,.96),(.113,.73)]:
            ring=[]
            for j in range(17):
                a=tau*j/17
                ring.append(p+V((1.48*k*cos(a),1.65*k*sin(a),h+.024*sin(4*a))))
            rings.append(ring)
        shell(rings,np.array([.006,.016,.024]))
        banks.append(BVHTree.FromPolygons(pts,tris,all_triangles=True))
        extension=True
    rooted=0
    for _ in range(count):
        u=r(x0,1.012)
        v=r(y0,1.036)
        ray=(frame@V(((u*2-1)*fx,(1-v*2)*fy,-1))).normalized()
        hits=[t.ray_cast(eye,ray) for t in banks]
        found=[x for x in hits if x[0] is not None]
        if not found:continue
        p,n,_,d=min(found,key=lambda x:x[3])
        if n.dot(ray)>0:n=-n
        if id=='A05' and n.z<-.46 and r(0,1)<.44:continue
        if id=='A06' and n.z<.55:continue
        unit=2*fx*d/sc.render.resolution_x
        rooted+=1
        tone=rng.choice(colors)*r(.66,1.16)*(.92+.20*sin(p.x*8+p.y*5+p.z*6))
        if id=='A08':
            # Place the crown in front of the support face on short branches.
            stem=(n*.7+up*.45)*unit*r(4,21)
            leaf(p-n*unit,stem+n*unit,unit*1.8,tone*.42)
            p+=stem
        for j in range(blades):
            t=tau*j/blades+r(-.4,.4)
            h=size*unit*r(.44,1.36)
            fan=V((cos(t)*.7,sin(t)*.6,r(.25,.82)))
            if id=='A06':fan=V((r(-.84,.05),r(-.21,.16),r(.52,1.24)))
            elif id=='A08':fan.z+=r(-.88,.07)
            direction=(fan+n*.37).normalized()
            leaf(p-n*unit*.46,direction*h,h*aspect*r(.62,1.1),tone*r(.62,1.26))
    assert rooted>10,(id,rooted)
    m=bpy.data.meshes.new(name)
    m.from_pydata(pts,[],tris)
    m.update()
    attr=m.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',np.column_stack((ink,np.ones(len(ink)))).astype('f4').ravel())
    m.materials.append(bpy.data.materials['Mira | '+id+' | highlights'])
    obj=bpy.data.objects.new('Mira | '+name,m)
    collection.objects.link(obj)
    obj['Root contacts']=rooted
    return dict(name=obj.name,contacts=rooted,extendedGround=extension,vertices=len(pts))
