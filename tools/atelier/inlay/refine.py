"""Run only on the pinned Atelier file from the nine-scene set."""
from pathlib import Path
import sys, time, hashlib, json
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from workshop import *
from pigments import finish
from valley import strata, pathway, scree, flying

start=time.time()
args=sys.argv[sys.argv.index('--')+1:]
dest=Path(args[0]).resolve()
samples=int(args[1]); percent=int(args[2])
source=Path(bpy.data.filepath)
assert hashlib.file_digest(source.open('rb'),'sha256').hexdigest()=='7f89da4d8d8cf4c91f3026cd41471eeada304d53f60857e5a2e7248d5558ae6d'
assert dest!=source.parent
dest.mkdir(exist_ok=True,parents=True)
print('start',focal,flush=True)
finish()
strata()
pathway()
scree()
flying()
if '--pilot' not in args:
    from spring import lagoon, falls
    from palace import tower, gate, court, ivy, town
    lagoon();falls()
    tower();gate();court();ivy();town()
    from details import supports, puff, highcity
    from returns import seal
    supports();puff();highcity()
    from filigree import oak, bedrock, margin, mineral
    oak();bedrock();margin();mineral()
    seal()

scene.render.resolution_percentage=percent
scene.cycles.samples=samples
scene.cycles.adaptive_min_samples=min(8,samples)
scene.cycles.adaptive_threshold=.019
scene.cycles.use_denoising=True
scene.render.filepath='//A01.png'
scene.render.image_settings.color_mode='RGB'
scene.render.image_settings.color_depth='8'
scene.cycles.device='CPU'
scene['Review status']='A01 | Atelier • detail review • no banner'
scene['Parent SHA-256']='7f89da4d8d8cf4c91f3026cd41471eeada304d53f60857e5a2e7248d5558ae6d'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.clip_end=6500;space.clip_start=.1
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_camera_zoom=19
        space.overlay.show_overlays=False
        space.shading.type='SOLID'
        space.shading.color_type='VERTEX'
        space.shading.light='FLAT'
print('model seconds',round(time.time()-start,2),flush=True)
if '--save' in args:
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(dest/'A01.blend'),compress=True)
if '--build' not in args:
    scene.render.filepath=str(dest/'A01.png')
    bpy.ops.render.render(write_still=True)
    print('end',round(time.time()-start,2),flush=True)
