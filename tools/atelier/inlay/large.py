"""Render the review enlargement independently of the preview passes."""
import bpy,sys
from pathlib import Path
sc=bpy.context.scene
args=sys.argv[sys.argv.index('--')+1:]
dest=Path(args[0]).resolve()
sc.render.filepath=str(dest)
sc.render.resolution_percentage=100
sc.render.resolution_x=3840
sc.render.resolution_y=952
sc.render.use_persistent_data=False
sc.render.use_border=False
sc.render.use_crop_to_border=False
sc.cycles.device='CPU'
sc.cycles.samples=int(args[1])
sc.cycles.adaptive_min_samples=min(5,sc.cycles.samples)
sc.cycles.use_denoising=True
sc.cycles.denoising_use_gpu=False
sc.cycles.use_auto_tile=False
sc.render.compositor_device='CPU'
print('A01',sc.camera.name,sc.render.compositor_device,sc.render.resolution_x,sc.cycles.samples,flush=True)
bpy.ops.render.render(write_still=True)
assert dest.stat().st_size>1000000, 'Blank large frame'
print('Output',dest.stat().st_size)
