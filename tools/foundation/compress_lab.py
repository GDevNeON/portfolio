"""Isolated Draco candidate; keep the baseline export unchanged."""
import bpy
from pathlib import Path
root = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root / 'art-source/foundation/lab.blend'))
bpy.ops.export_scene.gltf(filepath=str(root / 'public/foundation/lab/lab-draco.glb'), export_format='GLB', export_yup=True, export_skins=True, export_animations=False, export_apply=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=16, export_draco_normal_quantization=12, export_draco_texcoord_quantization=14)
