"""Atelier. Work in metres, with the existing perspective survey for landmarks.
No artwork inputs. Keep the mesh, pigment layer and object identity of each group.
"""
import bpy
import math
from math import cos, sin, pi, tau, exp, sqrt
from mathutils import Vector as V
import numpy as np
from random import Random
from functools import lru_cache

scene=bpy.context.scene
cam=scene.camera
eye=cam.location.copy()
orient=cam.matrix_world.to_3x3()
salt=scene.render.resolution_y==1200 and scene.render.resolution_x==600
edition='A02' if salt else 'A01'
cx,cy=(300,600) if salt else (960,238)
focal=cam.data.lens*2*cy/cam.data.sensor_height
assert abs(focal-(940 if salt else 1240))<.001 and cam.data.type=='PERSP'
groups={o.name.split(' ')[0]:o for o in scene.objects if o.name[0].isdigit()}
assert len(groups)==(20 if salt else 35) and all(o.matrix_world.is_identity for o in groups.values())
rng=Random(836216)
r=rng.uniform
pick=rng.choice
up=V((0,0,1))
toward=orient @ V((0,0,1))
def pos(x,y,d):
    return eye+orient @ V(((x-cx)*d/focal,(cy-y)*d/focal,-d))

def ground(x,y,h):
    v=pos(x,y,1)-eye
    return eye+v*((h-eye.z)/v.z)

def survey(v):
    u=(v-eye) @ orient
    return cx-focal*u.x/u.z, cy+focal*u.y/u.z,-u.z

def hit(group,x,y):
    success,p,n,i=groups[group].ray_cast(eye,(pos(x,y,1)-eye).normalized())
    if not success: return None
    if n.dot(eye-p)<0:n=-n
    return p,n,i

def column(seq,key,width,dtype=np.float32):
    out=np.empty(len(seq)*width,dtype)
    seq.foreach_get(key,out)
    return out.reshape((-1,width))

