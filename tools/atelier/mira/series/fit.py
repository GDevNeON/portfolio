"""Local inverse depth + calibrated support pixels + native Mira plane and contact stages."""
from pathlib import Path
import sys,hashlib,importlib.util,json,math
import numpy as np
from PIL import Image
import onnxruntime as ort
import trimesh
args=sys.argv[1:]
work,model=map(lambda p:Path(p).resolve(),args[:2])
assert hashlib.sha256(model.read_bytes()).hexdigest()=='afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c'
base=work/'Mira-Scene/infer_scripts'
sys.path.insert(0,str(base))
from utils.scene_placement import create_placement_backend
spec=importlib.util.spec_from_file_location('mira_floor',base/'4_estimate_floor.py')
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
manifest=json.loads(Path('portfolio/src/foundation/config/source-manifest.json').read_text(encoding='utf8'))
opts=ort.SessionOptions();opts.intra_op_num_threads=4;opts.inter_op_num_threads=1
session=ort.InferenceSession(str(model),opts,providers=['CPUExecutionProvider'])
info=session.get_inputs()[0]
# Symbol, pitch in pixels, aspect ratio of a base to height, piece count, patch count, palette in linear RGB
design={
 'A04':('Tidal brass rosette',3,.95,8,12,[[.17,.31,.36],[.83,.53,.14],[.88,.8,.55]]),
 'A05':('Meadow fern',6,.075,21,42,[[.26,.52,.013],[.62,.8,.055],[.83,.82,.23]]),
 'A06':('Windblown seed',7,.042,19,48,[[.22,.24,.065],[.91,.72,.31],[.49,.45,.185]]),
 'A07':('Amber finial',6,.16,1,31,[[.15,.045,.025],[.51,.231,.053],[1.5,.82,.28]]),
 'A08':('Prismatic outcrop',11,.20,5,38,[[.034,.57,.78],[.25,.12,.76],[.49,.98,1.1]]),
 'A09':('Verge blossom',6,.12,13,42,[[.035,.22,.097],[.155,.454,.278],[.91,.62,.48]]),
 'A01':('Crocus and leaf',4,.10,15,56,[[.59,.19,.032],[.99,.56,.053],[1.15,.93,.47]])}

def tuft(id,scale,rng):
    title,size,aspect,amount,count,palette=design[id]
    pts=[];tri=[];pig=[]
    for j in range(amount):
        angle=math.tau*j/amount
        cs=np.array([math.cos(angle),math.sin(angle)])
        height=scale*size*rng.uniform(.61,1.33)
        width=aspect*height
        spread=rng.uniform(.04,1.08)*height
        offset=cs*spread
        lean=cs*height*.42
        sides=5
        if id=='A04':
            offset=cs*scale*3.8;lean=cs*scale*2; height=scale*1.85
            profile=[(0,.56,0),(.46,.68,1),(1,.23,2)]
        elif id=='A07':
            offset=lean=np.zeros(2);sides=8
            profile=[(0,1.4,0),(.20,.99,1),(.54,.36,0),(.66,1.24,1),(.83,1.12,2),(1,.09,1)]
        elif id=='A08':
            profile=[(0,.79,1),(.18,1,0),(.80,.85,0),(1,.042,2)]
        elif id=='A05':
            lean+=cs*.66*height
            profile=[(0,.24,0),(.46,1.24,0),(.73,.77,1),(1,.055,2)]
        elif id=='A06':
            lean[0]-=height*.77
            profile=[(0,.37,0),(.69,.24,0),(.82,1,2),(1,.14,1)]
        else:
            profile=[(0,.15,0),(.54,.14,0),(.67,.88,1),(.90,1.03,2),(1,.61,1)]
        start=len(pts)
        bright=rng.uniform(.76,1.06)
        for l,(h,r,k) in enumerate(profile):
            for side in range(sides):
                theta=angle+math.tau*side/sides
                xy=offset+lean*h**1.6+width*r*np.array([math.cos(theta),math.sin(theta)])
                pts.append([xy[0],height*h,xy[1]])
                pig.append(np.array(palette[k])*bright*(.85+.13*np.cos(theta)))
                a=start+l*sides+side;b=start+l*sides+(side+1)%sides
                if l:tri.extend([(a-sides,b,b-sides),(a-sides,a,b)])
        top=start+sides*(len(profile)-1)
        for side in range(1,sides-1):tri.extend([(start,start+side,start+side+1),(top,top+side+1,top+side)])
    return np.array(pts),np.array(tri),np.array(pig)

