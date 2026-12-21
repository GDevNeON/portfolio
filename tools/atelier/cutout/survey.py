"""Extract the editable Atelier groups in the original camera space. Blender 5.3."""
from pathlib import Path
import hashlib
import json
import sys

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[4]
WORK = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
WORK.mkdir(exist_ok=True, parents=True)
SOURCE = ROOT / 'Atelier-Phase01/A01.blend'
digest = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
assert digest == '7f89da4d8d8cf4c91f3026cd41471eeada304d53f60857e5a2e7248d5558ae6d'
bpy.ops.wm.open_mainfile(filepath=str(SOURCE), load_ui=False, use_scripts=False)
scene = bpy.context.scene
camera = scene.camera
frame = camera.data.view_frame(scene=scene)
width, height = scene.render.resolution_x, scene.render.resolution_y
assert (width, height) == (1920, 476) and camera.data.type == 'PERSP'
assert camera.data.shift_x == camera.data.shift_y == 0
focal = -width * frame[0].z / (frame[0].x * 2)
info = dict(source=SOURCE.name, sha256=digest, width=width, height=height, focal=focal,
            camera=camera.name, sensor=camera.data.sensor_width, lens=camera.data.lens,
            offset=list(bpy.data.objects['Inspection | offset'].location - camera.location),
            matrix=[list(row) for row in camera.matrix_world], groups=[])
with (WORK / 'atelier.bin').open('wb') as dest:
    for obj in sorted(scene.objects, key=lambda o: o.name):
        if obj.type != 'MESH' or not obj.name[:2].isdecimal():
            continue
        mesh = obj.data
        matrix = np.array(camera.matrix_world.inverted() @ obj.matrix_world)
        coords = np.empty(len(mesh.vertices) * 3, dtype='f')
        mesh.vertices.foreach_get('co', coords)
        local = coords.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3]
        depth = -local[:, 2]
        assert np.isfinite(depth).all()
        pixels = np.stack([960 + focal * local[:, 0] / depth, 238 - focal * local[:, 1] / depth, depth], axis=1)
        mesh.calc_loop_triangles()
        tris = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int32)
        mesh.loop_triangles.foreach_get('vertices', tris)
        key = obj.name.split()[0]
        info['groups'].append(dict(id=key, name=obj.name, vertices=len(pixels), triangles=len(tris)//3,
                                   offset=dest.tell()))
        pixels.astype('<f4').tofile(dest)
        tris.astype('<u4').tofile(dest)
        print(key, len(tris)//3, np.percentile(depth, [5, 50, 95]).round(1))
assert len(info['groups']) == 35
(WORK / 'atelier.json').write_text(json.dumps(info, indent=2, ensure_ascii=False), encoding='utf8')
