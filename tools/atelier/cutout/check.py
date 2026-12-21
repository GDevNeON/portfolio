"""Run against a saved file, not the construction session."""
import sys
import bpy
from pathlib import Path
import json

work = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
s = bpy.context.scene
info = json.loads((work/'scene.json').read_text())
assert s.name.startswith('A01') and s.camera.name=='CAM_A01_Survey'
assert len(bpy.data.scenes)==2 and s.frame_current==1
assert sum(o.type=='MESH' and o.name[:2].isdigit() for o in bpy.data.scenes['Atelier | 35 groups'].objects)==35
images = [i for i in bpy.data.images if i.name.startswith('T_A01')]
objects = [o for o in s.objects if o.type=='MESH']
assert len(objects)==len(images)==len(info['layers'])
assert all(i.packed_file and max(i.size)<=2048 for i in images)
assert all(o.data.uv_layers.active and len(o.material_slots)==1 for o in objects)
assert all(not o.data.validate() for o in objects)
tris = sum(len(o.data.polygons)*2 for o in objects)
assert tris < 100000
report = dict(camera=s.camera.name, triangles=tris, packed=len(images), layers=len(objects),
              scenes=[x.name for x in bpy.data.scenes], original=s['Atelier SHA256'], frames={})
assert s.cycles.samples == 32
for f,name in [(1,'A01'),(61,'East'),(181,'West')]:
    s.frame_set(f)
    report['frames'][f]=list(s.camera.location)
    s.render.filepath = str(Path(bpy.data.filepath).parent/(name+'.png'))
    bpy.ops.render.render(write_still=True,scene=s.name)
s.frame_set(241)
assert (s.camera.location-bpy.data.scenes['Atelier | 35 groups'].camera.location).length < 1e-5
(work/'reopen.json').write_text(json.dumps(report,indent=2))
print('CHECKED', tris, 'triangles', len(images), 'packed')
