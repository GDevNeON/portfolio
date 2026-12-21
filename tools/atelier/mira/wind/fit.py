"""Infer the walkable lip and seed wind-swept foliage from the A03 painting."""
import sys,json,hashlib,importlib.util,math
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
import trimesh
import onnxruntime as ort

root,model=map(lambda p:Path(p).resolve(),sys.argv[1:3])
src=Path('portfolio-planning/sketches/resources/by Anton Fadeev.jpg')
assert hashlib.sha256(src.read_bytes()).hexdigest()=='577488d5b0484a2bbefd906d84531591cba41e61114d3f3c1574b8046c7b1d9f'
assert hashlib.sha256(model.read_bytes()).hexdigest()=='afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c'
case=root/'cases/A03'
(case/'input').mkdir(parents=True,exist_ok=True)
image=Image.open(src).convert('RGB')
assert image.size==(1000,1333)
image.save(case/'input/scene.png')
rgb=np.array(image)/255.
np.save(root/'pigment.npy',np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4).astype('f4'))
mask=Image.new('L',image.size)
draw=ImageDraw.Draw(mask)
draw.polygon([(172,781),(367,738),(513,716),(449,760),(416,780),(481,818),(523,854),(373,934),(255,958),(114,902),(188,850)],fill=255)
draw.polygon([(193,807),(339,790),(357,814),(193,830)],fill=0)
mask.save(case/'input/floor_mask.png')
opts=ort.SessionOptions()
opts.intra_op_num_threads=4
opts.inter_op_num_threads=1
session=ort.InferenceSession(str(model),opts,providers=['CPUExecutionProvider'])
info=session.get_inputs()[0]
h,w=info.shape[-2:]
if not isinstance(h,int) or not isinstance(w,int):w,h=462,616
raw=np.asarray(image.resize((w,h),Image.Resampling.BICUBIC))/255
tensor=((raw-[.485,.456,.406])/[.229,.224,.225]).transpose(2,0,1)[None].astype('f4')
estimate=session.run(None,{info.name:tensor})[0].squeeze()
relative=np.asarray(Image.fromarray(estimate).resize(image.size,Image.Resampling.BILINEAR))
assert np.isfinite(relative).all()
np.save(root/'relative.npy',relative)
del session
# Geometry from the Atelier source camera. Limit monocular drift to one
# handspan here because the near ridge bends away on the right.
f=1120.
pitch=math.asin(.1332)
c,s=math.cos(pitch),math.sin(pitch)
y,x=np.indices(relative.shape)+.5
v=(666.5-y)/f
prior=(s-c*v)/4.28
valid=np.asarray(mask)>0
a,b=np.polyfit(relative[valid],prior[valid],1)
assert a>0
prediction=a*relative+b
inv=np.where(valid,prior+.3*np.clip(prediction-prior,-.035*prior,.035*prior),prediction)
z=1/np.clip(inv,.001,.5)
folder=case/'depth/da2small'
folder.mkdir(exist_ok=True,parents=True)
np.save(folder/'camera_pts_map.npy',np.stack([(x-500)*z/f,v*z,-z],-1).astype('f4'))
np.save(folder/'valid_mask.npy',np.isfinite(z))
base=root/'Mira-Scene/infer_scripts'
sys.path.insert(0,str(base))
from utils.scene_placement import create_placement_backend
path=base/'4_estimate_floor.py'
spec=importlib.util.spec_from_file_location('floor',path)
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
sys.argv=[str(path),'--demo_dir',str(case.parent),'--ransac_threshold','.05','--ransac_iterations','450','--ransac_max_points','9000','--floor_texture_size','256']
args=mod.parse_args()
args.depth_method='da2small'
ok,msg=mod.process_case(args,case)
print(ok,msg,flush=True)
assert ok
alignment=json.loads((case/'floor/floor_alignment.json').read_text())
plane=np.asarray(alignment['camera_to_floor_transform'])[1]
assert 4.05<plane[3]<4.5
rng=np.random.default_rng(39003)
# Place real bent blades and heather flower heads in Z-up. Every group
# has a planar base. Project the individual roots onto the ledge in Blender.
patches=[(229,859),(323,872),(351,844),(290,904),(383,857),(367,917),(418,838),(401,748),(335,763),(270,777),(453,733),(193,873),(387,795),(369,820),(253,840),(435,826)]
graph=dict(nodes=[],edges=[])
meshes=[];poses=[];groups=[]
for i,(u,t) in enumerate(patches):
    name=f'object_{i:03}'
    graph['nodes'].append(dict(id=name,name='Heath' if i>=12 else 'Oats'))
    graph['edges'].append(dict(child=name,parent='floor',relation='rests_on',operational=True,confidence=1.))
    ray=np.array([(u-500)/f,(666.5-t)/f,-1])
    d=-plane[3]/(plane[:3]@ray)
    depth=.75*d+.25*z[t,u]
    center=np.array([ray[0]*depth,depth*(c+s*ray[1]),0])
    pts=[];faces=[];dyes=[];counts=[]
    for j in range(130 if i<12 else 62):
        q=rng.normal(size=2)*[.29,.095]
        height=rng.uniform(.032,.095) if i<12 else rng.uniform(.06,.13)
        radius=rng.uniform(.002,.008) if i<12 else rng.uniform(.009,.019)
        lean=height*rng.uniform(.50,1.9)
        n=4 if i<12 else 5
        theta=np.arange(n)*2*np.pi/n+rng.uniform(0,np.pi)
        rings=[(0,.7),(.50,1),(.87,.64),(1,.08)] if i<12 else [(0,.12),(.57,.17),(.8,1),(1,.39)]
        tint=rng.choice([[.85,.48,.095],[.98,.81,.39],[1.,.92,.67],[.59,.29,.052]]) if i<12 else rng.choice([[.29,.13,.41],[.54,.29,.64],[.25,.13,.32]])
        start=len(pts)
        for r,(h,k) in enumerate(rings):
            for l,angle in enumerate(theta):
                pts.append([q[0]-lean*h**1.55+k*radius*np.cos(angle),q[1]+.016*h+k*radius*np.sin(angle),h*height])
                dyes.append(tint*(.28+1.05*h))
                a0=start+r*n+l;a1=start+r*n+(l+1)%n
                if r:faces.extend([(a0-n,a1-n,a1),(a0-n,a1,a0)])
        for l in range(1,n-1):
            top=start+3*n
            faces.extend([(start,start+l+1,start+l),(top,top+l,top+l+1)])
        counts.append(n*4)
    p=np.array(pts)
    meshes.append(trimesh.Trimesh(p[:,[0,2,1]]*[1,1,-1],faces,process=False))
    pose=np.eye(4);pose[:3,3]=[center[0],.08,-center[1]]
    poses.append(pose)
    groups.append((p,faces,dyes,counts))
backend=create_placement_backend('geometry')
final,contacts,diagnostics=backend.optimize(meshes,poses,graph,.75)
assert len(contacts)==len(patches) and all(k['status']=='applied' for k in contacts)
for i,(p,faces,dyes,counts) in enumerate(groups):
    p+=final[i][:3,3][[0,2,1]]*[1,-1,1]
    assert abs(p[:,2].min())<1e-5
    np.savez(root/f'wind{i}.npz',p=p.astype('f4'),faces=np.array(faces,'i4'),ink=np.array(dyes,'f4'),counts=counts)
(case/'scene_graph.json').write_text(json.dumps(graph,indent=2))
report=dict(revision=json.loads((root/'tree.json').read_text())['sha'],backend=backend.name,contacts=contacts,
    patches=patches,scale=a,bias=b,plane=plane.tolist(),onnx=ort.__version__,input=[w,h],diagnostics=diagnostics)
(root/'placement.json').write_text(json.dumps(report,indent=2))
print(plane,len(contacts),flush=True)