@lru_cache(None)
def color(code):
    return tuple(((int(code[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))

def rgb(c):
    return color(c) if isinstance(c,str) else c

def tint(c,power):
    return tuple(v*power for v in rgb(c))

def blend(a,b,t):
    return tuple(i*(1-t)+j*t for i,j in zip(rgb(a),rgb(b)))

def spline(points,sub=5):
    pts=[V(x) for x in points]
    out=[]
    for i,(b,c) in enumerate(zip(pts,pts[1:])):
        a,d=pts[max(i-1,0)],pts[min(i+2,len(pts)-1)]
        for k in range(sub):
            t=k/sub
            out.append(b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(-a+3*b-3*c+d))))
    return out+[pts[-1]]

class Carving:
    def __init__(self,key):
        self.key=key
        self.obj=groups[key]
        self.v=[];self.c=[];self.f=[]
        self.count=0
    def pt(self,p,c):
        self.v.append(tuple(p))
        self.c.append((*rgb(c),1))
        return len(self.v)-1
    def rings(self,rows):
        n=len(rows[0])
        for a,b in zip(rows,rows[1:]):
            self.f.extend((a[j-1],a[j],b[j],b[j-1]) for j in range(n))
        self.f.extend((tuple(reversed(rows[0])),tuple(rows[-1])))
        self.count+=1
    def vein(self,points,radius,c,n=5,ellipse=1):
        # Rotation-minimising sweep. A physical section through every sample.
        points=list(points)
        axis=None; rows=[]
        for j,p in enumerate(points):
            z=(points[min(j+1,len(points)-1)]-points[max(0,j-1)]).normalized()
            if axis is None:axis=up if abs(z.z)<.93 else V((0,1,0))
            x=axis.cross(z).normalized()
            if x.length<.001: x=z.orthogonal().normalized()
            axis=z.cross(x).normalized()
            d=radius[j] if isinstance(radius,list) else radius
            t=c[j] if isinstance(c,list) else c
            row=[]
            for i in range(n):
                a=tau*i/n
                row.append(self.pt(p+d*(cos(a)*x+ellipse*sin(a)*axis),tint(t,.86+.23*sin(a)+.09*cos(a))))
            rows.append(row)
        self.rings(rows)
    def stone(self,p,sc,c,angle=0,n=6,crag=.13):
        axes=[V((cos(angle),sin(angle),0))*sc[0],V((-sin(angle),cos(angle),0))*sc[1]]
        dims=[r(1-crag,1+crag) for _ in range(n)]
        rows=[]
        for h,s,m in [(-1,.71,.49),(-.58,1,.77),(.63,.96,.95),(1,.74,1.21)]:
            row=[]
            for i in range(n):
                a=tau*i/n
                q=p+(axes[0]*cos(a)+axes[1]*sin(a))*s*dims[i]+up*(sc[2]*(h+r(-crag,crag)))
                row.append(self.pt(q,tint(c,m*(1-.14*cos(a)+r(-.1,.08)))))
            rows.append(row)
        self.rings(rows)
    def tile(self,points,offset,c,highlight=1.17):
        center=sum(points,V((0,0,0)))/len(points)
        rows=[]
        for w,h,m in [(1,0,.54),(1,.69,.82),(.87,1,highlight)]:
            rows.append([self.pt(center+(q-center)*w+offset*h,tint(c,m)) for q in points])
        self.rings(rows)
    def leaf(self,a,b,width,c,normal=toward,arc=.21,roll=.45,n=6):
        z=(b-a).normalized()
        x=normal.cross(z).normalized()
        if x.length<.1:x=z.orthogonal().normalized()
        front=z.cross(x)
        rows=[];spine=[]
        for j in range(n+1):
            t=j/n
            d=sin(pi*t)
            w=width*max(.012,d**.79*(1.12-.27*t))
            angle=(t-.4)*roll
            u=x*cos(angle)+front*sin(angle)
            v=front*cos(angle)-x*sin(angle)
            p=a.lerp(b,t)+x*(width*arc*d)+front*(width*(.37*d-.24*sin(tau*t)))
            peak=p+v*(.31*w)
            rows.append([self.pt(p-u*w,tint(c,.7+.27*t)),self.pt(peak,tint(c,1.07+.27*t)),
                         self.pt(p+u*w,tint(c,1.12+.18*t)),self.pt(p-v*.14*w,tint(c,.53+.15*t))])
            spine.append(peak)
        self.rings(rows)
        return spine
    def apply(self):
        if not self.v:return
        m=self.obj.data
        n0=len(m.vertices); k0=len(m.loops);f0=len(m.polygons)
        co=column(m.vertices,'co',3)
        ink=column(m.color_attributes['Pigment'].data,'color',4)
        idx=column(m.loops,'vertex_index',1,np.int32).ravel()
        start=column(m.polygons,'loop_start',1,np.int32).ravel()
        newidx=np.fromiter((i for f in self.f for i in f),np.int32)+n0
        counts=np.fromiter(map(len,self.f),np.int32)
        newstarts=np.cumsum(counts,dtype=np.int32)-counts+k0
        m.vertices.add(len(self.v));m.loops.add(len(newidx));m.polygons.add(len(counts))
        m.vertices.foreach_set('co',np.concatenate((co,np.asarray(self.v,np.float32))).ravel())
        m.color_attributes['Pigment'].data.foreach_set('color',np.concatenate((ink,np.asarray(self.c,np.float32))).ravel())
        m.loops.foreach_set('vertex_index',np.concatenate((idx,newidx)))
        m.polygons.foreach_set('loop_start',np.concatenate((start,newstarts)))
        m.update(calc_edges=True)
        assert len(m.polygons)==f0+len(counts)
        self.obj[edition+' | carved forms']=self.obj.get(edition+' | carved forms',0)+self.count
        if edition+' | source vertices' not in self.obj:
            self.obj[edition+' | source vertices']=n0
            self.obj[edition+' | source faces']=f0
        print(self.key,self.count,len(self.v),len(self.f),flush=True)
        self.v.clear();self.c.clear();self.f.clear()
