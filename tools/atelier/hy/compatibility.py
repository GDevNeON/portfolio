"""Check the actual WorldMirror 2.0 source, checkpoint, CPU variant and A01 outputs offline."""
import json,hashlib,struct,sys,platform,subprocess
from pathlib import Path
import numpy as np
from fetch import git,hf,model_hash
work=Path(sys.argv[1])
def read(p):return json.loads((work/p).read_bytes())
def sha(p):
    with (work/p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def blob(p):
    raw=p.read_bytes()
    return hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()

tree,weights=read('tree.json'),read('hf.json')
assert tree['sha']==git and weights['sha']==hf
blobs={item['path']:item['sha'] for item in tree['tree'] if item['type']=='blob'}
original=work/'upstream'
checked=0
for p in original.rglob('*'):
    if p.is_file() and p.suffix!='.pyc':
        ref=p.relative_to(original).as_posix()
        assert blobs[ref]==blob(p),ref
        checked+=1
module='hyworld2/worldrecon/hyworldmirror/'
changed=[]
for name in blobs:
    if name.startswith(module) and name.endswith('.py'):
        target=work/'cpu/hyworldmirror'/name[len(module):]
        if blob(target)!=blobs[name]:
            changed.append(name[len(module):])
assert sorted(changed)==['models/layers/attention.py','models/layers/vision_transformer.py','models/models/worldmirror.py']
files={item['rfilename']:item for item in weights['siblings']}
model='HY-WorldMirror-2.0/'
assert blob(work/'config.json')==files[model+'config.json']['blobId']
conf=read('config.json')
assert all(conf['enable_'+k] for k in ['cam','depth','pts','norm','cond'])
file='model.safetensors'
info=files[model+file]
assert info['size']==(work/file).stat().st_size
with (work/file).open('rb') as f:
    n=struct.unpack('<Q',f.read(8))[0]
    header=json.loads(f.read(n))
aliases=header.pop('__metadata__',{})
assert len(aliases)==48 and all(v in header and k not in header for k,v in aliases.items())
header.update({k:header[v] for k,v in aliases.items()})
gs=[k for k in header if k.startswith(('gs_head.','gs_renderer.'))]
used=[k for k in header if k not in gs]
assert all(header[k]['dtype']=='F32' for k in used)
results={}
for label in ['full','west','center','east']:
    rec=read(label+'.json')
    assert rec['github']==git and rec['hf']==hf and rec['checkpoint']==model_hash
    assert rec['loadedTensors']==len(used)==1526
    assert rec['enabledParameters']==1230365533 and rec['device']=='cpu' and rec['dtype']=='float32'
    assert sha(label+'.npz')==rec['output']
    w,h=rec['resolution']
    assert w%conf['patch_size']==h%conf['patch_size']==0
    with np.load(work/(label+'.npz')) as pack:
        for k in ('depth','depth_mask','depth_conf','normals','pts3d','camera_intrs','camera_poses'):
            assert np.isfinite(pack[k]).all(),k
        assert pack['pts3d'].shape==pack['normals'].shape==(h,w,3)
        assert pack['depth'].shape==pack['depth_mask'].shape==(h,w) and (pack['depth']>0).all()
        assert pack['camera_intrs'].shape==(3,3)
        results[label]=dict(size=[w,h],depthMin=float(pack['depth'].min()),depthMax=float(pack['depth'].max()),
            camera=list(pack['camera_poses'].shape),seconds=rec['seconds'])
assert model_hash==info['lfs']['sha256']==sha(file)
gpu=subprocess.check_output(['nvidia-smi','--query-gpu=name,driver_version,compute_cap,memory.total','--format=csv,noheader'],text=True).splitlines()
report=dict(model=rec['model'],revision=git,weightsRevision=hf,checkpointSha256=model_hash,configSha256=sha('config.json'),
            sourceFiles=checked,patchedFiles=changed,os=platform.platform(),python=platform.python_version(),
            torch=rec['torch'],gpu=gpu,tensors=len(used),sharedAliases=len(aliases),skippedGS=len(gs),parameters=rec['enabledParameters'],
            input='one image and three overlapping crops of it, camera intrinsics prior',outputs=results,
            runtime='custom CPU FP32, strict tensor loading, no gsplat or FlashAttention',
            untested=['stock GPU environment','multi-view acquisition','3DGS','HY-Pano','WorldNav','WorldStereo','World Composition'])
(work/'compatibility.json').write_text(json.dumps(report,indent=2))
print('Verified',checked,'upstream files,',len(used),'active tensors,',len(gs),'splat tensors skipped,',list(results))
