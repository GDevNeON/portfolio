"""Single-image CPU reconstruction with Tencent HY-World 2.0 / WorldMirror 2.

Use the released model, a read-only memory map and native torch float attention.
The only camera prior is the field of view of the two A01 review cameras.
"""
from pathlib import Path
import argparse, time, json, hashlib, shutil, sys, mmap, struct, warnings
import numpy as np
from PIL import Image
import torch
from fetch import git, hf, model_hash

parser=argparse.ArgumentParser()
parser.add_argument("work",type=Path)
parser.add_argument("--plan",action="store_true")
parser.add_argument("--passes",nargs="+",default=["full","west","center","east"])
parser.add_argument("--threads",type=int,default=4)
args=parser.parse_args()
work=args.work.resolve()
torch.set_num_threads(args.threads)
torch.set_num_interop_threads(1)
torch.manual_seed(1)

# Patch only a private copy. Keep downloaded modules intact for hash checks.
src=work/'upstream/hyworld2/worldrecon/hyworldmirror'
clone=work/'cpu/hyworldmirror'
shutil.copytree(src,clone,dirs_exist_ok=True)
shutil.copyfile(work/'License.txt',work/'cpu/License.txt')
terms=(work/'License.txt').read_text(encoding='utf8')
notice=next(line for line in terms.splitlines() if 'must be accompanied' in line)
(work/'cpu/Notice.txt').write_text(notice.split('following notice: “')[1].rsplit('”',1)[0]+'\n',encoding='utf8')
def patch(name,a,b):
    path=clone/'models'/name
    text=path.read_text(encoding='utf8')
    assert text.count(a)==1,(path,a)
    changed='# MODIFIED for local CPU inference in the A01 test. See portfolio/tools/atelier/hy/infer.py.\n'
    path.write_text(changed+text.replace(a,b),encoding='utf8')
patch('layers/attention.py','from flash_attn.flash_attn_interface import flash_attn_func as flash_attn_func_v2',
      'flash_attn_func_v2 = None  # CPU uses native FP32 scaled_dot_product_attention')
patch('models/worldmirror.py','from .rasterization import GaussianSplatRenderer',
      'GaussianSplatRenderer = None  # depth, normals, points and cameras only')
patch('layers/vision_transformer.py','torch.linspace(0, drop_path_rate, depth)',
      'torch.linspace(0, drop_path_rate, depth, device="cpu")')
sys.path.insert(0,str(work/'cpu'))
from hyworldmirror.models.models.worldmirror import WorldMirror

def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
checkpoint=work/'model.safetensors'
if not args.plan:
    assert checkpoint.stat().st_size==5053553272
    assert sha(checkpoint)==model_hash,'Unexpected WorldMirror checkpoint'
conf=json.loads((work/'config.json').read_bytes())
conf.update(enable_gs=False,enable_bf16=False)
with torch.device('meta'):
    model=WorldMirror(**conf)
with checkpoint.open('rb') as f:
    header_length=struct.unpack('<Q',f.read(8))[0]
    assert 0<header_length<4_000_000
    header=json.loads(f.read(header_length))
    if not args.plan: mm=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
aliases=header.pop('__metadata__',{})
state={}
spec=model.state_dict()
for key,tensor in spec.items():
    wanted=aliases.get(key,key)
    entry=header[wanted]
    assert entry['dtype']=='F32' and list(tensor.shape)==entry['shape'],key
    start,end=entry['data_offsets']
    assert end-start==4*tensor.numel() and 0<=start<end<=5053553272-8-header_length
    if not args.plan:
        with warnings.catch_warnings():
            warnings.filterwarnings('ignore',message='The given buffer is not writable.*')
            state[key]=torch.frombuffer(mm,dtype=torch.float32,count=tensor.numel(),offset=8+header_length+start).view(tensor.shape)
unmatched=[k for k in header if k not in spec and not k.startswith(('gs_head.','gs_renderer.'))]
assert not unmatched,unmatched[:5]
params=sum(x.numel() for x in model.parameters())
print('Architecture OK',len(spec),params,'nonpersistent',[(k,v.device.type) for k,v in model.named_buffers() if k not in spec],flush=True)
if args.plan:sys.exit(0)
model.load_state_dict(state,strict=True,assign=True)
del state,spec
model.eval().requires_grad_(False)
assert all(t.device.type=='cpu' for t in list(model.parameters())+list(model.buffers()))
source=Path('portfolio-planning/sketches/resources/young-qin-10re.jpg')
digest=sha(source)
assert digest=='90a674b1fe09c69cbb61380ec76120ab87a2ea0cb6f0b7b8115cd49904bcd29b'
raw=Image.open(source).convert('RGB')
W,H=raw.size
assert (W,H)==(1920,476)
passes={'full':(0,W,1344,336),'west':(0,784,784,476),'center':(568,1352,784,476),'east':(1136,1920,784,476),
        'free':(0,W,1344,336),'lite':(0,W,1008,252),'native':(0,W,1918,476)}
for key in args.passes:
    left,right,w,h=passes[key]
    frame=raw.crop((left,0,right,H)).resize((w,h),Image.Resampling.LANCZOS)
    image=torch.from_numpy(np.array(frame)).permute(2,0,1).float().div_(255.)[None,None].contiguous()
    # Calibrate to A01 without using any prior depth, mesh, second view or rendered pixels.
    fx=1240*w/(right-left)
    fy=1240*h/H
    K=torch.tensor([[fx,0.,(W*.5-left)*w/(right-left)],[0.,fy,h*.5],[0.,0.,1.]],dtype=torch.float32)
    flags=[0,0,int(key!='free')]
    views={'img':image}
    if flags[2]:views['camera_intrs']=K[None,None]
    t0=time.perf_counter()
    with torch.inference_mode():
        predictions=model(views,cond_flags=flags,is_inference=True)
    elapsed=round(time.perf_counter()-t0,2)
    result={name:val[0,0].detach().float().cpu().numpy().squeeze() for name,val in predictions.items()}
    assert all(np.isfinite(value).all() for value in result.values())
    assert result['depth'].shape==(h,w) and result['depth'].min()>0
    assert result['normals'].shape==result['pts3d'].shape==(h,w,3)
    np.savez(work/(key+'.npz'),**result)
    stats=dict(model='Tencent HY-World 2.0 / WorldMirror 2.0',github=git,hf=hf,checkpoint=model_hash,
        input=digest,torch=str(torch.__version__),threads=torch.get_num_threads(),device='cpu',dtype='float32',
        enabledParameters=params,loadedTensors=len(model.state_dict()),skipped=['gs_head','gs_renderer'],
        extent=[left,0,right,H],resolution=[w,h],intrinsics=K.tolist() if flags[2] else None,
        predictedIntrinsics=result['camera_intrs'].tolist(),seconds=elapsed,output=sha(work/(key+'.npz')),
        percentiles={k:np.percentile(v,[0,5,50,95,100]).tolist() for k,v in result.items()})
    (work/(key+'.json')).write_text(json.dumps(stats,indent=2))
    print(key,'inferred',elapsed,'depth',np.round(stats['percentiles']['depth'],3),'camera',result['camera_intrs'],flush=True)
    del predictions,result
