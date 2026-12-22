"""Register HY-World to the approved solid Atelier survey. No geometry built from pixel grids."""
from pathlib import Path
import json,sys,hashlib
import numpy as np
from scipy import ndimage as ndi
from PIL import Image
from fetch import model_hash

work,base=map(Path,sys.argv[1:3])
read=lambda path:json.loads(path.read_bytes())
def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
input_path=Path('portfolio-planning/sketches/resources/young-qin-10re.jpg')
original=sha(input_path)
source=base/'A01/A01.blend'
assert sha(source)=='57569c24f114eb79338046fc6044f114e1995bed3e9808f74b3f841cd58cae63'
assert original=='90a674b1fe09c69cbb61380ec76120ab87a2ea0cb6f0b7b8115cd49904bcd29b'
for key in ['full','west','center','east']:
    meta=read(work/(key+'.json'))
    assert meta['input']==original and meta['checkpoint']==model_hash
    assert sha(work/(key+'.npz'))==meta['output']
rgb=np.array(Image.open(input_path).convert('RGB'),dtype='f4')/255
linear=np.where(rgb>.04045,((rgb+.055)/1.055)**2.4,rgb/12.92).astype('f4')
with np.load(work/'fusion.npz') as pack:
    predicted,mask,conf,norm=[pack[k] for k in ('depth','mask','confidence','normals')]
probe=work/'atelier-probe'
camera=read(probe/'geometry.json')
assert camera['hash']==sha(base/'A01/A01.mesh')=='ce5a62e54f9b012aa8faea079c0572901cdff2a6cbc218e8e6eec8c3e8ae0325'
measured=np.fromfile(probe/'front.depth','f4').reshape(476,1920)
ids=np.fromfile(probe/'front.index','i4').reshape(476,1920)
names=['']+[obj['name'].split(' ')[0] for obj in camera['objects']]
keys=np.array(names)[ids]
v,u=np.indices(measured.shape,dtype='f4')
valid=(u>=448)&(measured>24)&(measured<1900)&~np.isin(keys,['01','02','24','31','20'])
# Weight the samples by inlier mask, confidence and local disagreement between camera hits.
delta=np.log(predicted/np.maximum(1.,measured))
certainty=np.clip((conf-1)/max(.001,np.median(conf[valid])-1),.14,1)*(.18+.82*mask)
silhouette=ndi.maximum_filter(measured,5)-ndi.minimum_filter(measured,5)
certainty*=np.where(silhouette>measured*.075,.24,1.)
certainty*=np.clip((u-448)/55,0,1)
# Independent feature strengths on the depth and normal maps drive placement and scale
# of new solid components. No image colour or alpha is used to generate silhouettes.
def gradient(x):
    return np.hypot(ndi.sobel(x,0),ndi.sobel(x,1))/8
