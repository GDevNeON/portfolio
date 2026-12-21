"""Restore A01 from Atelier without mutating the archived file. Blender 5.3."""
import hashlib
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[4]
work, out = [Path(p).resolve() for p in sys.argv[sys.argv.index('--') + 1:][:2]]
info = json.loads((work / 'scene.json').read_text())
src = root / 'Atelier-Phase01/A01.blend'
assert hashlib.sha256(src.read_bytes()).hexdigest() == info['atelier']
assert out != src.parent
bpy.ops.wm.open_mainfile(filepath=str(src), use_scripts=False, load_ui=False)
original = bpy.context.scene
original.name = 'Atelier | 35 groups'
original.use_fake_user = True
s = bpy.data.scenes.new('A01 | Cutout')
bpy.context.window.scene = s
s['Atelier SHA256'] = info['atelier']
s['JPG SHA256'] = info['source']
s['Rig'] = '1 / 121 / 241 = source. 61 / 181 = opposite offsets. Original scene in Atelier.'
s.render.engine = 'CYCLES'
s.render.resolution_x = info['width']
s.render.resolution_y = info['height']
s.render.resolution_percentage = 100
s.render.image_settings.file_format = 'PNG'
s.render.image_settings.color_mode = 'RGB'
s.render.image_settings.color_depth = '8'
s.render.fps = 24
s.render.dither_intensity = 0
s.view_settings.view_transform = 'Standard'
s.view_settings.look = 'None'
s.view_settings.gamma = 1
s.cycles.samples = 32
s.cycles.use_denoising = False
s.cycles.use_adaptive_sampling = False
s.cycles.max_bounces = 0
s.cycles.transparent_max_bounces = 32
s.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
s.cycles.filter_width = 0.28
s.render.filepath = '//renders/A01-'
s.world = bpy.data.worlds.new('A01 | Neutral')
s.world.color = (0,0,0)
s.frame_start = 1
s.frame_end = 241


def collection(name):
    c = bpy.data.collections.new('COL_' + name)
    s.collection.children.link(c)
    return c


rig = collection('Cameras')
ranges = [collection(n) for n in ['01_Horizon', '02_Valley', '03_Court', '04_Wind']]
camera = original.camera.copy()
camera.data = original.camera.data.copy()
camera.name = 'CAM_A01_Survey'
camera.data.name = 'A01 | Atelier lens'
camera.data.clip_end = 4000
camera.data.passepartout_alpha = 1
rig.objects.link(camera)
s.camera = camera
basis = original.camera.matrix_world.copy()
reference = bpy.data.objects.new('EMPTY_A01_Registration', None)
reference.matrix_world = basis
reference.hide_select = True
rig.objects.link(reference)
target = bpy.data.objects.new('EMPTY_CamTarget_A01', None)
target.location = basis @ Vector((0, 0, -360))
rig.objects.link(target)
for f, x, y, label in [
    (1, 0, 0, 'Source'), (61, 1, .72, 'East'), (121, 0, 0, 'Source'),
    (181, -1, -.72, 'West'), (241, 0, 0, 'Source')]:
    camera.location = basis @ Vector((x*info['travel'][0], y*info['travel'][1], 0))
    camera.keyframe_insert(data_path='location', frame=f)
    s.timeline_markers.new(label, frame=f)
s.frame_set(1)


