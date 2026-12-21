"""A01 detailing. Units follow the approved, flag-free Atelier camera survey."""
import sys
from pathlib import Path
from math import sin,cos,pi,tau
from random import Random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import bpy
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'inlay'))
from workshop import Carving,groups,up,eye,spline,pos,ground,hit,survey,column,tint,blend,focal

rng=Random(90123)
rand=rng.uniform
pick=rng.choice

def mesh(form,group,name):
    """Keep the authored solids separate for material and silhouette inspection."""
    m=bpy.data.meshes.new(name)
    m.from_pydata(form.v,[],form.f)
    m.update()
    ink=m.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
    ink.data.foreach_set('color',np.asarray(form.c,dtype='f4').ravel())
    m.materials.append(form.obj.data.materials[0])
    ob=bpy.data.objects.new('Mira | '+name,m)
    group.objects.link(ob)
    ob['Detail parts']=form.count
    return dict(name=ob.name,solids=form.count,vertices=len(m.vertices))

def current(group):
    # Follow the real surface of the lagoon. Small changes in channel width
    # make broken caustic lines with a physical swept section on the water.
    b=Carving('07')
    surface=BVHTree.FromObject(groups['07'],bpy.context.evaluated_depsgraph_get())
    for track in [
        [(942,339),(949,331),(935,328),(957,318),(977,311),(982,302),(966,296),(971,287)],
        [(1011,342),(1018,330),(1001,325),(1013,318),(990,308),(993,299),(982,293)],
        [(1328,423),(1356,412),(1350,403),(1372,395),(1365,385),(1343,379)],
        [(749,444),(777,433),(806,436),(825,429),(822,423)]]:
        for copy in range(3):
            path=[];radii=[]
            pts=spline(track,12)
            for j,(x,y) in enumerate(pts):
                shift=copy*(3.1+1.9*sin(.21*j))+sin(.74*j)*.27
                loc,normal,_,_=surface.ray_cast(eye,(pos(x+shift,y,1)-eye).normalized())
                if loc is None or abs(normal.z)<.72:continue
                d=survey(loc)[2]
                r=(.63 if copy==0 else .29)*d/focal*(.27+.68*sin(pi*j/len(pts))+.10*sin(.31*j))
                path.append(loc+up*r*.16);radii.append(r)
            if len(path)<4:continue
            for begin,end in [(0,len(path)//2),(len(path)//2+copy+1,len(path))]:
                if end-begin<4:continue
                width=radii[begin:end]
                width[0]*=.23;width[-1]*=.16
                b.vein(path[begin:end],width,tint(pick(['e9ffff','c7feef','fefbdd']),2.26-copy*.47),6,.68)
    return mesh(b,group,'River | opal channels')

def arches(group):
    # Oxide shelves and lichen emerge from hit points on the existing span.
    b=Carving('09')
    for i in range(880):
        x=rand(1108,1457)
        crown=219+.00164*(x-1304)**2
        y=crown+rand(-8,25)
        h=hit('09',x,y)
        if not h:continue
        p,n,_=h
        scale=survey(p)[2]/focal
        if n.z>.44:
            w=rand(.33,1.78)*scale
            b.stone(p-n*w*.09,(w,w*rand(.58,1.18),w*.55),pick(['abe158','daca5a','e7bc55','f6d673','ffd477']),rand(-.46,.46),5)
        elif i%3:
            tangent=up.cross(n).normalized()
            w=scale*rand(.69,3.1)
            t=scale*rand(.09,.48)
            pts=[p-tangent*w-up*t,p+tangent*.85*w-up*t*.70,p+tangent*w+up*t,p-tangent*w*.82+up*t*.70]
            b.tile(pts,n*t*.94,pick(['835853','cb986b','e7af86','976452','d9a776','7e5151']))
    return mesh(b,group,'Spans | weathered cornice')

def trail(group):
    b=Carving('10')
    # Two tapered chalk edges follow the meandering path on the cropped grass.
    for path in [[(921,458),(989,442),(1031,421),(1106,401),(1100,389),(1056,380),(1034,371)],
                 [(1023,355),(1094,350),(1126,341),(1103,327),(1138,311),(1172,310),(1203,328)]]:
        pts=spline(path,21)
        for side in (-1,1):
            for j,(x,y) in enumerate(pts[1:-1],1):
                tangent=(pts[j+1]-pts[j-1]).normalized()
                direction=Vector((-tangent.y,tangent.x))
                q=Vector((x,y))+direction*(side*(1.85+sin(.11*j)*.65)+rand(-.39,.39))
                h=hit('10',*q)
                if not h:continue
                p,n,_=h
                if n.z<.47:continue
                k=survey(p)[2]/focal
                b.stone(p-n*.14*k,(k*rand(.46,1.54),k*rand(1.45,2.4),k*.35),
                        pick(['fff6c0','ebce8f','fff0ae','deb46f','e7b972']),rand(-.68,.68),5)
    return mesh(b,group,'Crocus road | chalk margins')

def court(group):
    # Three pairs of shallow bronze and carved limestone lanterns stride
    # the existing blue-capped parapet. Their bases sit in the top course.
    b=Carving('16')
    bends=[[(1510,315),(1538,326),(1578,343),(1614,363),(1646,389),(1639,412),(1623,449),(1551,516)],
           [(1710,315),(1704,331),(1709,365),(1743,389),(1786,426),(1803,456),(1841,517)]]
    for guide in bends:
        path=[ground(x,y,28.4) for x,y in spline(guide,13)]
        for idx in (25,43,60):
            point=path[idx]+up*.245
            profile=[(-.12,.17,'463b5c'),(.03,.18,'d8c8a9'),(.09,.122,'dabd92'),
                     (.56,.078,'777196'),(.62,.139,'bbb7ae'),(.654,.136,'50406a'),
                     (.70,.106,'987150'),(.86,.102,'ffda85'),(.886,.15,'d59a48'),
                     (.95,.083,'35386e'),(1.08,.012,'f2bc64')]
            rings=[]
            for h,w,c in profile:
                ring=[]
                for k in range(8):
                    a=tau*k/8
                    v=point+Vector((w*cos(a),w*sin(a),h))
                    light=2.8 if c=='ffda85' else .98-.18*cos(a)
                    ring.append(b.pt(v,tint(c,light)))
                rings.append(ring)
            b.rings(rings)
            for k in range(4):
                a=tau*k/4
                p=point+Vector((.106*cos(a),.106*sin(a),.672))
                b.vein([p,p+up*.204],.012,'ab753e',5)
    return mesh(b,group,'Court | honey glass beacons')

def stain(sc):
    # Keep the distant blue strata cool in shadow. Restore the lilac sky
    # bounce, warm stone and light seams present on the reference ridgeline.
    for k,o in groups.items():
        m=o.data
        tag=m.color_attributes['Pigment']
        ink=column(tag.data,'color',4)
        c=ink[:,:3]
        xyz=column(m.vertices,'co',3)
        x,y,z=xyz.T
        if k in ('05','06','06b','34','25','29','04'):
            c*=np.array([1.12,.95,.91],np.float32)
            t=np.clip((c[:,2]-c[:,0])*1.55,0,.60)
            c[:]+=t[:,None]*(np.array([.21,.144,.29])-c)*.64
            if k in ('05','06b','34'):
                tip=np.clip((z-40)/245,0,1)
                c[:]+=tip[:,None]*[.104,.024,.056]
        elif k in ('13','14','15','22','27','28'):
            t=np.clip((c[:,0]+c[:,1]-.10)*1.24,0,1)
            c[:]*=1+t[:,None]*[.52,.26,.115]
        elif k in ('09','10'):
            t=np.clip((c[:,0]+c[:,1]-c[:,2])*.95,0,1)
            c[:]*=1+t[:,None]*[.112,.086,.017]
        elif k in ('01','02'):
            c[:]*=[1.14,.983,1.033]
            if k=='01':
                for u,v in [(454,85),(1062,97),(1501,122)]:
                    a=(pos(u,v,1)-eye).normalized()
                    rays=xyz-np.asarray(eye)
                    cosine=(rays@np.asarray(a))/np.linalg.norm(rays,axis=1)
                    c[:]+=np.exp((cosine-1)*275)[:,None]*[.66,.31,.216]
        else:continue
        tag.data.foreach_set('color',ink.ravel())
        m.update()
    # Low, rose-coloured backlight on the spires. Retain the original sun.
    light=bpy.data.lights.new('A01 | Rim at dawn','SUN')
    light.energy=1.24;light.angle=.17;light.color=(1,.61,.53)
    ob=bpy.data.objects.new(light.name,light)
    sc.collection.objects.link(ob)
    ob.location=(-50,355,107)
    ob.rotation_euler=Vector((.32,-.84,-.36)).to_track_quat('-Z','Y').to_euler()
    for node in sc.compositing_node_group.nodes:
        if node.bl_idname=='CompositorNodeHueSat':node.inputs['Saturation'].default_value=1.069
        if node.bl_idname=='CompositorNodeGlare':
            node.inputs['Threshold'].default_value=1.08
            node.inputs['Strength'].default_value=.23
    sc.view_settings.exposure=.46

def finish(sc):
    assert not any('flag' in ob.name.lower() for ob in sc.objects)
    group=bpy.data.collections.new('A01 | Carved details')
    sc.collection.children.link(group)
    stain(sc)
    result=[current(group),arches(group),trail(group),court(group)]
    assert all(v['solids'] for v in result)
    return result