curvature=sum(gradient(ndi.gaussian_filter(a,1.2)) for a in norm.transpose(2,0,1))
relief=gradient(ndi.gaussian_filter(np.log(predicted),1.2))
score=(np.minimum(curvature/.22,1)*.62+np.minimum(relief/.026,1)*.38)*(.3+certainty*.7)
# A single metric frame in native Blender coordinates for all objects, including hidden faces.
eye=np.array(camera['cameras']['front']['eye'])
fw=np.array(camera['cameras']['front']['center'])-eye
fw/=np.linalg.norm(fw)
right=np.array([1.,0.,0.])
up=np.cross(right,fw)
cloud=eye+(fw+(u[valid,None]+.5-960)*right/1240+(238-v[valid,None]-.5)*up/1240)*measured[valid,None]
# A conservative partial fit keeps the actual thickness, passages and supporting piers.
# Use gently varying 3D translations rather than assigning a new Z to each vertex.
gain=np.tanh(.96*delta[valid])*.083
lateral=norm[valid,0]*.00185
vertical=norm[valid,1]*.00175
move=(cloud-eye)*gain[:,None]+(right*lateral[:,None]-up*vertical[:,None])*measured[valid,None]
fields=[]
for i,(step,lo,hi) in enumerate([(2.6,20,235),(8.,157,714),(23.,500,1960)]):
    start=np.array([-.83*hi,lo-12*step,43-.31*hi])
    size=np.ceil((np.array([.83*hi,hi+12*step,43+.265*hi])-start)/step).astype(int)
    use=(cloud[:,1]>lo-6*step)&(cloud[:,1]<hi+6*step)
    cell=np.rint((cloud[use]-start)/step).astype('i4')
    flat=np.ravel_multi_index(cell.T,size,mode='clip')
    weights=certainty[valid][use].astype(float)
    def smooth(s):
        counts=np.bincount(flat,weights*s,minlength=int(size.prod())).reshape(size).astype('f4')
        return ndi.gaussian_filter(counts,(4.0,6.0,4.0),mode='constant')
    den=smooth(1)
    anchor=np.percentile(den[den>0],60)*.12
    vec=np.stack([smooth(component)/(den+anchor) for component in move[use].T],axis=-1)
    # Limit neighbouring displacement differences to keep the mapping continuous.
    for _ in range(14):
        jump=max(float(np.linalg.norm(np.diff(vec,axis=j),axis=-1).max()/step) for j in range(3))
        if jump<.44:break
        vec=ndi.gaussian_filter(vec,(1.,1.,1.,0))
    vec*=min(1.,.44/jump)
    assert np.isfinite(vec).all()
    path=work/f'world-{i}.npy'
    np.save(path,vec)
    fields.append(dict(file=path.name,origin=start.tolist(),step=step,lo=lo,hi=hi,sha256=sha(path),
        bounds=size.tolist(),samples=int(use.sum()),maxShift=float(np.linalg.norm(vec,axis=-1).max())))
# Sample candidates in the original volume by object identity and fitted normal changes.
seeds={}
rng=np.random.default_rng(187123)
for k,n in [('05',550),('06b',280),('09',560),('10',580),('14',310),('15',280),('11',200),('18',400),('08',600),('07',430),('21',135)]:
    ok=(keys==k)&valid
    ys,xs=np.where(ok)
    rank=(score[ok]**1.65+.008)*(.18+certainty[ok])
    chosen=rng.choice(len(rank),min(n,len(rank)),replace=False,p=rank.astype(float)/rank.astype(float).sum())
    seeds[k]=np.column_stack([xs[chosen]+.5,ys[chosen]+.5,score[ok][chosen],predicted[ok][chosen],measured[ok][chosen],norm[ok][chosen]]).astype('f4')
np.savez(work/'landmarks.npz',**seeds)
np.savez(work/'palette.npz',colour=linear,seen=measured,certainty=certainty,bands=keys)
"""Export WorldMirror's unmodified point predictions for independent inspection, never as render geometry."""
def write_cloud(work,base,rgb):
    dest=base/'A01-HY'
    dest.mkdir(parents=True,exist_ok=True)
    with np.load(work/'full.npz') as p:
        points=p['pts3d']
    h,w,c=points.shape
    assert c==3 and np.isfinite(points).all()
    out=dest/'A01-WorldMirror.ply'
    colour=np.asarray(Image.open(rgb).convert('RGB').resize((w,h),Image.Resampling.LANCZOS))
    entry=np.empty((h,w),dtype=[('xyz','<f4',3),('colour','u1',3)])
    entry['xyz']=points
    entry['colour']=colour
    with out.open('wb') as f:
        f.write(f"""ply
format binary_little_endian 1.0
comment A01 raw WorldMirror 2.0 point estimates, model frame, unregistered
element vertex {w*h}
property float x
property float y
property float z
property uchar red
property uchar green
property uchar blue
end_header
""".encode('ascii'))
        f.write(entry.tobytes())
    return sha(out),w*h
raw,count=write_cloud(work,base,input_path)
report=dict(rawPly=raw,rawPoints=count,input=original,checkpoint=model_hash,sourceBlend=sha(source),guide=sha(work/'fusion.npz'),
    valid=int(valid.sum()),levels=fields,landmarks=sha(work/'landmarks.npz'),palette=sha(work/'palette.npz'),
    depthDisagreement=np.percentile(np.abs(delta[valid]),[10,50,90]).tolist())
(work/'assembly.json').write_text(json.dumps(report,indent=2))
print('Fit',report['valid'],'volume anchors. Max shifts:',[(r['step'],r['maxShift']) for r in fields])