def register(layer):
    """Lock UVs to the rest pose. The active camera never drives the projection."""
    name = layer['name']
    tex = work / 'uv' / (name + '.png')
    assert hashlib.sha256(tex.read_bytes()).hexdigest() == layer['sha']
    pic = bpy.data.images.load(str(tex))
    pic.name = 'T_A01_' + name
    pic.colorspace_settings.name = 'sRGB'
    pic.alpha_mode = 'STRAIGHT'
    pic.pack()
    pic.filepath = '//textures/' + name + '.png'
    mat = bpy.data.materials.new('MAT_A01_' + name)
    if mat.node_tree is None:
        mat.use_nodes = True
    mat.surface_render_method = 'BLENDED'
    tree = mat.node_tree
    tree.nodes.clear()
    link = tree.links.new

    def node(t, x, y):
        n = tree.nodes.new(t)
        n.location = (x, y)
        return n

    coord = node('ShaderNodeTexCoord', -1330, 80)
    coord.object = reference
    separate = node('ShaderNodeSeparateXYZ', -1120, -80)
    link(coord.outputs['Object'], separate.inputs[0])
    div = node('ShaderNodeVectorMath', -900, 80)
    div.operation = 'DIVIDE'
    link(coord.outputs['Object'], div.inputs[0])
    link(separate.outputs['Z'], div.inputs[1])
    fit = node('ShaderNodeVectorMath', -680, 80)
    fit.operation = 'MULTIPLY_ADD'
    link(div.outputs[0], fit.inputs[0])
    w, h, f = layer['width'], layer['height'], info['focal']
    fit.inputs[1].default_value = (-f/w, -f/h, 0)
    fit.inputs[2].default_value = ((960-layer['left'])/w, 1-(238-layer['top'])/h, 0)
    paint = node('ShaderNodeTexImage', -440, 100)
    paint.image = pic
    paint.extension = 'CLIP'
    # The renderer integrates the pixel footprint with camera samples.
    # Preserve exact palette indices at a one-to-one camera registration.
    paint.interpolation = 'Closest'
    link(fit.outputs[0], paint.inputs[0])
    lit = node('ShaderNodeEmission', -65, 95)
    clear = node('ShaderNodeBsdfTransparent', -65, -70)
    mix = node('ShaderNodeMixShader', 162, 175)
    link(paint.outputs['Color'], lit.inputs[0])
    link(paint.outputs['Alpha'], mix.inputs[0])
    link(clear.outputs[0], mix.inputs[1])
    link(lit.outputs[0], mix.inputs[2])
    link(mix.outputs[0], node('ShaderNodeOutputMaterial', 400, 175).inputs[0])
    tree.nodes.active = paint
    return mat


for index, layer in enumerate(info['layers']):
    vertices, faces, uv = [], [], []
    nx, ny = layer['cols'], layer['rows']
    for j in range(ny+1):
        for i in range(nx+1):
            k = j*(nx+1)+i
            z = layer['values'][k]
            u, v = i/nx, j/ny
            x = layer['left']+layer['width']*u
            y = layer['top']+layer['height']*v
            p = Vector(((x-960)*z/info['focal'], (238-y)*z/info['focal'], -z))
            vertices.append(basis @ p)
            uv.append((u, 1-v))
            if i<nx and j<ny:
                faces.append((k, k+nx+1, k+nx+2, k+1))
    name = 'SM_A01_%02d_%s' % (index+1, layer['name'])
    pivot = vertices[(ny//2)*(nx+1)+nx//2].copy()
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([p-pivot for p in vertices], [], faces)
    mesh.update()
    assert not mesh.validate()
    uv_layer = mesh.uv_layers.new(name='Rest')
    for loop in mesh.loops:
        uv_layer.data[loop.index].uv = uv[loop.vertex_index]
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pivot
    obj['Atelier groups'] = ', '.join(layer['ids'])
    obj['Visible source pixels'] = layer['visible']
    obj['UV SHA256'] = layer['sha']
    ranges[0 if index<3 else 1 if index<10 else 2 if index<14 else 3].objects.link(obj)
    mesh.materials.append(register(layer))

bpy.context.view_layer.update()
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        v = area.spaces.active
        v.camera = camera
        v.region_3d.view_perspective = 'CAMERA'
        v.region_3d.view_camera_zoom = 14
        v.clip_end = 5000
        v.overlay.show_overlays = False
        v.shading.type = 'MATERIAL'
        v.shading.use_scene_world = True
        v.shading.use_scene_lights = True
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'A01.blend'), compress=True, relative_remap=False)
print('A01 saved', s.name, len(s.objects), flush=True)
