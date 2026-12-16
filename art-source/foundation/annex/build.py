"""Blender 5.3 authoring and round-trip verification, two independent stages.

Run from portfolio/. Use a fresh revision (r01 etc.) on every export:
  blender --background --factory-startup --disable-autoexec --offline-mode --threads 2 \
    --python-exit-code 1 --python art-source/foundation/annex/build.py -- export r01
  blender ... --python art-source/foundation/annex/build.py -- reopen r01

Export writes to the sibling 01-05-annex evidence folder. install.py checks
the verified bytes before the first copy into the application. No laboratory
files, Axx proposals, sources or texture maps are regenerated or overwritten.
"""
import datetime
import json
import math
from pathlib import Path
import re
import sys
import time
import traceback

import bpy
import bmesh
from mathutils import Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from aqueduct import structure, ornaments
from inspect_glb import sha, MAPS, MAIN, DETAIL, KEYS, name_for, inspect

ROOT = HERE.parents[2]
MAP_ROOT = HERE.parent
LOGS = ROOT.parent / 'portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/evidence/01-05-annex'
BLEND = 'light-channel.blend'
NAME = 'Máng dẫn sáng'
SCRIPTS = ['build.py','stonework.py','aqueduct.py','understory.py','inspect_glb.py']


def utc():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')


def write(path, obj):
    with path.open('x',encoding='utf-8',newline='\n') as file:
        json.dump(obj,file,indent=2,ensure_ascii=False)
        file.write('\n')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    sc.unit_settings.scale_length = 1.
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = 2
    bpy.context.preferences.filepaths.save_version = 0
    sc.name = 'Sun water | independent laboratory study'
    sc['studyTitle'] = NAME
    sc['purpose'] = 'Boundary loading test only. Not a reconstructed or approved artwork.'
    sc['localFrame'] = 'Blender Z up; glTF Y up; metres. Runtime supplies the offset.'
    return sc


def shader(family):
    m = bpy.data.materials.get(family)
    if m:
        return m
    m = bpy.data.materials.new(family)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes,m.node_tree.links
    surface = next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    surface.location = (330,260)
    next(n for n in nodes if n.type=='OUTPUT_MATERIAL').location = (675,260)
    if family not in MAPS:
        # The secondary inlay has no image dependencies. Ordinary dielectric
        # turquoise glaze and weathered copper, no transmission extensions.
        values = {'aged_copper': ((.48,.202,.057,1.), .54,.41),
                  'lagoon_enamel': ((.079,.53,.495,1.), .04,.26)}
        rgb,metal,rough = values[family]
        surface.inputs['Base Color'].default_value = rgb
        surface.inputs['Metallic'].default_value = metal
        surface.inputs['Roughness'].default_value = rough
        m.diffuse_color = rgb
        return m
    for j, role in enumerate(('color','roughness','normal')):
        file = MAP_ROOT/(family+'_'+role+'.png')
        image = bpy.data.images.load(str(file),check_existing=True)
        assert tuple(image.size) == (256,256)
        image.colorspace_settings.name = 'sRGB' if role=='color' else 'Non-Color'
        image.pack()
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        tex.name = role
        tex.extension = 'REPEAT'
        tex.location = (-490,460-360*j)
        if role == 'normal':
            norm = nodes.new('ShaderNodeNormalMap')
            norm.location = (-140,-260)
            norm.inputs['Strength'].default_value = .35
            links.new(tex.outputs['Color'],norm.inputs['Color'])
            links.new(norm.outputs['Normal'],surface.inputs['Normal'])
        elif role == 'roughness':
            links.new(tex.outputs['Color'],surface.inputs['Roughness'])
        else:
            links.new(tex.outputs['Color'],surface.inputs['Base Color'])
    return m


def paint_master():
    # ACTIVE vertices modulate the base texture in core glTF. Recreate that
    # multiplication in the Blender master without baking new source images.
    for m in bpy.data.materials:
        if m.name not in MAPS:
            continue
        tree = m.node_tree
        nodes,links = tree.nodes,tree.links
        surface = next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
        colors = nodes.new('ShaderNodeVertexColor')
        colors.layer_name = 'Tincture'
        colors.location = (-420,680)
        mult = nodes.new('ShaderNodeMixRGB')
        mult.blend_type = 'MULTIPLY'
        mult.inputs[0].default_value = 1.
        mult.location = (-120,485)
        links.new(nodes['color'].outputs['Color'],mult.inputs[1])
        links.new(colors.outputs['Color'],mult.inputs[2])
        links.new(mult.outputs['Color'],surface.inputs['Base Color'])
    for image in bpy.data.images:
        if image.source == 'FILE':
            assert image.packed_file
            image.filepath = '//../'+Path(image.filepath).name


