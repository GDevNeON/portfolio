"""Record source camera, masks for choosing visible support surfaces and source identity."""
from pathlib import Path
import bpy,sys,json,hashlib
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from export_space import column
work,base=map(lambda x:Path(x).resolve(),sys.argv[sys.argv.index('--')+1:][:2])
for id in sys.argv[sys.argv.index('--')+3:]:
    folder=work/id
    folder.mkdir(exist_ok=True)
    source=base/('A01' if id=='A01' else 'Sources')/(id+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
    sc=bpy.context.scene
    cam=sc.camera
    data=dict(camera=[list(r) for r in cam.matrix_world],frame=[list(p) for p in cam.data.view_frame(scene=sc)],
              size=[sc.render.resolution_x,sc.render.resolution_y],sourceHash=hashlib.sha256(source.read_bytes()).hexdigest(),
              cameraName=cam.name,objects=[])
    for o in sc.objects:
        if o.type!='MESH' or o.hide_render or o.name.startswith('Atmosphere |'):continue
        m=o.data
        xyz=column(m.vertices,'co',3)
        center=xyz.mean(axis=0)
        data['objects'].append(dict(name=o.name,vertices=len(xyz),center=center.tolist(),bottom=float(xyz[:,2].min()),
             top=float(xyz[:,2].max()),attr=[(a.domain,a.name) for a in m.color_attributes],mods=len(o.modifiers)))
    print(id,cam.name,len(data['objects']),data['size'],flush=True)
    (folder/'source.json').write_text(json.dumps(data,indent=2))
