"""Render isolated solids from the reopened Blender file. Do not save the overrides."""
import bpy,json,sys,hashlib,math
import numpy as np
from mathutils import Vector
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from export_space import column
work,out=map(lambda v:Path(v).resolve(),sys.argv[sys.argv.index('--')+1:][:2])
def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
bpy.ops.wm.open_mainfile(filepath=str(out/'A01.blend'),load_ui=False,use_scripts=False)
report=dict(source=sha(out/'A01.blend'),views=[])
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.render.resolution_percentage=100
sc.render.resolution_x=720
sc.render.resolution_y=620
sc.render.use_compositing=False
sc.render.image_settings.file_format='PNG'
sc.render.film_transparent=True
sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=0
sc.cycles.samples=6
sc.cycles.use_denoising=True
sc.cycles.denoising_use_gpu=False
sc.cycles.max_bounces=2
sc.render.threads_mode='FIXED'
sc.render.threads=6
sc.render.use_persistent_data=True
pref=bpy.context.preferences.addons['cycles'].preferences
pref.compute_device_type='CUDA'
pref.refresh_devices()
for device in pref.devices:device.use=device.type=='CUDA'
sc.cycles.device='GPU' if any(d.use for d in pref.devices) else 'CPU'
sc.world=bpy.data.worlds.new('Inspection')
sc.world.use_nodes=True
bg=next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs[0].default_value=(.59,.74,1.,1.)
bg.inputs[1].default_value=.62
cam=sc.camera
cam.data.type='ORTHO'
cam.data.clip_start=.05
cam.data.clip_end=10000
cam.data.shift_x=cam.data.shift_y=0
for ob in sc.objects:
    if ob.type in ('MESH','LIGHT'):ob.hide_render=True
clay=bpy.data.materials.new('Porcelain')
clay.use_nodes=True
ns=clay.node_tree.nodes
node=ns.get('Principled BSDF')
node.inputs['Base Color'].default_value=(.74,.7,.64,1.)
node.inputs['Roughness'].default_value=.72
bpy.context.view_layer.material_override=clay
def sunlight(label,color,energy):
    data=bpy.data.lights.new(label,'SUN')
    data.color=color
    data.energy=energy
    data.angle=.14
    sun=bpy.data.objects.new(label,data)
    sc.collection.objects.link(sun)
    return sun
key=sunlight('Key',(1,.87,.71),3.25)
rim=sunlight('Edge',(.70,.81,1.),2.8)
def shoot(label,prefixes,axis,tilt):
    targets=[o for o in sc.objects if o.type=='MESH' and o.name.startswith(prefixes)]
    assert targets
    for ob in targets:ob.hide_render=False
    pts=np.concatenate([column(o.data.vertices,'co',3) for o in targets],axis=0)
    for angle in (0,80,160):
        a=math.radians(angle+axis)
        view=Vector((math.sin(a),-math.cos(a),tilt)).normalized()
        rotation=(-view).to_track_quat('-Z','Y')
        cam.rotation_euler=rotation.to_euler()
        frame=pts@np.array(rotation.to_matrix())
        mid=Vector((frame.min(0)+frame.max(0))*.5)
        extent=np.ptp(frame,axis=0)
        center=rotation@mid
        cam.location=center+view*(extent[2]+max(extent)+10)
        cam.data.ortho_scale=1.11*max(extent[0],extent[1]*720/620)
        for light,ray in [(key,(.64,-.87,-.53)),(rim,(-.93,-.43,.81))]:
            light.rotation_euler=(rotation@Vector(ray)).to_track_quat('-Z','Y').to_euler()
        target=work/f'{label}-{angle}.png'
        sc.render.filepath=str(target)
        try:bpy.ops.render.render(write_still=True)
        except RuntimeError:
            if sc.cycles.device=='CPU':raise
            sc.cycles.device='CPU'
            bpy.ops.render.render(write_still=True)
        report['views'].append(dict(asset=label,angle=angle,azimuth=axis+angle,fromCamera=list(cam.location),
            target=list(center),file=target.name,hash=sha(target),objects=[o.name for o in targets]))
    for ob in targets:ob.hide_render=True
shoot('keep',('14 ','Relief | 14 ','SM_HY | Keep'),-28,.17)
shoot('arch',('09 ','Relief | 09 ','SM_HY | Basalt'),-15,.12)
(out/'orbit.json').write_text(json.dumps(report,indent=2))
assert sha(out/'A01.blend')==report['source']
