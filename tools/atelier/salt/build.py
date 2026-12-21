from pathlib import Path
import sys, hashlib
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'inlay'),str(here.parent)]
from forms import *
args=sys.argv[sys.argv.index('--')+1:]
dest=Path(args[0]).resolve()
src=Path(bpy.data.filepath)
digest=hashlib.sha256(src.read_bytes()).hexdigest()
assert salt and digest=='ab6bae9a43ef2bea990a26037eabeedf77931b991892aba671571a4eb3506606'
assert dest!=src.parent
dest.mkdir(exist_ok=True,parents=True)
scene['Parent SHA-256']=digest
repair_seam()
seal()
outcrops()
scree()
cloak()
fissures()
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1
for o in scene.objects:
    if o.type=='CAMERA':
        o.data.clip_start=.14
        o.data.clip_end=500
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        s=area.spaces.active
        s.clip_end=500
        s.clip_start=.05
        s.region_3d.view_perspective='CAMERA'
        s.region_3d.view_camera_zoom=12
        s.overlay.show_overlays=False
        s.shading.type='SOLID'
        s.shading.color_type='VERTEX'
        s.shading.light='FLAT'
scene.render.filepath='//A02.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dest/'A02.blend'),compress=True)
