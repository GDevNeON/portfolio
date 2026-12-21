"""Build freestanding solids and site geometry from the coloured Blender studies.
No input textures, depth maps, projected decals or camera-facing constraints."""
import sys, json, math, random
from pathlib import Path
import bpy, bmesh, numpy as np
from mathutils import Vector
from math import sin, cos, pi, tau

def values(collection,prop,width,dtype=np.float32):
    a=np.empty(len(collection)*width,dtype=dtype)
    collection.foreach_get(prop,a)
    return a.reshape((-1,width))

def edges_used(m):
    loop_edges=values(m.loops,'edge_index',1,np.int32).ravel()
    return np.bincount(loop_edges,minlength=len(m.edges))

def new_geometry(o,co,colour,loops,starts,smooth):
    before=o.data
    attr=before.color_attributes[0]
    name=before.name
    mesh=bpy.data.meshes.new(name+' | body')
    mesh.vertices.add(len(co))
    mesh.vertices.foreach_set('co',np.asarray(co,dtype=np.float32).ravel())
    mesh.loops.add(len(loops))
    mesh.loops.foreach_set('vertex_index',np.asarray(loops,dtype=np.int32))
    mesh.polygons.add(len(starts))
    mesh.polygons.foreach_set('loop_start',np.asarray(starts,dtype=np.int32))
    mesh.polygons.foreach_set('use_smooth',np.asarray(smooth,dtype=np.bool_))
    mesh.update(calc_edges=True)
    ink=mesh.color_attributes.new(name=attr.name,type=attr.data_type,domain='POINT')
    ink.data.foreach_set('color',np.asarray(colour,dtype=np.float32).ravel())
    for mat in before.materials: mesh.materials.append(mat)
    o.data=mesh
    if before.users==0: bpy.data.meshes.remove(before)
    mesh.name=name
    if np.any(edges_used(mesh)!=2):
        raise ValueError('Boundary remains on '+o.name)
    # Face winding on thin leaves can be inconsistent in the input studies.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

def channels(m):
    attr=m.color_attributes[0]
    assert attr.domain=='POINT'
    return (values(m.vertices,'co',3), values(attr.data,'color',4),
        values(m.loops,'vertex_index',1,np.int32).ravel(),
        values(m.polygons,'loop_start',1,np.int32).ravel(),
        values(m.polygons,'use_smooth',1,np.bool_).ravel())

def make_sky(sc,o,borders):
    # Continue the hand-coloured patch along great circles to the opposite
    # pole. No flat back wall or open edge when looking away from the subject.
    m=o.data
    p,col,loops,starts,smooth=channels(m)
    center=np.array(o.matrix_world.inverted()@sc.camera.location)
    radial=p-center
    distance=np.linalg.norm(radial,axis=1)
    radius=min(sc.camera.data.clip_end*.8,np.percentile(distance,90)*1.07)
    radial/=distance[:,None]
    front=np.array(sc.camera.matrix_world.to_quaternion()@Vector((0,0,-1)))
    p=center+radial*radius
    boundary,links=np.unique(borders.ravel(),return_inverse=True)
    links=links.reshape((-1,2))
    n=len(boundary)
    forward=radial[boundary]@front
    angles=np.arccos(np.clip(forward,-1,1))
    transverse=radial[boundary]-forward[:,None]*front
    transverse/=np.linalg.norm(transverse,axis=1)[:,None]
    points=[p]; pigments=[col]; rings=[]
    last=boundary
    # The horizon colour is sampled from the original vertex pigments only.
    base=np.median(col,axis=0)
    for i in range(1,27):
        f=i/27
        angle=angles+(pi-angles)*f
        direction=transverse*np.sin(angle[:,None])+front*np.cos(angle[:,None])
        points.append(center+direction*radius)
        c=col[boundary].copy()
        c[:,:3]=c[:,:3]*math.exp(-8*f)+base[:3]*(1-math.exp(-8*f))*(1-.32*direction[:,2,None])
        pigments.append(c)
        new=len(p)+(i-1)*n+np.arange(n)
        a,b=links.T
        rings.append(np.stack([last[a],last[b],new[b],new[a]],axis=1))
        last=new
    pole=len(p)+26*n
    points.append((center-front*radius)[None,:])
    pigments.append(base[None,:])
    cap=np.stack([last[a],last[b],np.full(len(a),pole)],axis=1)
    quads=np.concatenate(rings)
    new_geometry(o,np.concatenate(points),np.concatenate(pigments),
        np.concatenate([loops,quads.ravel(),cap.ravel()]),
        np.concatenate([starts,len(loops)+4*np.arange(len(quads)),len(loops)+quads.size+np.arange(len(cap))*3]),
        np.concatenate([smooth,np.ones(len(quads)+len(cap),dtype=bool)]))
    o['Atmosphere']='Continuous sky sphere with closed polar return'
    o.visible_shadow=False

def close_site(sc,o,num,*,salt_gorge=False):
    m=o.data
    use=edges_used(m)
    if np.all(use==2): return 0
    assert np.all((use==1)|(use==2)),o.name
    edges=values(m.edges,'vertices',2,np.int32)
    boundary=edges[use==1]
    if o.name.startswith(('01 • Upper air','00 • Salt air','01 | Windward cloud','01 | The high blue','01 | Aerial vault','01 | Wheeling cloud')):
        make_sky(sc,o,boundary)
        return len(boundary)
    p,col,loops,starts,smooth=channels(m)
    # Connected components, not material groups. Retain closed pieces untouched.
    label=np.arange(len(p),dtype=np.int32)
    for _ in range(64):
        a,b=label[edges[:,0]],label[edges[:,1]]
        if np.array_equal(a,b): break
        np.minimum.at(label,np.maximum(a,b),np.minimum(a,b))
        label=label[label]
    else: raise ValueError('Connectivity '+o.name)
    active=np.isin(label,np.unique(label[boundary]))
    old=np.flatnonzero(active)
    idx=np.full(len(p),-1,dtype=np.int32)
    idx[old]=np.arange(len(old))+len(p)
    keys,part=np.unique(label[old],return_inverse=True)
    q=p[old].copy()
    lo=np.full((len(keys),3),np.inf)
    hi=-lo
    np.minimum.at(lo,part,q)
    np.maximum.at(hi,part,q)
    span=hi-lo
    # Depth is local to the material and the piece. Tiny paint flecks
    # become asymmetric mineral chips, blades acquire a keel and a root.
    mid=(lo+hi)*.5
    sizes=np.sort(span,axis=1)
    depth=np.maximum(sizes[:,1]*.21,sizes[:,2]*.036)
    direction=np.zeros((len(keys),3))
    direction[:,1]=1
    horizontal=span[:,2]<np.minimum(span[:,0],span[:,1])*.43
    direction[horizontal]=[0,0,-1]
    numid=o.name.split(' ')[0]
    ground={
      1:{'07':28,'08':17,'09':4,'10':18,'16':5,'21':16,'32':4},
      2:{'12':3.7},3:{'10a':.14},4:{'11':16,'12':1.65},
      5:{'20':3.5,'21':.36,'39':2.1},6:{'09':2.8,'10':2.35}
    }.get(num,{}).get(numid)
    prominent=sizes[:,2]>(7 if num==1 else 1.8)
    if ground is not None:
        depth[prominent]=np.minimum(ground,sizes[prominent,2]*.51)
        direction[prominent]=[0,0,-1]
    if salt_gorge and numid not in ('12','00'):
        # Thin mineral facets need shallow backs. Flare the host rock away
        # from the skylight so the inner lip stays open all the way through.
        depth*=.31 if numid in ('03','04','05','06','07') else .57
        if numid=='07':
            direction[:,0]=np.where(mid[:,0]<1.55,-.68,.87)
            direction[:,2]=.34
    if num==6 and numid in ('09','10') and len(keys)>50:
        # Meadow blades are curved across the wind, not parallel strips.
        phase=mid[:,0]*47+mid[:,1]*23
        direction[:,0]=np.cos(phase)*.55
        direction[:,1]=.56+np.sin(phase)*.24
        direction[:,2]=-.22
        depth=np.maximum(.0015,np.minimum(.024,sizes[:,1]*.44))
    mass=(.91+.1*np.sin(q[:,0]*.93+q[:,1]*.73)+.06*np.cos(q[:,2]*1.14))[:,None]
    q+=direction[part]*np.maximum(.00014,depth[part,None])*mass
    q+=(mid[part]-p[old])*np.where(prominent[part,None],.008,.131)
    if num==6 and numid in ('09','10') and len(keys)==1:
        # Erode along the local grade. A flaring toe avoids a cut-off
        # vertical wall below the turf at either end of the ridge.
        q[:,0]*=1.48
        q[:,1]+=1.56*(q[:,1]-mid[0,1])
        q[:,2]-=1.45+.27*np.sin(q[:,0]*3.2)
    back=col[old].copy()
    back[:,:3]*=np.array([.43,.51,.64])
    # Mirror topology only on open shells, connect every boundary half-edge
    # to the newly shaped underside. No duplicate coincident polygons.
    chosen=active[loops[starts]]
    lengths=np.diff(np.append(starts,len(loops)))[chosen]
    reverse=idx[loops[active[loops]]][::-1]
    assert len(reverse)==sum(lengths)
    offsets=np.cumsum(np.r_[0,lengths[::-1]])[:-1]
    seams=np.column_stack((boundary,idx[boundary[:,::-1]]))
    new_geometry(o,np.concatenate([p,q]),np.concatenate([col,back]),
      np.concatenate([loops,reverse,seams.ravel()]),
      np.concatenate([starts,len(loops)+offsets,len(loops)+len(reverse)+np.arange(len(seams))*4]),
      np.concatenate([smooth,smooth[chosen][::-1],np.zeros(len(seams),dtype=bool)]))
    o['Built returns']=len(keys)
    return len(boundary)