def map_surface(mesh,family):
    # Dominant-axis UV charts, wrapped in metres. A bevel that is on the
    # same plane as the wall keeps its neighbour's texture orientation.
    uv = mesh.uv_layers.new(name='Survey')
    spacing = {'organic': .57, 'stone': 1.17,'crystal': .74,
               'carved_stone': 1.33}.get(family,.31)
    for face in mesh.polygons:
        normal = face.normal
        axis = max(range(3), key=lambda j: abs(normal[j]))
        for index in face.loop_indices:
            x,depth,height = mesh.vertices[mesh.loops[index].vertex_index].co
            if axis == 1:
                u,v = x,height
            elif axis == 2:
                u,v = x,depth
            else:
                u,v = -depth,height
            uv.data[index].uv = (u/spacing+.15,v/spacing+.19)


def mesh_for(body,root,collection):
    name,family = body.name,body.material
    data = bpy.data.meshes.new(name)
    data.from_pydata([(x,-z,y) for x,y,z in body.xyz],[],body.faces)
    data.update()
    assert not data.validate(verbose=False), name+' invalid topology'
    edit = bmesh.new()
    edit.from_mesh(data)
    assert all(e.is_manifold for e in edit.edges), name+' has an open edge'
    bmesh.ops.recalc_face_normals(edit,faces=list(edit.faces))
    for f in edit.faces:
        f.smooth = True
    # Keep the soft turns of the wheel, the edges of the stone and the
    # facets of each mineral. Small stone trims still cast their own shadow.
    angle = math.radians({'stone':38,'crystal':27,'organic':62}.get(family,38))
    for edge in edit.edges:
        edge.smooth = edge.calc_face_angle(0.) < angle
    edit.to_mesh(data)
    edit.free()
    data.update()
    assert len(data.vertices) == len(body.values)
    map_surface(data,family)
    if family in MAPS:
        attr = data.color_attributes.new(name='Tincture',type='BYTE_COLOR',domain='POINT')
        data.color_attributes.active_color_index = 0
        for i,value in enumerate(body.values):
            if family=='organic':
                color=(value*.69,value,value*.64)
            elif family=='crystal':
                color=(value*.56,value*.91,min(1.,value*1.04))
            elif family=='stone':
                color=(value*.93,value*.78,value*.79)
            else:
                color=(value,value*.97,value*.95)
            attr.data[i].color=(*color,1.)
    mat = shader(family)
    data.materials.append(mat)
    obj = bpy.data.objects.new(name,data)
    collection.objects.link(obj)
    obj.parent = root
    obj['closedSolids'] = body.pieces
    return obj


def construct(key):
    detail = key=='detail'
    bodies = ornaments() if detail else structure(low=key=='low')
    collection = bpy.data.collections.new('02 | Optional enamel' if detail else '01 | Solar aqueduct')
    bpy.context.scene.collection.children.link(collection)
    root = bpy.data.objects.new('annex_detail' if detail else 'annex',None)
    root.empty_display_size=.14
    collection.objects.link(root)
    root['asset_status']='study'
    root['unit']='metre'
    objects = [root]+[mesh_for(b,root,collection) for b in bodies]
    return objects,{b.name:dict(volumes=b.pieces,vertices=len(b.xyz),
                            polygons=len(b.faces),triangles=b.triangles) for b in bodies}


def export_glb(key,folder,objects):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    target = folder/name_for(key)
    assert not target.exists()
    result = bpy.ops.export_scene.gltf(
        filepath=str(target), export_format='GLB',export_yup=True,
        use_selection=True,export_normals=True,export_texcoords=True,
        export_vertex_color='NONE' if key=='detail' else 'ACTIVE',
        export_all_vertex_colors=False,export_tangents=False,
        export_skins=False,export_animations=False,export_apply=False,
        export_cameras=False,export_lights=False,export_extras=False)
    assert result == {'FINISHED'} and target.exists()
    return {'file':target.name,'bytes':target.stat().st_size,'sha256':sha(target)}


