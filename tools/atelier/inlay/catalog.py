"""Read the nine originals, without linking or saving them."""
import bpy, sys, json, hashlib
from pathlib import Path
src, dest = map(Path, sys.argv[sys.argv.index('--') + 1:])
records = []
for entry in sorted(json.loads((src / 'validation.json').read_text())['scenes'], key=lambda x:x['scene']):
    key = entry['scene']
    path = src / (key+'.blend')
    with path.open('rb') as f:
        digest = hashlib.file_digest(f, 'sha256').hexdigest()
    assert digest == entry['blendSha256'], key
    with bpy.data.libraries.load(str(path.resolve()), link=False) as (library, target):
        groups = sorted(library.objects)
        cameras = sorted(library.cameras)
        meshes = len(library.meshes)
        images = [i for i in library.images if i not in ('Render Result','Viewer Node')]
    records.append(dict(scene=key,sha256=digest,meshes=meshes,originalVisibleMeshes=entry['meshes'],
                        objects=groups, cameras=cameras,images=images))
    print(key, 'matched', meshes, len(groups), len(cameras), len(images))
assert [r['scene'] for r in records] == ['A0'+str(i) for i in range(1,10)]
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