# World library. Site origin, two footprint radii, crown and bed elevations.
# Keep the approach to each subject clear. The large seaward faces continue
# underwater, and the levitating islands have their own independent keels.
SITES={
 1:('16 • Court',[(92,155,48,57,18,-32),(61,95,39,56,13,-25),
      (-98,158,52,42,10,-26),(113,408,32,77,-11,-43),(156,605,41,64,-10,-39),
      (-177,940,174,224,0,-51),(-267,1298,301,320,3,-85),
      (-197,590,91,103,-8,-63),(-280,788,111,161,-7,-78),(-258,448,94,117,-9,-41)]),
 2:('06 • Toe',[(0,48,39,60,-1.1,-18),(-17,36,8,22,18,-9),
      (20,37,10,22,20,-11),(-8,65,7,12,.38,-8),(9,84,15,14,4,-10)]),
 3:('07 • Outcrop',[(-1,15,13,15,-4,-43),(6,22,5,5,-6,-38),
      (-84,219,120,77,-4,-165),(89,247,86,92,-29,-141)]),
 4:('12 • Quay',[(-.1,10,10,6.8,-1.19,-6),(-5,6,6,6,-1,-4),(5,5,6,6,-1,-5)]),
 5:('24 • Refuge',[(-7,15,6,13,-1.8,-14),(14,24,8,14,-1.6,-10),
      (-23,58,10,33,-1.5,-16),(29,59,17,40,-1.4,-18),(-4,113,22,19,-2.1,-15)]),
 6:('09 | Moor | middle',[(0,-7,8,6,-2.27,-7),(-.2,-1.3,9,6,-3.15,-9),
      (0,4,10,5,-4.6,-12),(0,-11,5,3,-1.69,-4.4)]),
 7:('05 | Below',[(-3.1,5.5,1.66,1.56,.98,-3.52),(-8.3,10,2.1,1.6,.4,-2.9)]),
 8:('10 | Hillside',[(0,2,12,4,-1.45,-8.5),(-1,-6.8,9,3,-2.7,-8.3),
      (-1,12.4,5.5,7,-.48,-7.6),(-11,13,5.8,5.4,-.1,-8.6),(5,14,4.2,5.8,-.5,-7.6)]),
 9:('05 | Great keep | cold wall',[(-3.1,7.1,2.38,3.1,-.42,-6.4),(-10.4,16,3.1,3.4,-2.15,-8.5),
      (6.4,1.5,3.05,2.8,-3.13,-7.4),(-6,-4,3.2,2.5,-3.95,-7.1),(1,-10,4,2,-3.5,-6.1),
      (1.9,-13,4.55,3.4,-3.36,-8.2),(-5.55,-7.2,2.19,3.01,-3.59,-6.9),
      (5,-7.3,2.18,4,-2.91,-8.1),(5.32,-3.22,2.77,4.38,-2.99,-7.2),
      (.05,2,2.12,2.35,-4.06,-8),(9.3,6,2.65,3.54,-2.56,-8.9),
      (-9.9,10,3.54,5.4,-1.74,-8.82),(5.97,10.2,1.32,3.23,-2.88,-7.1),
      (-11.67,15.7,2.29,3.3,8.89,-5.22),(-10.54,13.69,1.86,4.2,4.98,-4.1),
      (-8.03,12.21,1.41,2.41,3.86,-4.35),(11.74,8.6,1.32,1.92,5.43,1.85),
      (9.36,5.88,.73,1.76,-.19,-3.74),(6.17,12.62,.38,1.02,7.56,-4.23),
      (5.71,10.69,.21,.94,5.41,-2.84),(-3.51,2.68,2.91,2.26,-1.34,-5.1)])
}
VIEWS={
 1:[((38,450,41),(-86,650,28),62),((163,274,87),(85,156,35),57)],
 2:[((-.9,20,2),(1.36,21.7,.91),74),((2,37,6),(0,21,2),68)],
 3:[((10,18,4),(0,22,1),65),((-5,32,7),(1,19,0),64)],
 4:[((1.65,14.65,.76),(-.04,15.55,.36),53),((.64,17.2,.68),(-.04,15.55,.4),47)],
 5:[((-35,46,13),(1,61,16),62),((25,89,26),(0,58,15),71)],
 6:[((17,-9,6),(0,5,2.7),76),((-11,25,8),(0,4,2.8),73)],
 7:[((9,-.5,5),(-3,5,1),72),((3.5,17,1.3),(-3,5,1.3),62)],
 8:[((2.1,13.1,6.2),(-1.2,15.7,2.5),74),((-3,22,5),(-1.3,15,2.5),61)],
 9:[((9,-4,3.2),(-3,7,3.4),72),((-1,23,10),(-3,6,2),72)]
}

def footholds(sc,i):
    label,sites=SITES[i]
    source=next(o for o in sc.objects if o.name.startswith(label))
    attr=source.data.color_attributes[0]
    palette=values(attr.data,'color',4)
    order=palette[:,:3].sum(axis=1).argsort()
    rng=random.Random(340*i)
    for idx,(x,y,rx,ry,top,bottom) in enumerate(sites):
        pts=[]; faces=[]; tint=[]
        suspended=i in (7,9)
        profile=[(.02,.98),(.52,.96),(.76,.91),(.92,.84),(1,.73),(.96,.67),
                 (1.03,.59),(.98,.51),(.91,.45),(.9,.32),(.75,.15),(.57,.05),(.23,.012)]
        n=79
        phi=rng.random()*tau
        for k,(r,h) in enumerate(profile):
            for j in range(n):
                a=j*tau/n
                tooth=.085*sin(5*a+phi)+.047*sin(11*a+3*h)+.045*sin(24*a+phi)+rng.uniform(-.018,.018)
                radius=r*(1+tooth)*((.44+.68*h) if suspended else (1.17-.17*h))
                dx=radius*cos(a)+.17*(1-h)*sin(phi)
                dy=radius*sin(a)+.22*(1-h)*cos(phi)
                dz=h+min(.035,h*.2,(1-h)*.5)*(sin(4*a+phi)+tooth)
                pts.append((x+rx*dx,y+ry*dy,bottom+(top-bottom)*dz))
                p=.18+.25*h+.055*sin(a*4+phi)+.025*tooth
                c=palette[order[int(np.clip(p,.04,.82)*len(order))]].copy()
                c[:3]=(.4*c[:3]+.6*palette[order[int(.37*len(order))]][:3])*(.34+.51*h+tooth)*np.array([.83,.91,1.07])
                if i==9:
                    c[:3]=(.4*c[:3]+np.array([.064,.18,.28]))*(.64+.29*h+.64*tooth)
                if i==3 and idx>=2:
                    c[:3]=np.array([.178,.312,.384])*(.58+.51*h+tooth)
                tint.append(c)
                if k:
                    b=k*n+j; d=k*n+(j+1)%n
                    faces.append((b-n,b,d,d-n))
        faces.extend([tuple(range(n)),tuple(reversed(range(len(pts)-n,len(pts))))])
        m=bpy.data.meshes.new('Site | stone roots %02d'%(idx+1))
        m.from_pydata(pts,[],faces)
        m.update()
        ink=m.color_attributes.new(name=attr.name,type=attr.data_type,domain='POINT')
        ink.data.foreach_set('color',np.asarray(tint,dtype=np.float32).ravel())
        m.materials.append(source.data.materials[0])
        sc.collection.objects.link(bpy.data.objects.new(m.name,m))