def fit(id):
    folder=work/id
    source=json.loads((folder/'source.json').read_text())
    ref=next(r for r in manifest['sources'] if r['sourceId']==id)
    jpg=Path('portfolio-planning/sketches/resources')/ref['filename']
    assert hashlib.sha256(jpg.read_bytes()).hexdigest()==ref['sha256']
    image=Image.open(jpg).convert('RGB')
    w,h=image.size
    assert [w,h]==source['size']
    case=folder/'cases'/id
    (case/'input').mkdir(parents=True,exist_ok=True)
    image.save(case/'input/scene.png')
    rgb=np.array(image,dtype='f4')/255
    np.save(folder/'pigment.npy',np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4).astype('f4'))
    ih,iw=info.shape[-2:]
    if not isinstance(iw,int) or not isinstance(ih,int):
        iw,ih=[14*round(x*616/max(w,h)/14) for x in (w,h)]
    raw=np.asarray(image.resize((iw,ih),Image.Resampling.BICUBIC))/255
    tensor=((raw-[.485,.456,.406])/[.229,.224,.225]).transpose(2,0,1)[None].astype('f4')
    depth=session.run(None,{info.name:tensor})[0].squeeze()
    relative=np.asarray(Image.fromarray(depth).resize((w,h),Image.Resampling.BILINEAR))
    np.save(folder/'relative.npy',relative)
    data=np.load(folder/'support.npy')
    # Exclude extremes from other tiers. Each mask is a projected support,
    # never the entire background, horizon or cloud bank.
    axis=data[:,7]
    if id=='A07':data=data[axis<-.65]
    if id=='A08':data=data[axis<-.08]
    if id=='A01':data=data[axis<21]
    assert len(data)>120,id
    u,v=data[:,:2].astype(int).T
    observed=-data[:,4]
    rng=np.random.default_rng(703+int(id[-1]))
    r=relative[v,u]
    a,b=np.polyfit(r,1/observed,1)
    if a<0:a,b=0,1/np.median(observed)
    pred=1/np.maximum(.0001,a*r+b)
    corrected=observed+.20*np.clip(pred-observed,-.03*observed,.03*observed)
    points=np.zeros((h,w,3),dtype='f4')
    points[v,u]=data[:,2:5]*(corrected/observed)[:,None]
    mask=np.zeros((h,w),bool);mask[v,u]=True
    Image.fromarray(mask).save(case/'input/floor_mask.png')
    dep=case/'depth/da2small';dep.mkdir(exist_ok=True,parents=True)
    np.save(dep/'camera_pts_map.npy',points)
    np.save(dep/'valid_mask.npy',mask)
    tolerance=np.median(observed)*(.003 if id in ['A04','A07'] else .012)
    sys.argv=['4_estimate_floor.py','--demo_dir',str(case.parent),'--ransac_threshold',str(tolerance),
              '--ransac_iterations','500','--ransac_max_points','8000','--min_floor_inliers','75','--floor_texture_size','256']
    opt=mod.parse_args();opt.depth_method='da2small'
    ok,msg=mod.process_case(opt,case)
    assert ok,(id,msg)
    aligned=json.loads((case/'floor/floor_alignment.json').read_text())
    transform=np.array(aligned['camera_to_floor_transform'])
    aligned_points=points[v,u]@transform[:3,:3].T+transform[:3,3]
    candidates=np.flatnonzero(abs(aligned_points[:,1])<tolerance)
    title,size,aspect,amount,count,palette=design[id]
    rng.shuffle(candidates)
    selected=[]
    for index in candidates:
        uv=data[index,:2]
        if all(np.linalg.norm(data[j,:2]-uv)>size*2.9 for j in selected):selected.append(index)
        if len(selected)>=count:break
    assert len(selected)>=4,id
    graph=dict(nodes=[],edges=[])
    poses=[];meshes=[];groups=[];patches=[]
    fx=.5*w/max(p[0]/-p[2] for p in source['frame'])
    for i,j in enumerate(selected):
        key=f'object_{i:03}'
        graph['nodes'].append(dict(id=key,name=title))
        graph['edges'].append(dict(child=key,parent='floor',relation='rests_on',operational=True,confidence=1.))
        scale=observed[j]/fx
        p,tri,ink=tuft(id,scale,rng)
        pose=np.eye(4);pose[:3,3]=aligned_points[j]
        pose[1,3]=scale*1.5
        poses.append(pose)
        mesh=trimesh.Trimesh(p,tri,process=False)
        assert mesh.is_watertight and mesh.is_winding_consistent
        meshes.append(mesh);groups.append((p,tri,ink,scale))
        patches.append(dict(name=title,pixel=[int(u[j]),int(v[j])],surface=data[j,5:8].tolist()))
    backend=create_placement_backend('geometry')
    final,contacts,diagnostics=backend.optimize(meshes,poses,graph,.75)
    assert len(contacts)==len(selected) and all(k['status']=='applied' for k in contacts)
    world=np.asarray(source['camera'])@np.linalg.inv(transform)
    for i,(p,tri,ink,scale) in enumerate(groups):
        placed=p@final[i][:3,:3].T+final[i][:3,3]
        assert abs(placed[:,1].min())<1e-5
        xyz=placed@world[:3,:3].T+world[:3,3]
        # Reconcile the support plane with each actual mesh hit, including
        # a short buried section where the ground slopes under the roots.
        contact=world[:3,:3]@final[i][:3,3]+world[:3,3]
        xyz+=np.asarray(patches[i]['surface'])-contact
        xyz[:,2]-=.30*scale
        np.savez(folder/f'wind{i}.npz',p=xyz.astype('f4'),faces=tri.astype('i4'),ink=ink.astype('f4'),counts=[len(p)])
    (case/'scene_graph.json').write_text(json.dumps(graph,indent=2))
    report=dict(revision=json.loads((work/'tree.json').read_text())['sha'],backend=backend.name,contacts=contacts,
        patches=patches,scale=float(a),bias=float(b),plane=transform[1].tolist(),inliers=len(candidates),candidates=len(data),
        input=[iw,ih],onnx=ort.__version__,tolerance=tolerance,diagnostics=diagnostics)
    (folder/'placement.json').write_text(json.dumps(report,indent=2))
    print(id,'fit',len(candidates),len(data),'placed',len(selected),'normal',transform[1],flush=True)
if __name__=='__main__':
    for scene in args[2:]:
        try:fit(scene)
        except Exception:
            import traceback
            traceback.print_exc()
            print('FAILED',scene,flush=True)
    assert all((work/k/'placement.json').exists() for k in args[2:])
