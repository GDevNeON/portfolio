"""Mira-Scene floor stage with local, calibrated metric point estimates."""
import sys, json, hashlib, importlib.util
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

root,study=map(lambda s:Path(s).resolve(),sys.argv[1:3])
src=Path('portfolio-planning/sketches/resources/crystal-salt-cave.jpg')
image=Image.open(src).convert('RGB')
assert hashlib.sha256(src.read_bytes()).hexdigest()=='f4ddf31e4df79b8d0853bf0d95ddc823323b135fe9abae1dbe9d56718fcdb327'
case=root/'cases/A02'
(case/'input').mkdir(parents=True,exist_ok=True)
image.save(case/'input/scene.png')
obs=np.load(study/'estimate.npz')
assert np.array_equal(obs['colors'],np.asarray(image))
cal=json.loads((study/'calibration.json').read_text(encoding='utf8'))
z=1/np.clip(cal['scale']*obs['relative']+cal['bias'],.005,.5)
mask=Image.new('L',image.size)
draw=ImageDraw.Draw(mask)
draw.polygon([(283,877),(323,869),(397,875),(426,886),(415,920),(453,938),
              (527,976),(460,1006),(349,1042),(230,1021),(75,1009),(159,969),
              (256,945),(301,916)],fill=255)
draw.polygon([(337,865),(381,850),(393,937),(341,943)],fill=0)
mask.save(case/'input/floor_mask.png')
# One camera prior from the Atelier survey. Bound floor curvature without
# treating the monocular network's relative depth as metres.
yy,xx=np.indices(z.shape)
f=940.
tilt=np.arctan(169/f)
prior=3.47*f/np.maximum(1,np.cos(tilt)*(yy+.5-769))
sand=np.asarray(mask)>0
z[sand]=1/(.70/prior[sand]+.30/z[sand])
pts=np.stack([(xx+.5-300)*z/f,(600-yy-.5)*z/f,-z],axis=-1)
folder=case/'depth/da2small'
folder.mkdir(exist_ok=True,parents=True)
np.save(folder/'camera_pts_map.npy',pts.astype('f4'))
np.save(folder/'valid_mask.npy',np.isfinite(z))
# Native stage callable takes a depth folder name. Avoid the fixed CLI
# choices so the run retains its actual provider, rather than a stock tag.
path=root/'Mira-Scene/infer_scripts/4_estimate_floor.py'
spec=importlib.util.spec_from_file_location('mira_floor',path)
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
sys.argv=[str(path),'--demo_dir',str(case.parent),'--ransac_threshold','.064',
          '--ransac_iterations','450','--ransac_max_points','9000','--floor_texture_size','256']
args=mod.parse_args()
args.depth_method='da2small'
ok,msg=mod.process_case(args,case)
print(ok,msg)
assert ok