def export(folder,record):
    record['authored']={}
    record['products']={}
    reset()
    for key in ('full','detail','low'):
        if key=='low':
            reset()
        objects,record['authored'][key]=construct(key)
        record['products'][key]=export_glb(key,folder,objects)
        if key=='detail':
            paint_master()
            bpy.ops.object.select_all(action='DESELECT')
            target=folder/BLEND
            assert not target.exists()
            assert bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True,
                                              relative_remap=False)=={'FINISHED'}
            record['master']={'file':BLEND,'sha256':sha(target),'bytes':target.stat().st_size}
    manifest,checks = inspect(folder,MAP_ROOT)
    record['inspection']=checks
    for k,items in record['authored'].items():
        assert manifest['variants'][k]['triangles']==sum(i['triangles'] for i in items.values())
    write(folder/'annex-assets.json',manifest)
    record['manifestSHA256']=sha(folder/'annex-assets.json')


def add_camera(sc,folder,file,position,aim,width,size):
    from mathutils import Vector
    cam = bpy.data.cameras.new('Inspection camera')
    ob = bpy.data.objects.new('Inspection camera',cam)
    sc.collection.objects.link(ob)
    ob.location=position
    ob.rotation_euler=(Vector(aim)-ob.location).to_track_quat('-Z','Y').to_euler()
    cam.type='ORTHO'
    cam.ortho_scale=width
    sc.camera=ob
    sc.render.resolution_x,sc.render.resolution_y=size
    sc.render.resolution_percentage=100
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGB'
    sc.render.image_settings.color_depth='8'
    sc.render.filepath=str(folder/file)
    assert not (folder/file).exists()
    assert bpy.ops.render.render(write_still=True)=={'FINISHED'}
    return dict(file=file,sha256=sha(folder/file),pixels=list(size),camera=list(position),
                target=list(aim),orthoWidth=width)


def light_scene():
    sc=bpy.context.scene
    sc.render.engine='CYCLES'
    sc.cycles.device='CPU'
    sc.cycles.use_denoising=False
    sc.cycles.samples=4
    sc.cycles.max_bounces=1
    sc.cycles.seed=537
    sc.cycles.use_adaptive_sampling=False
    sc.render.threads_mode='FIXED'
    sc.render.threads=2
    sc.view_settings.view_transform='AgX'
    world=bpy.data.worlds.new('Cloudy green surround')
    sc.world=world
    world.use_nodes=True
    nodes,links=world.node_tree.nodes,world.node_tree.links
    path=nodes.new('ShaderNodeLightPath')
    mix=nodes.new('ShaderNodeMixShader')
    ambient=next(n for n in nodes if n.type=='BACKGROUND')
    ambient.inputs['Color'].default_value=(.72,.84,.92,1)
    ambient.inputs['Strength'].default_value=.44
    back=nodes.new('ShaderNodeBackground')
    back.inputs['Color'].default_value=(.028,.061,.06,1)
    links.new(path.outputs['Is Camera Ray'],mix.inputs[0])
    links.new(ambient.outputs[0],mix.inputs[1])
    links.new(back.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],next(n for n in nodes if n.type=='OUTPUT_WORLD').inputs[0])
    for title,where,power,tint in [
      ('Late sun',(3.,-2.,5.),3.34,(1.,.83,.64)),
      ('Reflected sky',(-4.,2.,2.7),1.22,(.63,.81,1.))]:
        light=bpy.data.lights.new(title,'SUN')
        light.energy=power
        light.angle=.13
        light.color=tint
        ob=bpy.data.objects.new(title,light)
        sc.collection.objects.link(ob)
        ob.location=where
        ob.rotation_euler=(-Vector(where)).to_track_quat('-Z','Y').to_euler()
    return sc


