"""Regrade the existing river and the original 16 bank solids in metres."""
import bmesh
from workshop import *

def level(y):
    return -9.65+.00803*y

def river():
    o=groups['07']
    m=o.data
    co=column(m.vertices,'co',3)
    col=column(m.color_attributes['Pigment'].data,'color',4)
    n=493*109
    assert len(co)>2*n and np.ptp(co[:493,1])<240
    # The original grid submits almost all the far-water area as very long
    # splinters. Redistribute stations logarithmically in metres, follow the
    # same thalweg and interpolate the authored colours between old stations.
    source=co[:n].reshape(109,493,3)
    old=source[:,:,1].mean(axis=1).copy()
    y=np.geomspace(2100,151,109)[:,None]
    x=np.linspace(-1.037,.995,493)[None,:]*y
    phase=x*.34+y*.73
    z=level(y)+.044*np.sin(phase)*np.sin(.47*x-.22*y)+.027*np.sin(1.36*y+.92*x)
    t=np.interp(y[:,0],old[::-1],np.arange(108,-1,-1))
    lo=np.minimum(t.astype(int),107)
    a=(t-lo)[:,None,None]
    ink=col[:n].reshape(109,493,4)
    ink[:]=(1-a)*ink[lo]+a*ink[lo+1]
    source[:,:,0]=x
    source[:,:,1]=y
    source[:,:,2]=z
    # Continue the river into its closed basin instead of a paper-thin sheet.
    co[-n:]=co[:n]
    co[-n:,2]-=22
    col[-n:,:3]=col[:n,:3]*(.28,.42,.53)
    m.vertices.foreach_set('co',co.ravel())
    m.color_attributes['Pigment'].data.foreach_set('color',col.ravel())
    m.update()
    o['A01 | river stations']=109
    o['A01 | bed depth metres']=22.

def banks(k):
    o=groups[k]
    m=o.data
    co=column(m.vertices,'co',3)
    cap=sorted([min(f.vertices) for f in m.polygons if len(f.vertices)==19])
    assert len(cap)==(16 if k=='08' else 8)
    runs=[]
    for index,(a,b) in enumerate(zip(cap[::2],cap[1::2])):
        run=co[a:b+19].reshape(-1,19,3)
        rim=run[:,9].copy()
        base=run[:,17].copy()
        rear=run[:,0].copy()
        clearance=base[:,2]-level(base[:,1])
        # Respect all three soffits on the main arch and the small forebay
        # opening. Set the adjoining piers into the bed rather than flatten
        # the arch or stretching its side walls along a viewing direction.
        opening=(k=='09' and index in (0,1)) or (k=='10' and index==1)
        head=np.clip((clearance-4.3)/3.4,0,1) if opening else np.zeros(len(run))
        head=head**2*(3-2*head)
        target=np.minimum(base[:,2],level(base[:,1])-1.82-.39*np.sin(.4*base[:,0]))
        delta=(target-base[:,2])*(1-head)
        for j in range(11,18):
            f=(j-10)/7
            run[:,j,2]+=delta*f**2
            run[:,j,:2]+=(rim[:,:2]-base[:,:2])*(.36*f**2)
        foot=run[:,17]
        heel=run[:,18]
        heel[:,:2]=rear[:,:2]*.97+foot[:,:2]*.03
        heel[:,2]=np.minimum(foot[:,2]-.4+head*.32,rear[:,2]-.62)
        # Reinforce the ends of the abutments. Keep a record of the native
        # foundation edges so only these runs receive underside cross-sections.
        runs.append((a,b,max(2,min(14,round(np.median(np.linalg.norm(foot-heel,axis=1))/8)))))
    m.vertices.foreach_set('co',co.ravel())
    m.update()
    bm=bmesh.new()
    bm.from_mesh(m)
    bm.verts.ensure_lookup_table()
    for a,b,count in runs:
        edges=[bm.edges.get((bm.verts[j+17],bm.verts[j+18])) for j in range(a,b+1,19)]
        assert all(edges)
        # Give the long soffits a camber. Collinear cuts on the end caps
        # otherwise make zero-area triangles when Blender tessellates them.
        bmesh.ops.subdivide_edges(bm,edges=edges,cuts=count,use_grid_fill=True)
        bm.verts.ensure_lookup_table()
        for j in range(a,b+1,19):
            first,last=bm.verts[j+17],bm.verts[j+18]
            length=(last.co-first.co).length
            previous=None
            v=first
            for i in range(count):
                t=(i+1)/(count+1)
                vnext=min((e.other_vert(v) for e in v.link_edges if e.other_vert(v)!=previous),
                          key=lambda q:(q.co-first.co.lerp(last.co,t)).length)
                assert (vnext.co-first.co.lerp(last.co,t)).length<.007
                vnext.co.z+=min(.49,length*.011)*sin(t*pi)
                previous,v=v,vnext
            assert last in [e.other_vert(v) for e in v.link_edges]
    bm.normal_update()
    bm.to_mesh(m)
    bm.free()
    m.update()
    o['A01 | bank runs']=len(runs)

def shallow_channels():
    # The three original channel strokes were round tubes on a vertical
    # section at y=421. Retain their topology and change the cross sections
    # into low, irregular crests along the water, keeping the basalt intact.
    m=groups['23'].data
    co=column(m.vertices,'co',3)
    col=column(m.color_attributes['Pigment'].data,'color',4)
    select=co[:,1]>390
    assert 600<select.sum()<1600
    x,y,z=co[select].T
    depth=463+6.2*z
    x=x*1.094+np.sin(depth*.26)*.41
    a=.044*np.sin(x*.34+depth*.73)*np.sin(.47*x-.22*depth)+.027*np.sin(1.36*depth+.92*x)
    height=level(depth)+a+.029+(y-420.8)*.022
    co[select]=np.column_stack((x,depth,height))
    factor=(.7+.21*np.sin(x*.57+depth*.27)+.06*np.cos(x*1.43))[:,None]
    col[select,:3]=.28*col[select,:3]+factor*np.array([.052,.421,.475])
    m.vertices.foreach_set('co',co.ravel())
    m.color_attributes['Pigment'].data.foreach_set('color',col.ravel())
    m.update()

def grade():
    river()
    shallow_channels()
    for k in ('08','09','10'):banks(k)
    for o in groups.values():
        m=o.data
        edges=column(m.loops,'edge_index',1,np.int32)
        assert np.all(np.bincount(edges.ravel(),minlength=len(m.edges))==2),o.name
