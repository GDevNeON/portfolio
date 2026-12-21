"""One Blender session for the three final stills. Bound CPU use during denoising."""
import bpy,sys,time
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]
root=Path(args[0]).resolve()
sc=bpy.context.scene
assert sc.get('Mira commit')=='ddfe6de1d2ed1d23745b8852d70fcd515693d856'
front=sc.camera
offset=sc.objects['Inspection | offset']
sc.render.threads_mode='FIXED'
sc.render.threads=5
sc.render.use_persistent_data=True
sc.cycles.device='CPU'
if '--cuda' in args:
    p=bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type='CUDA'
    p.refresh_devices()
    cuda=[d for d in p.devices if d.type=='CUDA']
    if cuda:
        for d in p.devices:d.use=d.type=='CUDA'
        sc.cycles.device='GPU'
        print('CUDA',cuda[0].name,flush=True)
sc.cycles.use_auto_tile=False
sc.cycles.denoising_use_gpu=False
for name,camera,width,samples in [('A02',front,600,20),('A02-offset',offset,600,16),('A02-2400',front,1200,12)]:
    if '--large-only' in args and width==600:continue
    start=time.perf_counter()
    sc.camera=camera
    sc.render.filepath=str(root/(name+'.png'))
    sc.render.resolution_percentage=100
    sc.render.resolution_x=width
    sc.render.resolution_y=width*2
    sc.cycles.samples=samples
    sc.cycles.adaptive_min_samples=5
    try:
        bpy.ops.render.render(write_still=True)
    except RuntimeError:
        if sc.cycles.device=='CPU':raise
        sc.render.use_persistent_data=False
        sc.cycles.device='CPU'
        bpy.ops.render.render(write_still=True)
    print(name,camera.name,width,samples,sc.cycles.device,round(time.perf_counter()-start,2),flush=True)