def reopen(folder,record):
    archive=folder/BLEND
    info=json.loads((folder/'export.json').read_text(encoding='utf-8'))
    assert info['status']=='complete' and info['exitCode']==0
    assert record['scripts']==info['scripts']
    assert sha(archive)==info['master']['sha256']
    manifest=json.loads((folder/'annex-assets.json').read_text(encoding='utf-8'))
    assert sha(folder/'annex-assets.json')==info['manifestSHA256']
    for key in KEYS:
        assert sha(folder/name_for(key))==manifest['variants'][key]['sha256']
    assert bpy.ops.wm.open_mainfile(filepath=str(archive),load_ui=False,use_scripts=False)=={'FINISHED'}
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    assert set(o.name for o in meshes)==set(MAIN)|set(DETAIL)
    assert not bpy.data.libraries
    assert all(o.data.uv_layers and o.parent.name==('annex' if o.name in MAIN else 'annex_detail')
               for o in meshes)
    assert all(o.data.color_attributes.get('Tincture') for o in meshes if o.name in MAIN)
    files=[img for img in bpy.data.images if img.source=='FILE']
    assert len(files)==12 and all(img.packed_file for img in files)
    record['master']={'sha256':sha(archive),'objects':sorted(o.name for o in meshes),
                      'packedImages':len(files),'externalLibraries':0}
    record['roundtrip']={}
    record['stills']={}
    view=((.22,-10.,3.08),(0.,0.,1.26),8.73,(1336,592))
    # All inspection frames render re-imported binaries, not the authoring mesh.
    for key in ('low','full','detail'):
        if key!='detail':
            reset()
        expected=manifest['variants'][key]
        assert bpy.ops.import_scene.gltf(filepath=str(folder/name_for(key)))=={'FINISHED'}
        root=bpy.data.objects.get(expected['rootName'])
        assert root is not None and root.parent is None
        pieces=[o for o in root.children_recursive if o.type=='MESH']
        assert len(pieces)==expected['meshes']
        assert all(len(o.data.uv_layers)>0 for o in pieces)
        assert set(o.name for o in pieces)==set(DETAIL if key=='detail' else MAIN)
        total=0
        points=[]
        for ob in pieces:
            ob.data.calc_loop_triangles()
            total+=len(ob.data.loop_triangles)
            assert len(ob.data.materials)==1
            assert ob.data.materials[0].name==(DETAIL if key=='detail' else MAIN)[ob.name]
            for pt in ob.data.vertices:
                x,z,y=ob.matrix_world @ pt.co
                points.append((x,y,-z))
        assert total==expected['triangles']
        bounds={'min':[round(min(v),5) for v in zip(*points)],
                'max':[round(max(v),5) for v in zip(*points)]}
        assert all(abs(x-y)<.00002 for k in ('min','max')
                   for x,y in zip(bounds[k],expected['bounds'][k]))
        record['roundtrip'][key]=dict(root=root.name,triangles=total,bounds=bounds,
                  uvMeshes=len(pieces),materialSlots=expected['materialSlots'],
                  sha256=sha(folder/name_for(key)))
        sc=light_scene() if key!='detail' else bpy.context.scene
        record['stills'][key]=add_camera(sc,folder,key+'.png',*view)
        if key=='detail':
            record['stills']['oblique']=add_camera(sc,folder,'oblique.png',
                    (-6.3,-7.95,4.31),(-.18,0.,1.25),7.96,(1248,732))
            record['stills']['oculus']=add_camera(sc,folder,'oculus.png',
                    (1.5,-5.78,2.57),(-.344,0.,1.62),3.36,(864,702))
    assert sha(archive)==info['master']['sha256']
    for key in KEYS:
        assert sha(folder/name_for(key))==info['products'][key]['sha256']
    record['sourceBytesUnchanged']=True
    record['limitations']='Local Cycles light check, 4 samples; not Three.js or evidence of target hardware.'


def run():
    mode,rev = sys.argv[sys.argv.index('--')+1:]
    assert mode in ('export','reopen') and re.fullmatch('r[0-9]{2}',rev)
    assert Path.cwd().resolve()==ROOT
    assert not bpy.app.online_access and bpy.app.background
    folder = LOGS/rev
    if mode=='export':
        folder.mkdir(exist_ok=False,parents=True)
    else:
        assert folder.is_dir()
    receipt=folder/(mode+'.json')
    assert not receipt.exists()
    record=dict(stage=mode,revision=rev,source='Máng dẫn sáng / independent laboratory study',
                startedUtc=utc(),status='incomplete',device='local CPU; not target-device acceptance',
                blender=bpy.app.version_string,offline=True,threads=2,axis='+Y',unit='metre',
                browser=None,approval='pending',command=sys.argv,
                scripts={k:sha(HERE/k) for k in SCRIPTS},
                maps={p.name:sha(p) for p in sorted(MAP_ROOT.glob('*.png'))},
                statusOfSources='Baked laboratory maps only. No source JPG, external URL or scene substitution.')
    clock=time.monotonic()
    try:
        assert len(record['maps'])==12
        (export if mode=='export' else reopen)(folder,record)
        assert all(sha(MAP_ROOT/k)==h for k,h in record['maps'].items())
        assert all(sha(HERE/k)==h for k,h in record['scripts'].items())
        record.update(status='complete',exitCode=0)
    except Exception as exc:
        record.update(error=str(exc),traceback=traceback.format_exc(),exitCode=1)
        raise
    finally:
        record.update(finishedUtc=utc(),seconds=round(time.monotonic()-clock,3))
        write(receipt,record)
    print(json.dumps(dict(mode=mode,revision=rev,result=record['status'],
                          elapsed=record['seconds'],files=record.get('products',{}))))


if __name__=='__main__':
    run()
