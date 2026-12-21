"""Render a named camera without changing the saved scene."""
import bpy, sys
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]
sc=bpy.context.scene
target=Path(args[0]).resolve()
assert target.name!='A02-offset.png' or '--offset' in args
if '--offset' in args:
    sc.camera=sc.objects['Inspection | offset']
sc.render.filepath=str(target)
print(sc.camera.name,tuple(sc.camera.location),flush=True)
sc.render.resolution_x=int(args[1])
sc.render.resolution_y=int(args[1])*2
sc.cycles.samples=int(args[2])
sc.cycles.adaptive_min_samples=min(5,sc.cycles.samples)
if '--cuda' in args:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='CUDA'
    prefs.refresh_devices()
    assert any(d.type=='CUDA' for d in prefs.devices)
    for d in prefs.devices:
        d.use=d.type=='CUDA'
    sc.cycles.device='GPU'
bpy.ops.render.render(write_still=True)