def sculpt(sc,i):
    # Continuous rolling basin plus irregular outcrops. Sample in world space.
    geo={
        1:('29 • Apron',0,370,1870,-24,12),2:('06 • Toe',0,24,78,-6,2),
        3:('07 • Outcrop',0,77,475,-58,23),4:('11 • Sea',0,12,1650,-.84,.022),
        5:('24 • Refuge',0,55,273,-6.7,3),6:('09 | Moor | middle',0,2,43,-5.2,1.35),
        8:('10 | Hillside',0,8,52,-3.62,1.56)
    }
    if i in geo:
        prefix,x,y,r,z,h=geo[i]
        source=next(o for o in sc.objects if o.name.startswith(prefix))
        a=source.data.color_attributes[0]
        palette=values(a.data,'color',4)
        palette=palette[palette[:,:3].sum(axis=1).argsort()]
        pts=[]; colours=[]; faces=[]
        n=211
        for v in range(n):
            for u in range(n):
                xx=(u-105)/105
                yy=(v-105)/105
                xx*=abs(xx); yy*=abs(yy)
                f=.5*sin(xx*28+cos(yy*34))+.25*cos(yy*49-15*xx)+.1*sin(yy*131+xx*193)+.062*cos(xx*411+yy*131)
                k=math.hypot(xx,yy)
                ht=z+h*(f+(.61*k if i not in (4,6,8) else 0))
                if i==6:
                    ht-=max(0,yy)*12
                    ht+=min(2.2,max(0,(-yy-.07)*10))*math.exp(-4*xx**2)
                    # Wind-scoured saddle beneath and around the painted moor.
                    east,north=x+r*xx,y+r*yy
                    field=math.exp(-((north+2.4)/16)**4-(east/17)**4)
                    ripple=.19*sin(2.89*east+.91*north)+.14*cos(north*1.82+east*.49)
                    ledge=-2.48-.24*north+.42*f+ripple
                    raw=max(ht,field*ledge+(1-field)*ht)
                    # Keep the approach clear. Behind the traveller the low
                    # saddle rises to the lee turf before falling to the valley.
                    ledge_top=-2.16-.235*north+.37*f+.14*ripple
                    margin=math.exp(-((north-1.2)/6.7)**4-(east/11.8)**4)
                    ceiling=-.175*(north+18)+.49*min(1,abs(east)/7.2)
                    ht=min(ceiling,raw+(ledge_top-raw)*margin)
                    ht+=min(1,max(0,(abs(east)-.341*(north+18))/2.2))*margin*.52
                    # Hold the new land below the near lip of the moor. The
                    # survey camera is at y=-18, its lower slope is -0.1875.
                    if north<-.55:
                        blend=min(1,(-north-.55)/3)
                        limit=-.205*max(0,north+18)-.32
                        ht+=blend*(min(ht,limit)-ht)
                if i==5:
                    # A wet channel winds between two broken forest banks.
                    east,north=x+r*xx,y+r*yy
                    setback=abs(east-1.14*sin(.12*north))-4.2
                    if setback>0:
                        s=min(1,setback/6)*math.exp(-((north-37)/92)**4-(east/72)**4)
                        shelf=-1.15+.68*f+.61*sin(.253*east+.26*north)+.31*sin(east*1.13)
                        if north>0 and abs(east)<.65*north:
                            shelf=min(shelf,-.97-.057*north)
                        ht=max(ht,ht*(1-s)+s*shelf)
                if i==8: ht-=max(0,yy)*11+1.8
                pts.append((x+r*xx,y+r*yy,ht))
                c=palette[int(len(palette)*(.39+.22*f))].copy()
                if i==4:
                    # Match the shallows at the quay and fade to cobalt.
                    far=min(1,math.hypot(xx,yy)*8)
                    c[:3]=np.array([.055,.475,.76])*(1-.59*far)*(.99+.032*f)
                else:c[:3]*=np.array([.47,.6,.75])*(.82+.46*f)
                if i==6:
                    c[:3]=np.array([.091,.115,.055])*(.86+.43*f+.07*cos(19*east))
                if i==5 and setback>0:
                    c[:3]=np.array([.122,.172,.093])*(1+.41*f)
                if i in (1,3,5,6,8):
                    # Atmospheric falloff follows physical distance across the
                    # basin. Keep the far mountains cooler than the foreground.
                    tint={1:(.46,.412,.64),3:(.24,.47,.58),5:(.34,.47,.57),6:(.17,.26,.4),8:(.16,.41,.56)}[i]
                    fog=min(.94,max(0,k-(.26 if i==6 else .055))*(2.7 if i==6 else 1.72))
                    c[:3]=(1-fog)*c[:3]+fog*np.array(tint)*(1+.21*f)
                colours.append(c)
                if u and v:
                    p=v*n+u
                    faces.append((p-n-1,p-n,p,p-1))
        edge=[*range(n-1),*range(n-1,n*n-1,n),*range(n*n-1,n*(n-1),-1),*range(n*(n-1),0,-n)]
        bottom=[]
        for j in edge:
            bottom.append(len(pts))
            pts.append((*pts[j][:2],z-h*3-14))
            colours.append(colours[j])
        for j in range(len(edge)):
            faces.append((edge[j-1],bottom[j-1],bottom[j],edge[j]))
        faces.append(tuple(reversed(bottom)))
        m=bpy.data.meshes.new('Site | continuous basin')
        m.from_pydata(pts,[],faces)
        m.update()
        ink=m.color_attributes.new(name=a.name,type=a.data_type,domain='POINT')
        ink.data.foreach_set('color',np.asarray(colours,dtype=np.float32).ravel())
        m.materials.append(source.data.materials[0])
        sc.collection.objects.link(bpy.data.objects.new(m.name,m))
    pts=[]; faces=[]; cols=[]
    def pier(x,y,rx,ry,levels,c,n=32):
        start=len(pts)
        for k,(z,radius) in enumerate(levels):
            for j in range(n):
                a=tau*j/n
                R=radius*(1+.038*cos(a*n/2))
                pts.append((x+rx*R*cos(a),y+ry*R*sin(a),z))
                f=(.88+.13*sin(k+2*j)+.21*cos(a+2.1))*(1 if k else .6)
                cols.append((*[v*f for v in c],1))
                if k:
                    b=start+k*n+j; d=start+k*n+(j+1)%n
                    faces.append((b-n,d-n,d,b))
        faces.extend([tuple(reversed(range(start,start+n))),tuple(range(len(pts)-n,len(pts)))])
    def branch(start,end,r1,r2,c=(.11,.069,.073)):
        v=Vector(end)-Vector(start)
        t=v.normalized()
        u=t.orthogonal().normalized()
        w=t.cross(u)
        k=len(pts)
        for j in range(6):
            a=j/5
            q=Vector(start)+a*v+sin(pi*a)*r1*.43*u
            for b in range(13):
                phi=tau*b/13
                f=1+.12*sin(phi*5+.36*j)
                pts.append(q+f*(r1+(r2-r1)*a)*(cos(phi)*u+sin(phi)*w))
                cols.append((*[f*component for component in c],1))
                if j:
                    l=k+j*13+b; d=k+j*13+(b+1)%13
                    faces.append((l-13,d-13,d,l))
        faces.extend([tuple(reversed(range(k,k+13))),tuple(range(len(pts)-13,len(pts)))])
    if i==1:
        # Arcade cores and spires on the return side of the palace.
        for x,y,r,z in [(94,199,9.7,35.1),(120,191,8.2,40.4),(129,191,7.3,45.4),
                        (106,191,6.5,36.1),(91,219,2.6,31),(96,219,2.3,32)]:
            pier(x,y,r,r*.88,[(6,1.4),(19,1.22),(21,1.04),(z-4,.95),(z-3.8,1.07),
                (z-3.3,1.09),(z-2.9,.88),(z-.6,.9),(z-.3,1.03),(z,1)],(.52,.43,.47))
            for j in range(16):
                a=tau*j/16
                pier(x+r*.93*cos(a),y+r*.84*sin(a),r*.063,r*.063,
                     [(z-3.6,1.19),(z-2.9,.93),(z-.67,.85),(z-.22,1.29)],(.82,.71,.62),9)
            pier(x,y,r*.95,r*.85,[(z,1.12),(z+.45,1.18),(z+.22*r,1.02),
                (z+.35*r,.79),(z+.46*r,.52),(z+.52*r,.025)],(.43,.37,.73))
            for j in range(19):
                a=tau*j/19
                xx=x+r*.97*cos(a)
                yy=y+r*.84*sin(a)
                branch((xx,yy,z+.6),(x,y,z+.52*r),.138,.045,(.76,.66,.79))
                pier(xx,yy,.19,.19,[(z-.36,.94),(z+.45,1.1),(z+.93,.46)],(.89,.83,.78),9)
        # Hillside town extends past the roof silhouettes into the valley.
        for j in range(43):
            x=-77+7.4*(j%7)+3*sin(j)
            y=530+13*(j//7)+6*cos(j)
            z=13+.093*(y-512)+1.3*sin(j)
            r=2.45+.64*sin(33*j)
            pier(x,y,r,r*.91,[(0,1.48),(z-1,1.08),(z,.89),(z+.6,1.22)],(.48,.47,.6),12)
            pier(x,y,r,r*.92,[(z+.52,1.26),(z+1,1.22),(z+2.7,.1)],(.19,.22,.46),12)
        pier(-72,605,35,54,[(-5,1.3),(9,1.1),(17,.96),(20,.78)],(.34,.34,.45),60)
        # Tiered stone terraces beneath the distant town, with balustrades
        # and windows recessed between narrow vertical ribs.
        for x,y,rx,ry,z in [(-62,522,18,10,17.78),(-39,508,16,7,13.81),
                            (-47,531,14,10,22.1),(-66,520,12.6,7,21.03),(-70,626,32,19,22.8)]:
            pier(x,y,rx,ry,[(-7,1.26),(9,1.06),(z-1.71,.93),(z-.56,1.02),(z,1.01)],
                 (.294,.289,.37),49)
            for j in range(28):
                a=j*tau/28
                xx=x+rx*cos(a); yy=y+ry*sin(a)
                pier(xx,yy,.48,.51,[(z-5,1.63),(z-3,1),(z-.4,.89),(z+.21,1)],(.57,.534,.632),7)
        for x,y,r,z in [(94,199,9.7,35.1),(120,191,8.2,40.4),(129,191,7.3,45.4),(106,191,6.5,36.1)]:
            # Leaded lancets, stone course, finial, tile seams and gilded ribs.
            for level in [z-4.64,z-6,z-13.1,z-14.2]:
                f=.972+.021*max(0,z-level-4)
                pier(x,y,r,r*.88,[(level-.22,f),(level,f+.058),(level+.28,f+.04)],(.51,.46,.534),52)
            for j in range(19):
                a=.331*j
                for h in [z-12.81,z-5.74]:
                    f=.978+.021*max(0,z-h-6)
                    u=x+r*f*cos(a); v=y+r*.88*f*sin(a)
                    pier(u,v,r*.066,r*.066,[(h,1.04),(h+3.8,.88),(h+4.28,.43),(h+4.89,.08)],(.103,.092,.199),12)
                    for w in (-.48,.48):
                        pier(u-w*sin(a),v+w*cos(a),.135,.135,[(h,.98),(h+4.16,.76),(h+4.6,.89)],(.77,.686,.656),7)
                for t in (.12,.23,.31,.39,.46):
                    f=np.interp(t,[.04,.22,.35,.46,.52],[1.187,1.033,.802,.543,.02])
                    if j==0:
                        pier(x,y,r*.95,r*.85,[(z+r*t-.08,f),(z+r*t,f+.024),(z+r*t+.1,f-.024)],(.19,.179,.403),64)
            pier(x,y,.56,.56,[(z+.466*r,1.11),(z+.537*r,1.3),(z+.57*r,.57),(z+.7*r,.1)],(.77,.58,.342),16)
        # Gnarled trunks and tapering branches under both existing canopies.
        for x,y,z,r in [(127,163,55,2.2),(43,45,48,.84)]:
            branch((x+4,y,4),(x,y,z),r*1.8,r)
            for j in range(8):
                a=tau*j/8
                end=(x-3*r+r*3.4*cos(a),y+2*r*sin(a),z+r*(1.4+sin(3*a)))
                branch((x,y,z-r*2),end,r*.84,r*.14)
        branch((127,163,53),(102,173,65),2.8,1.48)
        branch((102,173,65),(80,175,71),1.48,.29)
        branch((43,45,47),(30,44,46),.74,.19)
        for x,y,rx,ry,z in [(82,150,10.8,10.3,33),(88,126,8.1,10,31),(108,176,34,27,23),(59,109,13,20,26),(113,204,29,26,22),(-67,557,33,53,15)]:
            pier(x,y,rx,ry,[(-6,1.18),(z-9,.98),(z-3,.9),(z-2.6,1),(z-1,.98),(z,.88)],(.36,.31,.35),56)
        for j in range(19):
            a=-.22+j*.18
            x=82+10.6*cos(a); y=150+10.5*sin(a)
            pier(x,y,.81,.81,[(31,1.35),(32,1.22),(32.3,.84),(38,.71),(38.4,1.04),(39,1.13)],(.64,.55,.5),12)
        pier(82,150,11.9,11.7,[(38.75,1),(39.45,1),(39.8,.94),(43,.78)],(.16,.18,.33),56)
    if i==4:
        # Replace the broken coat with a continuous seated body. Preserve the
        # original painted material, taking pigment samples at each height.
        ocean=next(o for o in sc.objects if o.name.startswith('11 • Sea'))
        colour=ocean.data.color_attributes[0]
        rgb=values(colour.data,'color',4)
        xx,yy,zz=values(ocean.data.vertices,'co',3).T
        # Match the open sea with a smooth transition at the lateral banks.
        q=np.clip((np.abs(xx)/np.maximum(yy,1)-.34)*6.4,0,1)
        q=np.maximum(q,np.clip((17.9-yy)*.47,0,1))
        q=(q*q*(3-2*q))[:,None]
        far=np.minimum(1,np.hypot(xx,yy-12)*8/1650)
        blue=(1-.59*far[:,None])*np.array([.055,.475,.76])
        rgb[:,:3]=rgb[:,:3]*(1-q)+blue*q
        colour.data.foreach_set('color',rgb.ravel())
        original=next(o for o in sc.objects if o.name.startswith('16 • Listener'))
        prev=original.data
        old=values(prev.vertices,'co',3)
        attr=prev.color_attributes[0]
        ink=values(attr.data,'color',4)
        hull=[]; mantle=[]; shell=[]
        def section(points,radii,axis):
            offset=len(hull)
            n=48
            for j,(point,r) in enumerate(zip(points,radii)):
                center=Vector(point)
                if axis:
                    u=Vector((1,0,0));v=Vector((0,1,0))
                else:
                    t=(Vector(points[min(j+1,len(points)-1)])-Vector(points[max(j-1,0)])).normalized()
                    u=Vector((0,1,0));v=t.cross(u).normalized()
                level=np.median(ink[np.abs(old[:,2]-center.z)<.038,:3],axis=0)
                for b in range(n):
                    a=b*tau/n
                    hull.append(center+u*r[0]*cos(a)+v*r[1]*sin(a))
                    key=(.9+.17*sin(a*3+2*center.z)+.045*sin(a*38+j))
                    rgb=(.18*np.clip(level,.009,.046)+.82*np.array([.019,.018,.023]))*key
                    mantle.append((*rgb,1))
                    if j:
                        b0=offset+j*n+b; b1=offset+j*n+(b+1)%n
                        shell.append((b0-n,b1-n,b1,b0))
            shell.extend([tuple(reversed(range(offset,offset+n))),tuple(range(len(hull)-n,len(hull)))])
        profile=[(-.104,15.61,.004,.113,.11),(-.105,15.61,.036,.135,.141),
          (-.092,15.611,.117,.141,.145),(-.084,15.596,.19,.135,.154),
          (-.063,15.584,.277,.126,.149),(-.036,15.565,.347,.112,.139),
          (-.011,15.553,.402,.102,.131),(.004,15.548,.45,.092,.114),
          (.011,15.537,.49,.085,.092),(.016,15.526,.536,.075,.083),
          (.022,15.519,.572,.079,.075),(.025,15.512,.605,.061,.053)]
        section([p[:3] for p in profile],[p[3:] for p in profile],True)
        control=np.array([(-.151,15.495,.077),(-.117,15.448,.036),(-.01,15.423,.025),
                 (.065,15.425,.025),(.123,15.427,.036),(.152,15.428,.078),
                 (.17,15.43,.125),(.195,15.439,.155),(.24,15.445,.161),
                 (.28,15.453,.154),(.31,15.46,.143)])
        radii=np.array([.036,.029,.026,.026,.022,.021,.019,.02,.019,.014,.004])
        for _ in range(3):
            def relax(p):
                return np.concatenate((p[:1],np.stack([.75*p[:-1]+.25*p[1:],.25*p[:-1]+.75*p[1:]],axis=1).reshape((-1,*p.shape[1:])),p[-1:]))
            control=relax(control)
            radii=relax(radii)
        section(control,[(r,r) for r in radii],False)
        for obj in sc.objects:
            if obj.name.startswith(('14 • Bollards','Relief | 14 • Bollards')):
                coords=values(obj.data.vertices,'co',3)
                coords[:,1]+=coords[:,2]*.296
                obj.data.vertices.foreach_set('co',coords.ravel())
                obj.data.update()
        coat_material=prev.materials[0]
        attr_name,attr_type=attr.name,attr.data_type
        def oval(x,y,z,rx,ry,rz,c):
            pier(x,y,rx,ry,[(z+rz*sin(a),cos(a)) for a in np.linspace(-1.537,1.537,19)],c,38)
        def filament(start,end,r,c):
            k=len(pts)
            d=Vector(end)-Vector(start)
            u=d.orthogonal().normalized()
            v=d.normalized().cross(u)
            for j in range(10):
                f=j/9
                p=Vector(start)+f*d+Vector((0,0,r*4*sin(f*pi)))
                for b in range(6):
                    a=tau*b/6
                    pts.append(p+r*(1-.8*f)*(cos(a)*u+sin(a)*v))
                    cols.append((*c,1))
                    if j:
                        l=k+j*6+b; q=k+j*6+(b+1)%6
                        faces.append((l-6,q-6,q,l))
            faces.extend([tuple(reversed(range(k,k+6))),tuple(range(len(pts)-6,len(pts)))])
        soot=(.018,.017,.021)
        charcoal=(.037,.033,.034)
        oval(-.08,15.62,.159,.133,.151,.15,soot)
        oval(.004,15.61,.368,.086,.092,.114,(.021,.019,.024))
        oval(.023,15.5,.61,.09,.093,.088,charcoal)
        oval(.023,15.54,.61,.085,.057,.074,(.027,.026,.031))
        for s in (-1,1):
            x=.023+s*.034
            oval(-.076+s*.075,15.631,.143,.071,.112,.141,soot)
            pier(x,15.664,.031,.04,[(.016,.91),(.051,.83),(.192,.78),(.294,1),(.342,1.13),(.386,.97),(.412,.47)],soot)
            oval(x,15.695,.029,.034,.056,.027,soot)
            oval(.023+s*.017,15.596,.594,.025,.02,.018,soot)
            # Tapered pinnae tilted outward at the crown.
            head=len(pts)
            pier(.023+s*.052,15.476,.038,.038,[(.638,1.06),(.68,.94),(.713,.52),(.739,.057)],soot)
            for j in range(head,len(pts)):
                x0,y0,z0=pts[j]
                pts[j]=(x0+s*.192*(z0-.638),y0+.113*(z0-.638),z0)
        # Fuse the anatomy before transferring the pigments. This prevents
        # concentric shells and disconnected joints in the clay inspection.
        assert not [f for f in faces if min(f)<0]
        offset=len(hull)
        shell.extend(tuple(offset+j for j in f) for f in faces)
        hull.extend(pts)
        pts.clear(); faces.clear(); cols.clear()
        m=bpy.data.meshes.new('Listener | continuous coat')
        m.from_pydata(hull,[],shell)
        m.update()
        original.data=m
        m.materials.append(coat_material)
        if not prev.users:bpy.data.meshes.remove(prev)
        bpy.ops.object.select_all(action='DESELECT')
        original.select_set(True)
        bpy.context.view_layer.objects.active=original
        m.remesh_voxel_size=.0031
        m.remesh_voxel_adaptivity=0
        bpy.context.view_layer.update()
        assert 'FINISHED' in bpy.ops.object.voxel_remesh()
        m=original.data
        bm=bmesh.new()
        bm.from_mesh(m)
        for _ in range(16):
            bmesh.ops.smooth_vert(bm,verts=list(bm.verts),factor=.73,use_axis_x=True,use_axis_y=True,use_axis_z=True)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(m)
        bm.free()
        m.update()
        xyz=values(m.vertices,'co',3)
        nz=values(m.vertices,'normal',3)
        m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),dtype=np.bool_))
        m.update()
        assert len(xyz)>25000 and np.all(edges_used(m)==2)
        paint=m.color_attributes.new(name=attr_name,type=attr_type,domain='POINT')
        # Retain the existing painted blacks and place the cool side in shade.
        levels=np.array([p[2] for p in profile])
        tone=np.asarray(mantle[:len(levels)*48]).reshape(len(levels),48,4).mean(axis=1)
        rgb=np.array([np.interp(xyz[:,2],levels,tone[:,j]) for j in range(3)]).T
        fleck=.094*np.sin(350*xyz[:,0]+62*xyz[:,2]+np.cos(151*xyz[:,1]))
        rgb*=np.clip(.94+.34*nz[:,2]+.11*nz[:,0]+fleck,.49,1.5)[:,None]
        paint.data.foreach_set('color',np.column_stack([rgb,np.ones(len(xyz))]).astype(np.float32).ravel())
        # Stagger hairs over the smoothed shoulder instead of growing them
        # in rings around the original cross-sections.
        ids=np.flatnonzero((xyz[:,2]>.16)&(xyz[:,2]<.565)&(xyz[:,1]<15.64))
        fur=random.Random(621)
        for j in fur.sample(list(ids),min(2200,len(ids))):
            normal=Vector(nz[j])
            root=Vector(xyz[j])
            tip=root+normal*fur.uniform(.0021,.0059)+Vector((-.003,0,-fur.uniform(.006,.018)))
            filament(root-.002*normal,tip,fur.uniform(.00051,.00106),rgb[j])
        for s in (-1,1):
            x=.023+s*.034
            for j in (-1,0,1):
                oval(x+j*.016,15.738,.025,.011,.021,.017,charcoal)
            oval(x,15.59,.627,.015,.008,.011,(.58,.39,.088))
            oval(x,15.598,.627,.004,.003,.01,(.004,.006,.004))
            oval(x-.004,15.601,.631,.0029,.0017,.0029,(1.05,1,.87))
            filament((.023,15.618,.593),(.023+s*.015,15.614,.584),.002,(.005,.004,.006))
            for b in range(6):
                filament((.023+s*.021,15.615,.595+b*.0019),
                         (.023+s*(.112+.006*b),15.62+.005*b,.552+.014*b),.00056,(.168,.15,.14))
            pier(.023+s*.064,15.493,.021,.026,[(.671,.92),(.702,.61),(.725,.07)],(.093,.044,.039))
        oval(.023,15.617,.606,.012,.007,.008,(.17,.085,.089))
    def strand(path,radii,paint,n=7):
        # Closed tube with transported cross-sections along the centreline.
        k=len(pts)
        path=list(map(Vector,path))
        u=None
        for j,p in enumerate(path):
            tangent=(path[min(j+1,len(path)-1)]-path[max(0,j-1)]).normalized()
            if u is None: u=tangent.orthogonal()
            u=(u-u.dot(tangent)*tangent).normalized()
            w=tangent.cross(u)
            for l in range(n):
                a=tau*l/n
                pts.append(p+(cos(a)*u+sin(a)*w)*radii[j])
                cols.append((*[v*(.87+.16*cos(a)) for v in paint],1))
                if j:
                    h=k+j*n+l; d=k+j*n+(l+1)%n
                    faces.append((h-n,d-n,d,h))
        faces.extend([tuple(reversed(range(k,k+n))),tuple(range(len(pts)-n,len(pts)))])
    def crag(x,y,z,r,h,palette,seed):
        start=len(pts)
        n=17
        for j,(a,b) in enumerate([(-.36,.72),(0,1),(.4,.92),(.69,.76),(.81,.63),(.92,.51),(1,.21)]):
            for l in range(n):
                t=tau*l/n
                tooth=.12*sin(3*t+seed)+.085*sin(8*t+seed+a)
                rr=b*(1+tooth)
                pts.append((x+r*(rr*cos(t)+.27*a*cos(seed)),y+r*(.84*rr*sin(t)+.31*a*sin(seed)),
                            z+h*(a+.09*sin(2*t+seed)*b+.38*tooth)))
                f=(.71+.28*a+.16*cos(3*t+seed)+.15*tooth)
                cols.append((*[v*f for v in palette[j>=4]],1))
                if j:
                    b0=start+j*n+l; b1=start+j*n+(l+1)%n
                    faces.append((b0-n,b1-n,b1,b0))
        faces.extend([tuple(reversed(range(start,start+n))),tuple(range(len(pts)-n,len(pts)))])
    rng=random.Random(1937+i)
    if i==1:
        for j in range(63):
            x=-88+1.04*j
            y=520+9*sin(.33*j)
            crag(x,y,-5,5.7+2*sin(j),17+4*cos(.49*j),
                ((.145,.12,.171),(.279,.308,.106)),j)
        for j in range(57):
            a=tau*j/57
            crag(108+33*cos(a),176+38*sin(a),-3,6.52+2*sin(8*a),20+7*sin(4*a),
                ((.129,.109,.18),(.187,.256,.05)),j)
        for j in range(127):
            a=2.4*j
            r=6.6*(j/127)**.57
            x=125+16*cos(a)+r; y=165+10*sin(a)+r
            crag(x,y,51+1.4*cos(a*7),1.67+.52*sin(j),3.16+1.32*sin(3*a),
                  ((.019,.041,.013),(.066,.112,.031)),j)
        # Shaded grove beyond the slate roof.
        for j in range(126):
            a=j*2.4
            rr=(j/126)**.51
            x=43+5*rr*cos(a); y=55+4.3*rr*sin(a)
            crag(x,y,30+rr*sin(6*a)*2.4,.97+.34*cos(3*a),3.54+.64*cos(3*a),
                  ((.015,.021,.026),(.029,.056,.017)),j)
    if i==2:
        # Neck, hood, clasp, spats and a travel staff intersect the coat.
        red=(.229,.012,.009); umber=(.074,.027,.009); brass=(.68,.35,.086)
        pier(1.355,21.768,.084,.086,[(1.211,1.3),(1.38,.7),(1.455,.91)],umber)
        pier(1.355,21.775,.116,.118,[(1.289,.92),(1.334,1.14),(1.429,.98),
            (1.513,.93),(1.566,.65),(1.595,.18)],red)
        pier(1.354,21.861,.079,.055,[(1.343,.45),(1.382,.91),(1.444,1),(1.498,.82),(1.52,.47)],(.294,.132,.062))
        pier(1.354,21.851,.087,.071,[(1.34,.51),(1.399,1.11),(1.427,1.05)],(.168,.034,.017))
        pier(1.354,21.79,.115,.128,[(1.49,1.02),(1.512,1.12),(1.532,1.03)],(.149,.029,.012))
        for side in (-1,1):
            x=1.354+side*.034
            pier(x,21.912,.012,.008,[(1.45,.27),(1.458,1),(1.467,.4)],(.017,.011,.006),9)
            wrist=(1.353+side*.264,21.898,.949+side*.054)
            elbow=(1.353+side*.244,21.782,1.028)
            branch((1.353+side*.143,21.78,1.275),elbow,.079,.062,red)
            branch(elbow,wrist,.06,.043,umber)
            pier(wrist[0],wrist[1],.043,.043,[(wrist[2]-.062,.59),(wrist[2],1.08),(wrist[2]+.042,.63)],umber)
            x=1.354+side*.113
            pier(x,21.836,.059,.062,[(.076,.93),(.267,1.05),(.319,1.23),(.353,1.07)],umber)
            pier(x,21.836,.059,.062,[(.27,1.03),(.284,1.14),(.295,1.09)],brass)
            pier(x,21.864,.069,.121,[(.012,1.06),(.049,1.1),(.105,.83),(.152,.51)],umber)
        branch((1.696,21.982,-.02),(1.589,21.869,1.42),.019,.017,umber)
        pier(1.589,21.87,.021,.021,[(1.367,.85),(1.42,1.42),(1.456,1.13),(1.48,.16)],brass)
        pier(1.353,21.779,.178,.183,[(1.246,1.2),(1.27,1.17),(1.345,.83)],red)
        for sign in (-1,1):
            strap=[(1.354+sign*.134,21.737,.38),(1.354+sign*.108,21.725,.61),
                (1.35+sign*.112,21.717,.86)]
            strand(strap,[.012,.014,.021],(.246,.116,.049))
        for j in range(41):
            a=.882*j
            x=5.39+.55*sin(a); y=18+.23*j
            crag(x,y,-.48,.74+.36*sin(a),1.6+.44*sin(.28*j),
                ((.213,.087,.021),(.391,.186,.053)),j)
    if i==3:
        # Extend the bluff down into shadow. Leave the opening for the falls.
        for j in range(48):
            a=rng.uniform(-pi,pi)
            x=10.2*cos(a); y=17+11.3*sin(a)
            crag(x,y,-31,rng.uniform(1.1,3.6),rng.uniform(20,26),
                ((.078,.083,.14),(.14,.16,.24)),j)
        for x,y,z in [(-5.8,18.5,2.2),(5.06,19.13,1.45),(-6.95,20.38,2.43)]:
            branch((x,y,-.73),(x+.14,y,z),.159,.058,(.041,.059,.087))
            for j in range(8):
                a=j*2.4
                tip=(x+.83*cos(a),y+.57*sin(a),z+.33*sin(4*a))
                branch((x+.08,y,z*.56),tip,.074,.021,(.04,.083,.1))
                for b in range(12):
                    t=2.41*b
                    xx=tip[0]+.27*cos(t); yy=tip[1]+.26*sin(t)
                    zz=tip[2]-.28+.21*cos(t*3.73)
                    crag(xx,yy,zz,.255+.09*cos(t*3),.47+.13*sin(t*5),
                         ((.011,.046,.061),(.035,.173+.051*cos(t),.183+.059*cos(t))),t)
                    crag(xx+.12,yy-.09,zz+.34,.148+.046*cos(t*3),.178+.08*sin(t*5),
                         ((.024,.071,.093),(.063,.291+.071*cos(t),.324+.063*cos(t))),t)
    if i==5:
        # Continue the valley beyond both banks of the stream and the
        # direction of approach. The crest follows the course of the river.
        for j in range(244):
            y=rng.uniform(-69,79)
            sign=(-1 if j%2 else 1)
            radius=rng.uniform(1.1,6.1)
            shore=max(7+.0022*(y-22)**2,.66*y+2)
            x=sign*(shore+radius+rng.uniform(0,14)+1.2*sin(y*.49))
            height=radius*rng.uniform(.94,2.97)
            stone=(.11,.126,.147) if j%3 else (.163,.161,.159)
            moss=(.196,.327,.09) if j%2 else (.258,.38,.148)
            crag(x,y,-2.16,radius,height,(stone,moss),.46*j)
            if j%5==1:
                for l in range(6):
                    crag(x+.23*radius*cos(l),y+.16*radius*sin(l),height-3.23,radius*.19,
                         radius*.34+1,((.039,.096,.052),(.105,.252,.082)),l+j)
        # Loam, small exposed ledges, clumps of moss and young willows.
        for j in range(1170):
            y=rng.uniform(-30,85)
            s=(-1)**j
            x=s*rng.uniform(4,39)+1.14*sin(.12*y)
            if y>0 and abs(x)<.67*y+1:continue
            r=rng.uniform(.225,1.41)
            h=r*rng.uniform(.41,1.9)
            crag(x,y,-1.57,r,h,((.108,.117,.104),(.174,.226,.085)),j)
            if j%11==0:
                tip=Vector((x+r*.29,y,h*1.54+.48))
                branch((x,y,-1.1),tip,r*.097,r*.044,(.08,.057,.037))
                for k in range(7):
                    a=k*2.4
                    crown=tip+Vector((r*.65*cos(a),r*.61*sin(a),r*(.29*sin(3*a)-.33)))
                    branch(tip-Vector((0,0,r*.69)),crown,r*.035,r*.014,(.107,.082,.055))
                    crag(*crown,r*.69,r*.67,((.056,.125,.079),(.107,.286,.056)),j+k)
        for j in range(500):
            y=rng.uniform(-18,80)
            x=(-1 if j%2 else 1)*(2.7+rng.uniform(0,7)+1.5*sin(y*.23))
            r=rng.uniform(.09,.7)
            if abs(x)<.68*y and r>.27:continue
            crag(x,y,-1.09,r,r*.9,((.091,.124,.156),(.179,.193,.166)),j)
        # The gravel fan is much wider on the lee side. Build a low shelf
        # above the actual stream bed with smooth erosion and broken turf.
        for sign in (-1,1):
            n=103
            m=66
            k=len(pts)
            def bank(t,y):
                edge=4.68+.71*cos(.28*y)+.39*sin(.5*y)+.61*sin(.83*y)
                x=sign*(edge+t*42)
                f=.53*sin(x*.46+y*.26)+.24*sin(x*1.03+y*.46)+.12*cos(3*x-y)+.06*sin(7*x+2*y)
                depth=min(1,abs(t)*9)
                rise=depth*min(1,max(0,(y-21)/9))
                z=-1.65+rise*(.86+.32*f+.43*t)
                return (x,y,z),f
            for a in range(n):
                for b in range(m):
                    p,f=bank(b/(m-1),18+a*.78)
                    pts.append(p)
                    c=np.array([.116,.163,.068])*(.91+.38*f)
                    if b<8:c=c*(b/8)+np.array([.106,.085,.057])*(1-b/8)
                    cols.append((*c,1))
                    if a and b:
                        q=len(pts)-1
                        top=(q-m-1,q-m,q,q-1)
                        faces.append(top if sign>0 else tuple(reversed(top)))
            edge=[*range(m-1),*range(m-1,m*n-1,m),*range(m*n-1,m*(n-1),-1),*range(m*(n-1),0,-m)]
            if sign<0:edge.reverse()
            foot=len(pts)
            for b in edge:
                pts.append((*pts[k+b][:2],-3.14))
                cols.append((.092,.071,.046,1))
            for b in range(len(edge)):
                d=(b+1)%len(edge)
                faces.append((k+edge[b],foot+b,foot+d,k+edge[d]))
            faces.append(tuple(reversed(range(foot,len(pts)))))
            for j in range(915):
                (x,y,z),f=bank(rng.uniform(.035,.99),rng.uniform(28,91))
                r=rng.uniform(.056,.69)
                heat=.81+.16*sin(x*.42+y*.27)
                crag(x,y,z-.13,r,r*.42+.19,((.061,.074,.053),(.146,.222*heat,.069)),j)
                if j%3==0:
                    for b in range(7):
                        a=2.4*b
                        base=Vector((x+.26*cos(a),y+.24*sin(a),z-.047))
                        stem=Vector((.19*cos(a),.19*sin(a),.24+.22*cos(3*a)))
                        strand([base,base+stem*.63,base+stem+Vector((.14,0,-.041))],
                            [.029,.049,.002],(.188,.301,.038),4)
        # Trace complementary ridges on the whale's far flank directly
        # against its curved body. Keep fins clear of the new ridges.
        body=next(o for o in sc.objects if o.name.startswith('12 • Passenger'))
        for j in range(11):
            path=[]
            for step in range(96):
                t=step/95
                x=-15.2+t*(23.4-.61*j)
                z=17.95+.302*j+.6*cos(6.92*t+.13*j)+.32*sin(t*15+j*.21)
                hit,p,normal,_=body.ray_cast((x,83,z),(0,-1,0))
                if hit and p.y>56:
                    if path and (p-path[-1]).length>1:break
                    path.append(p+normal*.023)
            if len(path)>6:
                radius=[.012+(.09 if j%3 else .15)*max(0,sin(pi*l/(len(path)-1)))**1.3 for l in range(len(path))]
                strand(path,radius,[(.54,.72,.61),(.78,.88,.75),(.362,.585,.535)][j%3])
    if i==6:
        # Scatter rooted blades along the real slope in the gaps between
        # painted tufts, sampled by vertical casts on the turf itself.
        for key,count in [('09 | Moor | middleground',5200),('10 | Last step | cut bank',2200),('09 | Moor | lee slope',2100)]:
            turf=next(o for o in sc.objects if o.name.startswith(key))
            bb=np.asarray(turf.bound_box)
            for j in range(count):
                x,y=[rng.uniform(bb[:,k].min(),bb[:,k].max()) for k in (0,1)]
                hit,p,normal,_=turf.ray_cast((x,y,2),(0,0,-1))
                if not hit or p.z<-4.2 or abs(x)<.56 and -5.86<y<-4.4: continue
                height=rng.uniform(.039,.185)*(.84+.29*sin(x*4+y*7))
                green=rng.choice([(.121,.152,.061),(.055,.084,.062),(.093,.134,.081),(.228,.217,.081)])
                if p.z>-.9:height*=.55
                a=rng.random()*tau
                e=Vector((.39+.29*cos(a),.14*sin(a),1))
                start=p-Vector((0,0,.024))
                strand([start,p+height*.61*e,p+height*(e+Vector((.31,0,0)))],[.008,.0083,.0003],green,3)
        for j in range(76):
            x=rng.uniform(-11,11); y=rng.uniform(9.2,16.1)
            # Buttresses beneath the isolated spires.
            if abs(x)<3.5:continue
            r=rng.uniform(.48,1.39)
            height=rng.uniform(1.82,3.06)
            crag(x,y,-8.64,r,height,((.086,.105,.13),(.118,.142,.172)),j)
        ground=next(o for o in sc.objects if o.name.startswith('Site | continuous basin'))
        turf=[o for o in sc.objects if o.name.startswith(('09 | Moor | middleground','09 | Moor | lee slope'))]
        for j in range(2190):
            a=rng.random()*tau
            radius=rng.random()**.57
            x=12.8*radius*cos(a)+.66*sin(7*a)
            y=1+8.8*radius*sin(a)+.7*cos(5*a)
            if abs(x)<2.86 and y<-2: continue
            roots=[]
            for o in [ground,*turf]:
                hit,p,norm,_=o.ray_cast((x,y,1),(0,0,-1))
                if hit:roots.append(p)
            if not roots:continue
            root=max(roots,key=lambda p:p.z)
            r=rng.uniform(.061,.36)*(1.18-.61*radius)
            h=r*rng.uniform(.19,.73)
            crag(x,y,root.z-h*.63,r,h,((.052,.062,.066),(.082,.115,.063)),j)
            if j%2:
                for k in range(8):
                    a=2.4*k+j
                    p=root+Vector((.27*r*cos(a),.27*r*sin(a),-.04))
                    u=rng.uniform(.066,.21)
                    strand([p,p+Vector((.25*u,0,.52*u)),p+Vector((.76*u,0,u))],
                        [.013,.011,.0005],(.178,.216,.083),3)
        # Join head, neck, shoulder and spine behind the existing jaw.
        pier(-.12,1.78,.37,.94,[(.58,.18),(.97,.71),(1.35,1),(1.82,.82),(2.1,.16)],(.14,.21,.35))
        pier(-.18,3.13,.53,1.8,[(.57,.13),(1.04,.8),(1.55,1),(1.9,.77),(2.08,.06)],(.15,.22,.35))
        for o in sc.objects:
            if o.name.startswith('06 | Aureole'):
                for v in o.data.vertices:
                    v.co.y+=.51
                    v.co.x*=1.031
                    v.co.z*=1.031
    if i==7:
        # Suspended galleries and ribbed lanterns on the far side of the city.
        brass=(.49,.256,.09)
        copper=(.29,.118,.06)
        cobalt=(.046,.046,.091)
        for j in range(39):
            a=pi*j/38
            x=-3.1+2.62*cos(a);y=5.5+2.51*sin(a)
            pier(x,y,.043,.043,[(.52,1.44),(.71,.8),(1.12,.74),(1.26,1.32),(1.4,.93)],brass,10)
            branch((x,y,.66),(-3.1+1.34*cos(a),5.5+1.3*sin(a),-.42),.034,.073,copper)
            if j%4:continue
            h=.18+.29*sin(a*5)
            pier(x,y,.133,.133,[(h-.48,.07),(h-.12,.31),(h,.95),(.61,1),(.63,1.31),(.71,1)],cobalt,16)
            pier(x,y,.142,.142,[(h-.05,1),(h+.025,1.03),(h+.07,.94)],brass,16)
        for j in range(22):
            a=.1+j*.132
            x=-3.1+1.86*cos(a);y=5.5+1.82*sin(a)
            z=-.32-.87*(.5+.5*cos(a*9.1))
            pier(x,y,.29,.29,[(z-.45,.04),(z,.73),(z+.13,1.1),(.44,1.05),(.81,1.01)],cobalt,17)
            for k in range(7):
                t=.45*k
                pier(x+.289*cos(t),y+.289*sin(t),.019,.019,
                     [(z+.15,.97),(.52,1.17),(.81,1.33)],copper,8)
    if i==8:
        # Carry the same enamel into new meanders on the far hemisphere.
        rivers=next(o for o in sc.objects if o.name.startswith('04 | First world | violet rivers'))
        night=rivers.copy()
        night.data=rivers.data.copy()
        night.name='Enamel | night rivers'
        for v in night.data.vertices:
            x,y,z=v.co-Vector((-1.16,15.7,2.53))
            a=.47+.16*sin(z*3.2)
            v.co=(-1.16-x*cos(a)-z*sin(a),15.7-y,2.53-x*sin(a)+z*cos(a))
        sc.collection.objects.link(night)
        # Inlay the opposite hemisphere. These tubular paths follow the
        # pearl's curvature, with a second set of smaller eddies at the pole.
        center=Vector((-1.161,15.7,2.53))
        pearl=next(o for o in sc.objects if o.name.startswith('04 | First world | mother'))
        def inlay(lon,lat):
            v=Vector((sin(lon)*cos(lat),cos(lon)*cos(lat),sin(lat)))
            hit,p,normal,_=pearl.ray_cast(center+v*2.17,-v)
            return p+.002*v if hit else center+1.768*v
        glaze=[(.209,.065,.526),(.63,.119,.617),(.953,.441,.557),(.197,.674,.913),(.96,.813,.482)]
        for j in range(15):
            path=[]; radii=[]
            for k in range(138):
                t=k/137
                lon=-1.38+t*2.71
                lat=.096+.053*j+.167*sin(lon*3+j*.096)+.068*sin(6*lon+.114*j)+.029*cos(10*lon+.42*j)
                path.append(inlay(lon,lat))
                radii.append(.001+(.009+.006*(j%4==0))*sin(pi*t)**.52)
            strand(path,radii,glaze[(j//2)%5])
        for x,y,scale in [(-.5,-.26,.267),(.51,.01,.154),(.1,.96,.26),(.96,-.39,.14)]:
            for j in range(4):
                path=[]; radii=[]
                for k in range(94):
                    t=k/93
                    a=2.67*pi*t+j*pi/2
                    r=scale*(.085+.916*t)
                    path.append(inlay(x+r*cos(a),y+r*sin(a)))
                    radii.append(.001+.009*sin(pi*t))
                strand(path,radii,glaze[j])
        for j in range(92):
            a=j*2.4
            r=rng.uniform(1.98,3.69)
            crag(-1.16+cos(a)*r,15.7+sin(a)*r,-1.39,rng.uniform(.19,.72),
                 rng.uniform(.58,1.71),((.041,.146,.244),(.033,.41,.344)),j)
    if i==9:
        # Narrow terraces project from the fractured eastern shaft. The
        # foliage on the west side of the shaft grows from these ledges.
        for x,y,z in [(4.91,9.19,6.05),(4.99,8.9,5.22),(5.16,8.82,4.44),
                      (5.38,8.56,4.13),(5.19,7.96,2.47),(5.33,6.64,3.41)]:
            strand([(5.9,11.7,z-1.18),(5.63,10.42,z-.86),(x+.19,y+.51,z-.38),(x,y,z-.12)],
                  [.39,.303,.185,.126],(.068,.206,.301),11)
            crag(x+.13,y+.12,z-.46,.284,.418,((.049,.151,.247),(.046,.204,.149)),y)
        for j in range(14):
            x=5.64+.106*cos(j*.73)
            y=10.03+.25*sin(j*.71)
            z=1.47+.285*j
            crag(x,y,z-1.53,.109+.039*cos(j),1.61,((.134,.341,.472),(.27,.507,.624)),j)
        # Stone and roots along the underside of the approach.
        for j in range(86):
            x=rng.uniform(-2.4,5.69)
            y=rng.uniform(-13.26,-9.98)
            crag(x,y,-4.13,rng.uniform(.32,.75),1.16+.19*sin(4*x),
                 ((.031,.066,.096),(.054,.113,.087)),j)
        # Enclose the truncation of the north tower with an inhabited keep.
        # Slate courses stand proud of the existing blue mineral core.
        blue=(.065,.215,.439)
        cobalt=(.035,.111,.224)
        silver=(.43,.64,.78)
        ledge=(.16,.36,.57)
        pier(-2.94,8.26,.94,1.41,[(.3,1.16),(1.65,1.08),(3,1.05),(6.25,.98),
              (8.6,.96),(9.03,.91),(9.33,.75)],blue,48)
        pier(-2.91,7.59,1.58,2.46,[(8.73,.96),(9.1,1.01),(9.18,1.03),(9.35,.93),
              (10.08,.75),(10.8,.42),(11.25,.13),(11.73,.04)],cobalt,50)
        for z,r in [(6.35,.99),(7.91,.98),(8.8,1.11),(9.13,1.12)]:
            pier(-2.94,8.26,.97,1.47,[(z-.053,r),(z,.02+r),(z+.094,r)],ledge,36)
        for j in range(13):
            a=pi*j/12
            x=-2.94+.98*cos(a); y=8.26+1.51*sin(a)
            pier(x,y,.055,.075,[(.61,1.47),(1.61,1.18),(7.55,.81),(8.84,1.39)],silver,12)
            if j==12: continue
            b=a+pi/24
            for k,z in enumerate([2.16,4.02,6.61,8.02]):
                r=1.046-.019*k
                xx=-2.94+.97*r*cos(b); yy=8.26+1.49*r*sin(b)
                pier(xx,yy,.088,.107,[(z,.91),(z+.53,1),(z+.65,.79),(z+.75,.13)],cobalt,11)
                pier(xx,yy,.097,.114,[(z-.03,1),(z+.02,1.1),(z+.068,.97)],ledge,12)
        # Natural forks, buried in the volume of the original painted crowns.
        bark=(.012,.038,.044)
        for base,elbow,tip,fork in [
            ((6.68,-8.6,-3.29),(6.29,-10.01,.14),(5.17,-11.37,1.62),(5.88,-11.52,2.51)),
            ((-6.45,-7.66,-3.89),(-6.12,-8.56,-1.38),(-6.26,-9.85,-.36),(-5.83,-10.51,.32))]:
            branch(base,elbow,.311,.197,bark)
            branch(elbow,tip,.21,.111,bark)
            branch(tip,fork,.128,.047,bark)
        # Gable backs, threshold and buried landing.
        for x,y,r,z in [(5.37,-6.59,.65,-2.89),(5.5,-3.38,.58,-2.77),
                        (6.14,-2.51,.51,-2.33),(4.56,-2.1,.45,-3.24)]:
            pier(x,y,r,r*.86,[(-4.2,1.07),(z-.2,.86),(z,.84)],(.136,.15,.126),24)
            pier(x,y,r,r*.89,[(z-.12,1.06),(z,1.16),(z+.51*r,.49),(z+.63*r,.07)],(.115,.213,.138),26)
        for j in range(24):
            y=-14+j*.207
            z=-2.96-.033*j
            pier(1.55+.084*j,y,2.95,.28,[(z-.97,.94),(z,1),(z+.03,.97)],(.102,.145,.177),22)
        pier(-3,7.45,1.84,2.48,[(-2.4,.59),(-.6,.87),(.2,1),(.4,.94),(.68,.86)],(.08,.21,.31),56)
        for x,y,r,z in [(-3.5,8.95,.5,6.4),(-2.18,8.6,.41,5.5),(-4,7.5,.33,4.27)]:
            pier(x,y,r,r,[(-.5,1.35),(1,1.18),(z-.31,.81),(z-.2,1),(z,1.07),(z+.18,.91),(z+1.2,.08)],(.24,.44,.65))
        for j in range(26):
            a=j*pi/25
            pier(-3+1.73*cos(a),7.45+2.31*sin(a),.073,.073,[(.1,1.3),(.77,1),(1.46,.71),(1.64,1.29)],(.19,.34,.45),10)
        pier(-3,7.45,1.86,2.43,[(1.56,.98),(1.71,1),(1.8,.94)],(.16,.31,.46),52)
    if pts:
        m=bpy.data.meshes.new('Fabric | structural returns')
        m.from_pydata(pts,[],faces)
        m.update()
        ink=m.color_attributes.new(name='Cut',type='FLOAT_COLOR',domain='CORNER')
        ink.data.foreach_set('color',np.asarray([cols[j] for face in faces for j in face],dtype=np.float32).ravel())
        # Distinct weathering at the scale of the local masonry. Object
        # coordinates keep veins fixed through all viewing directions.
        material=bpy.data.materials['Hewn | facet return'].copy()
        material.name='Fabric | mineral grain'
        tree=material.node_tree
        shader=next(n for n in tree.nodes if n.type=='EMISSION')
        base=shader.inputs[0].links[0].from_socket
        tex=tree.nodes.new('ShaderNodeTexCoord')
        tex.location=(-1200,-220)
        rain=tree.nodes.new('ShaderNodeTexNoise')
        rain.location=(-910,-220)
        tree.links.new(tex.outputs['Object'],rain.inputs['Vector'])
        rain.inputs['Scale'].default_value=[.72,6.7,5.3,46,1.3,9,8,8.5,6.2][i-1]
        rain.inputs['Detail'].default_value=5.7
        rain.inputs['Roughness'].default_value=.69
        ramp=tree.nodes.new('ShaderNodeValToRGB')
        ramp.location=(-720,-220)
        ramp.color_ramp.elements[0].position=.29
        ramp.color_ramp.elements[0].color=(.47,.51,.62,1)
        ramp.color_ramp.elements[1].position=.71
        ramp.color_ramp.elements[1].color=(1.46,1.34,1.24,1)
        tree.links.new(rain.outputs['Fac'],ramp.inputs[0])
        mod=tree.nodes.new('ShaderNodeMixRGB')
        mod.blend_type='MULTIPLY'
        mod.location=(-402,100)
        mod.inputs[0].default_value=.86
        tree.links.new(base,mod.inputs[1])
        tree.links.new(ramp.outputs[0],mod.inputs[2])
        tree.links.new(mod.outputs[0],shader.inputs[0])
        m.materials.append(material)
        sc.collection.objects.link(bpy.data.objects.new(m.name,m))


def seat_gravel(sc):
    # Find the nearest face of the parent rock or cave floor for every
    # detached salt chip. Translate the complete crystal as a rigid body.
    from mathutils.bvhtree import BVHTree
    shingle=next(o for o in sc.objects if o.name.startswith('13 • Shingle'))
    mesh=shingle.data
    p=values(mesh.vertices,'co',3)
    edges=values(mesh.edges,'vertices',2,np.int32)
    label=np.arange(len(p),dtype=np.int32)
    for _ in range(96):
        a,b=label[edges[:,0]],label[edges[:,1]]
        if np.array_equal(a,b):break
        np.minimum.at(label,np.maximum(a,b),np.minimum(a,b))
        label=label[label]
    _,part=np.unique(label,return_inverse=True)
    lo=np.full((int(part.max())+1,3),np.inf); hi=-lo
    np.minimum.at(lo,part,p);np.maximum.at(hi,part,p)
    center=(hi+lo)*.5
    span=hi-lo
    large=span.max(axis=1)>.61
    mesh.calc_loop_triangles()
    faces=values(mesh.loop_triangles,'vertices',3,np.int32)
    major=faces[large[part[faces[:,0]]]]
    stone=BVHTree.FromPolygons(p,major,all_triangles=True)
    other=[o for o in sc.objects if o.name.startswith(('07 • Rift','12 • Sunpool'))]
    offset=np.zeros_like(center)
    for idx in np.flatnonzero(~large):
        x,y,z=center[idx]
        if y>32 or abs(x)>7.2:continue
        point=Vector(center[idx])
        near,normal,_,dist=stone.find_nearest(point)
        for o in other:
            hit,q,n,_=o.closest_point_on_mesh(point)
            if hit and (q-point).length<dist:
                dist=(q-point).length
                near=q
        if dist>.29*span[idx].max():
            offset[idx]=(near-point)*.996
    mesh.vertices.foreach_set('co',np.array(p+offset[part],dtype=np.float32).ravel())
    mesh.update()

def daylight(sc,i):
    light=bpy.data.lights.new('Sun | low afternoon','SUN')
    light.energy=1.9 if i<6 else .74
    light.color=(1,.897,.732)
    light.angle=.17
    obj=bpy.data.objects.new(light.name,light)
    sc.collection.objects.link(obj)
    obj.rotation_euler=Vector((1 if i!=2 else -1,.42,-1)).to_track_quat('-Z','Y').to_euler()
    seen=set()
    for o in sc.objects:
        if o.type!='MESH' or o.hide_render:continue
        if o.get('Atmosphere') or any(x in o.name.lower() for x in ('cloud','mist','vapor','spray','sun breaks','rain','spindrift','atmosphere')):
            o.visible_shadow=False
            continue
        o.visible_shadow=True
        for m in o.data.materials:
            if not m or m in seen or not m.node_tree:continue
            seen.add(m)
            t=m.node_tree
            for e in list(t.nodes):
                if e.type!='EMISSION' or not e.inputs[0].links or not e.outputs[0].links:continue
                links=[l.to_socket for l in e.outputs[0].links]
                bs=t.nodes.new('ShaderNodeBsdfDiffuse')
                bs.location=(e.location.x,e.location.y+240)
                bs.inputs['Roughness'].default_value=.64
                t.links.new(e.inputs[0].links[0].from_socket,bs.inputs[0])
                mix=t.nodes.new('ShaderNodeMixShader')
                mix.location=(e.location.x+240,e.location.y+140)
                mix.inputs[0].default_value=.105 if i<6 else .059
                t.links.new(e.outputs[0],mix.inputs[1]); t.links.new(bs.outputs[0],mix.inputs[2])
                for dest in links: t.links.new(mix.outputs[0],dest)

def world(i,src,dest,mode):
    name='A0'+str(i)
    meta=json.loads((src/(name+'.json')).read_text(encoding='utf8'))
    bpy.ops.wm.open_mainfile(filepath=str(src/(name+'.blend')),load_ui=False)
    sc=bpy.context.scene
    original=sc.camera
    before={}
    for o in list(sc.objects):
        if o.type=='MESH' and not o.hide_render:
            if i==2 and o.name.startswith('16 • Traveller'):
                points=values(o.data.vertices,'co',3)
                weight=np.clip((points[:,2]-.52)*1.8,0,1)
                points[:,1]+=(21.79-points[:,1])*(.80-.16*weight)
                o.data.vertices.foreach_set('co',points.ravel())
                o.data.update()
            if i==6 and o.name.startswith('08 | Traveller'):
                points=values(o.data.vertices,'co',3)
                # Fit hair, coat and limbs around one shared centreline.
                new_y=-5.16+.37*(points[:,1]+5.16)
                scale=(new_y+18)/(points[:,1]+18)
                points[:,0]*=scale
                points[:,2]*=scale
                points[:,1]=new_y
                o.data.vertices.foreach_set('co',points.ravel())
                o.data.update()
            before[o.name]=close_site(sc,o,i)
    if i==2:seat_gravel(sc)
    footholds(sc,i)
    sculpt(sc,i)
    if i==1:
        # Local scattering around the whitewater, gate and westward peaks.
        # Each closed volume stays fixed when the viewer changes perspective.
        import runpy
        mist=runpy.run_path(str(Path(__file__).with_name('finish.py')))['cloud']
        bpy.context.view_layer.update()
        for x,y,rx,ry,k,tint in [
          (1402,461,129,85,1.32,(1.62,1.26,1.13)),
          (1520,219,84,57,.76,(1.34,.92,.91)),
          (1739,239,52,51,.67,(1.68,1.02,.78)),
          (1317,270,172,122,.36,(1.04,.63,.47)),
          (682,131,106,93,.34,(.77,.94,1.14)),
          (381,145,91,128,.5,(1.03,.82,.99)),
          (608,297,183,58,.22,(.31,.43,.62)),
          (470,35,132,94,.66,(1.62,1.31,1.26)),
          (1029,74,116,127,.45,(1.57,1.28,1.39)),
          (1463,262,82,93,.68,(1.53,1.02,.93)),
          (1604,144,57,92,.6,(1.74,1.29,1.11)),
          (1744,209,44,40,.92,(1.62,.94,.61)),
          (815,251,61,31,.57,(1.51,1.18,.775)),
          (829,469,221,75,.56,(.58,.71,.84))]:
            mist(sc,(x,y,rx,ry,k),tint,meta['weather'])
            meta['weather']=sum(o.name.startswith('Atmosphere |') for o in sc.objects)
        for o in sc.objects:
            if not o.name.startswith(('07 • Water','09 • Three','05 • Aureole','10 • Palace road','14 • Blue keep',
              '04 • Western','28 • Gallery','29 • Apron','18 • Garden','08 • River terraces','16 • Court')):continue
            a=o.data.color_attributes[0]
            rgb=values(a.data,'color',4)
            xyz=values(o.data.vertices,'co',3)
            x,y,z=xyz.T
            if o.name.startswith('07'):
                east=np.exp(-((x-120)/98)**2-((y-430)/212)**2)[:,None]
                rgb[:,:3]+=east*np.array([.005,.132,.146])
            if o.name.startswith(('04','29')):
                rgb[:,:3]*=np.array([.62,.86,1.04])
            if o.name.startswith('28'):
                rgb[:,:3]+=np.array([.051,.045,.034])*np.exp(-((x-79)/9)**2)[:,None]
            if o.name.startswith('18'):
                rgb[:,:3]*=np.array([.82,.84,.78])
            if o.name.startswith('16'):
                rgb[:,:3]*=1-.58*np.clip((113-y)/24,0,1)[:,None]
            if o.name.startswith('08'):
                grass=(rgb[:,0]>rgb[:,2]*1.37)&(rgb[:,1]>rgb[:,2]*1.36)
                rgb[grass,:3]*=np.array([.85,1.014,.92])
                rgb[grass,:3]+=np.array([.023,.049,.014])
            if o.name.startswith(('09','10')):
                rgb[:,:3]*=np.array([.93,1.01,.95])
                rgb[:,:3]+=np.clip((15-z)/16,0,.87)[:,None]*np.array([.044,.033,.051])
            if o.name.startswith('05'):
                rgb[:,:3]*=np.array([.92,1.06,1.03])
            if o.name.startswith('14'):
                rgb[:,:3]*=np.array([1.08,1.11,1.16])
            a.data.foreach_set('color',rgb.ravel())
    if i==9:
        import runpy
        mist=runpy.run_path(str(Path(__file__).with_name('finish.py')))['cloud']
        bpy.context.view_layer.update()
        for x,y,rx,ry,t in [(381,588,271,99,.82),(487,666,233,137,1.03),
            (631,717,187,101,.61),(770,788,195,129,1.06),(932,734,249,86,.64),
            (128,262,195,223,.49),(1412,409,91,182,.33),(1417,150,64,135,.34)]:
            mist(sc,(x,y,rx,ry,t),(.58,.855,1.14),meta['weather'])
            meta['weather']=sum(o.name.startswith('Atmosphere |') for o in sc.objects)
    daylight(sc,i)
    meshes=[o for o in sc.objects if o.type=='MESH' and not o.hide_render]
    for o in meshes:
        assert np.all(edges_used(o.data)==2),o.name
    print(name,'built',len(meshes),'meshes',sum(before.values()),'edges repaired',flush=True)
    cameras={'front':original}
    for angle,(pos,target,fov) in zip(('side','rear'),VIEWS[i]):
        ob=bpy.data.objects.new('Inspection | '+angle,bpy.data.cameras.new(name+' '+angle))
        ob.location=pos
        ob.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        ob.data.clip_start=.01
        ob.data.clip_end=original.data.clip_end*1.5
        ob.data.sensor_fit='HORIZONTAL'
        ob.data.angle=math.radians(fov)
        ob.data.display_size=.4
        sc.collection.objects.link(ob)
        cameras[angle]=ob
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D':continue
            space=area.spaces.active
            space.clip_start=.01
            space.clip_end=10000
            space.shading.color_type='VERTEX'
            space.overlay.show_overlays=False
            space.region_3d.view_location=Vector(VIEWS[i][0][1])
            space.region_3d.view_distance=(Vector(VIEWS[i][0][1])-Vector(VIEWS[i][0][0])).length
            space.region_3d.view_perspective='CAMERA'
    sc.render.filepath='//'+name+'.png'
    sc.render.threads=4
    if hasattr(sc.render,'compositor_device'):sc.render.compositor_device='CPU'
    if hasattr(sc.cycles,'denoising_use_gpu'):sc.cycles.denoising_use_gpu=False
    sc.cycles.samples=12
    sc.cycles.adaptive_min_samples=5
    sc['Inspection']='Select Inspection | side or rear in Outliner, Ctrl Num0. Num0 to exit camera.'
    sc['Open boundary edges repaired']=sum(before.values())
    sc['Site formations']=len(SITES[i][1])
    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version=0
    if mode=='final':bpy.ops.wm.save_as_mainfile(filepath=str(dest/(name+'.blend')),compress=True)
    sizes={}
    for angle,obj in cameras.items():
        sc.camera=obj
        if angle!="front":
            sc.render.resolution_x,sc.render.resolution_y=1600,1000
        pct=(100 if angle=='front' else 62) if mode=='final' else 24
        sc.render.resolution_percentage=pct
        sc.cycles.samples=(12 if angle=='front' else 6) if mode=='final' else 2
        sc.cycles.adaptive_min_samples=min(sc.cycles.samples,5)
        sc.render.filepath=str(dest/(name+('' if angle=='front' else '-'+angle)+'.png'))
        bpy.ops.render.render(write_still=True)
        if mode=='final' and Path(sc.render.filepath).stat().st_size<16000:
            raise RuntimeError('Blank frame '+sc.render.filepath)
        sizes[angle]=dict(percent=pct,samples=sc.cycles.samples,position=list(obj.location))
    for key in ('seconds','meshCount','frontSamples','offset'):meta.pop(key,None)
    meta.update(views=sizes,activeMeshes=len(meshes),siteFormations=len(SITES[i][1]),
                boundariesBefore=sum(before.values()),boundariesAfter=0)
    (dest/(name+'.json')).write_text(json.dumps(meta,indent=2),encoding='utf8')

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    dest=Path(args[1]).resolve()
    dest.mkdir(exist_ok=True,parents=True)
    for number in args[3:]:
        world(int(number),Path(args[0]).resolve(),dest,args[2])
