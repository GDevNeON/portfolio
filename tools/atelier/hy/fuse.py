"""Combine one global and three overlapping WorldMirror 2 predictions for A01."""
from pathlib import Path
import hashlib, json, sys
import numpy as np
from scipy import ndimage as ndi
from PIL import Image

work=Path(sys.argv[1])
w,h=1920,476
def load(key):
    stats=json.loads((work/(key+'.json')).read_bytes())
    file=work/(key+'.npz')
    assert stats['output']==hashlib.sha256(file.read_bytes()).hexdigest()
    with np.load(file) as archive:
        values={k:archive[k] for k in archive.files}
    return stats,values
def resize(a):
    return np.asarray(Image.fromarray(a).resize((w,h),Image.Resampling.BILINEAR))
def blur(a,sigma):
    return ndi.gaussian_filter(a,sigma,mode='nearest')
def percent(a):
    return np.round(np.percentile(a,[.1,1,5,10,25,50,75,90,95,99,99.9]),5).tolist()
root,pred=load('full')
info={'source':root['input'],'cameraScale':'One global depth scale fitted to the shared, unmodified A01 Atelier 3 survey.','tiles':[]}
# Work in log camera-space depth to keep local residuals scale independent.
coarse=resize(np.log(pred['depth']))
reliable=resize(pred['depth_mask'])
base_conf=resize(pred['depth_conf'])
base_normal=np.dstack([resize(a) for a in pred['normals'].transpose(2,0,1)])
high=np.zeros_like(coarse)
weights=np.zeros_like(coarse)
normals=np.zeros_like(base_normal)
for name in ('west','center','east'):
    meta,local=load(name)
    assert meta['input']==root['input'] and meta['checkpoint']==root['checkpoint']
    x,_,r,_=meta['extent']
    core=np.s_[:,x:r]
    local_log=np.log(local['depth'])
    assert local_log.shape==coarse[core].shape
    residual=local_log-coarse[core]
    smooth=blur(residual,12)
    # Never let a confident crop replace the global planes and camera scale.
    # Limit correction near conflicting silhouettes and very low-confidence pixels.
    delta=residual-smooth
    trust=np.clip((local['depth_conf']-1)/(np.median(local['depth_conf'])-1+1e-6),.1,1)
    trust*=np.minimum(local['depth_mask'],reliable[core])
    trust*=np.exp(-np.square(delta/.18))
    u=np.arange(r-x,dtype='f4')
    feather=np.ones_like(u)
    if x>0:feather*=np.sin(.5*np.pi*np.minimum(1,(u+.5)/180))**2
    if r<w:feather*=np.sin(.5*np.pi*np.minimum(1,(r-x-.5-u)/180))**2
    weight=feather[None,:]*trust
    high[core]+=np.clip(delta,-.045,.045)*weight
    weights[core]+=weight
    normals[core]+=local['normals']*weight[:,:,None]
    info['tiles'].append(dict(key=name,range=[x,r],meanWeight=float(weight.mean()),depth=percent(local['depth'])))
logz=coarse+.82*high/np.maximum(1,weights)
normals=(normals+base_normal*.5)/(.5+weights[:,:,None])
normals/=np.maximum(1e-7,np.linalg.norm(normals,axis=-1,keepdims=True))
depth=np.exp(logz)
survey=np.fromfile(work/'atelier-probe/front.depth','f4').reshape(h,w)
scale=np.median(survey[:,448:])/np.median(depth[:,448:])
depth*=scale
info.update(scale=float(scale),rawDepth=percent(pred['depth']),depth=percent(depth),mask=percent(reliable),
            depthConf=percent(base_conf),tileChange=percent(logz-coarse),
            correctionsOver1Percent=float((abs(logz-coarse)>.01).mean()))
np.savez(work/'fusion.npz',depth=depth,normals=normals,confidence=base_conf,mask=reliable,base=np.exp(coarse)*scale)
(work/'fusion.json').write_text(json.dumps(info,indent=2))
# Diagnostic plots. Geometry, confidence and directions only.
def field(a,lo=None,hi=None):
    if lo is None:lo,hi=np.percentile(a,[1,99])
    gray=np.uint8(np.clip((a-lo)/max(1e-8,hi-lo),0,1)*255)
    return np.repeat(gray[:,:,None],3,axis=-1)
plots=[field(-logz),np.uint8(np.clip((normals+1)*127.5,0,255)),field(reliable,0,1),
       field(logz-coarse,-.024,.024)]
diag=Image.fromarray(np.concatenate(plots,axis=0))
diag.thumbnail((1440,1500))
diag.save(work/'fields.png')
print('z range',info['depth'],'mask',info['mask'],'mean coverage',weights.mean(),flush=True)
print('stratified grid, 60 px high x 128 px wide')
print(np.round(depth[30::60,64::128]).astype(int))
