"""Check saved files, model receipts, actual bundled bytes and all review captures."""
import base64,gzip,hashlib,json,sys,shutil
from pathlib import Path
from PIL import Image
import numpy as np
from fetch import model_hash,git,hf

work,base=map(Path,sys.argv[1:3])
out=base/'A01-HY'
read=lambda p:json.loads(p.read_bytes())
def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def file(name):return out/name
source='90a674b1fe09c69cbb61380ec76120ab87a2ea0cb6f0b7b8115cd49904bcd29b'
for rel,wanted in {
    'A01/A01.blend':'57569c24f114eb79338046fc6044f114e1995bed3e9808f74b3f841cd58cae63',
    'A02-Mira/A02.blend':'cdf1b614fe9c660b4d746b4a9805e92e5ee0ab936fa2baf16cc26e4a15e76db5',
    'A01-Mira/A01.blend':'394eeffa3ff5171598f0ee150bc11dddda2e309ae827b784975154d7e6d80adf',
    'A01-Mira/A01.mesh':'9487e6b79497e36288eb37a1f78a8bd4fea12b0730bb45477124cb6eef669d27',
    'A01-Mira/A01.png':'0cbb1974811ed7773acedce96b99aa8aed5a7df6a3b934d1b62b74da452fbfc6',
    'A01-Mira/A01-offset.png':'52a527a5d7624b5b1e8899b1b7b280955eb01d0502425e9416fe86857eab07f5'
}.items():
    assert sha(base/rel)==wanted,rel
layout=read(work/'assembly.json')
assert layout['rawPly']==sha(file('A01-WorldMirror.ply'))
assert layout['guide']==sha(work/'fusion.npz')
assert layout['input']==source==sha(file('offline/A01.jpg'))
passes={}
for label in ['full','west','center','east']:
    receipt=read(work/(label+'.json'))
    assert receipt['checkpoint']==model_hash and receipt['input']==source and receipt['hf']==hf and receipt['github']==git
    assert receipt['output']==sha(work/(label+'.npz'))
    passes[label]={k:receipt[k] for k in ('seconds','resolution','device','enabledParameters','output')}
web=read(work/'browser/review.json')
report=read(file('verified.json'))
survey=read(file('survey.json'))['rows'][0]
scores=read(file('comparison.json'))
meta=read(file('A01.mesh.json'))
actual=sha(file('A01.mesh'))
assert report['meshSha256']==actual==meta['geometryHash']==survey['geometryHash']==web['hash']==scores['HY']['meshHash']
assert report['editionSha256']==meta['blendHash']==sha(file('A01.blend'))
assert report['checkpoint']==model_hash and report['source']==scores['source']==source
assert report['clearanceLowerBound']>0 and sum(x['collapsed'] for x in survey['objects'])==0
volumes=read(file('volumes.json'))
assert volumes['hash']==actual and volumes['shells']>0 and volumes['zero']==volumes['isolated']==volumes['negative']==0
assert sum(obj['count'] for obj in report['shifted'])>10000
assert report['template']==layout['sourceBlend']
assert not any(x['boundary'] or x['winding'] or x['nonManifold'] or x['collapsed'] for x in report['objects'])
assert scores['HY']['triangles']==report['triangles']==web['totalTriangles']
bundle=file('offline/A01.js').read_text(encoding='utf8')
assert bundle.startswith('globalThis.atelierScene=')
content=json.loads(bundle.split('=',1)[1].strip().removesuffix(';'))
assert content['descriptor']==meta
assert hashlib.sha256(gzip.decompress(base64.b64decode(content['gzip']))).hexdigest()==actual
assert 'HY-World' in file('index.html').read_text(encoding='utf8')
assert not web['issues'] and not web['external'] and web['recovery']=='restored'
assert len(web['captures'])==15
for capture in web['captures']:
    assert capture['sha256']==sha(work/'browser'/(capture['name']+'.png'))
renders=read(file('renders.json'))
assert [r['file'] for r in renders]==['A01.png','A01-offset.png','A01-2x.png']
assert renders[0]['camera']!=renders[1]['camera'] and renders[0]['camera']==renders[2]['camera']
for row,size in zip(renders,[(1920,476),(1920,476),(3840,952)]):
    path=file(row['file'])
    assert row['sha256']==sha(path) and path.stat().st_mtime_ns>=file('A01.blend').stat().st_mtime_ns
    with Image.open(path) as im:
        assert im.size==size and np.asarray(im).std()>15
assert scores['HY']['regions']['common']['shiftPx'][2]-scores['HY']['regions']['common']['shiftPx'][0]>2
for path in ('License.txt','Notice.txt'):
    shutil.copyfile(work/'cpu'/path,out/path)
orbit=read(file('orbit.json'))
assert orbit['source']==meta['blendHash'] and len(orbit['views'])==6
for view in orbit['views']:
    assert sha(work/view['file'])==view['hash']
    with Image.open(work/view['file']) as still:
        assert np.asarray(still.convert('L')).std()>10
artifacts=['A01.blend','A01.mesh','A01.mesh.json','A01-WorldMirror.ply','index.html','A01.png','A01-offset.png','A01-2x.png',
           'offline/A01.js','offline/viewer.js','offline/spectral.css','offline/A01.jpg','detail/A01.png','compare/A01-comparison.png',
           'compare/A01-shape.png','compare/A01-crops.png','compare/A01-stress.png','compare/A01-orbit.png','volumes.json','orbit.json','comparison.json','verified.json','survey.json','renders.json','License.txt','Notice.txt']
files={p:sha(file(p)) for p in artifacts}
summary=dict(scene='A01',experiment='WorldMirror 2.0',miraUnchanged=True,provisionalEditionsUnchanged=True,source=source,
    checkpoint=model_hash,upstream=git,hf=hf,passes=passes,rawPoints=layout['rawPoints'],triangles=report['triangles'],
    boundary=sum(o['boundary'] for o in report['objects']),cameras=['front','offset'],estimation='one-image HY-World field, Atelier 3 solids, Blender geometry and vertex pigments',
    base=layout['sourceBlend'],shells=volumes['shells'],added=sum(row['parts'] for row in report['detailGroups']),
    shifted=sum(row['count'] for row in report['shifted']),
    captures=len(web['captures']),webRecovery=web['recovery'],hashes=files)
file('delivery.json').write_text(json.dumps(summary,indent=2))
print('A01 HY verified',len(files),'artifacts, boundaries',summary['boundary'],'captures',summary['captures'])
