"""Validate the local release directory and keep exact data provenance."""
from pathlib import Path
import json,sys,hashlib
root,old,dest,browser=map(Path,sys.argv[1:5])
def sha(path):
    with path.open('rb') as fp:
        return hashlib.file_digest(fp,'sha256').hexdigest()
def load(path):return json.loads(path.read_text(encoding='utf8'))
assert old.resolve()!=dest.resolve()
assert sha(old/'A02.blend')=='c48be8c43f6d5bdbb2d5adbfb70b49cafcc60de090ea0449401af0330601c415'
checks=load(dest/'verified.json')
delivery=load(dest/'delivery.json')
report=load(browser/'review.json')
assert checks['scene']=='A02' and checks['contactCount']==39
assert all(checks[k]==0 for k in ('invalidEdges','winding','collapsed'))
assert checks['meshSha256']==report['hash']
assert not report['issues'] and not report['external']
assert len(delivery['records'])==12 and len(delivery['shifts'])==3
for name,digest in delivery['hashes'].items():assert sha(dest/name)==digest,name
for shot in report['captures']:assert sha(browser/(shot['name']+'.png'))==shot['sha256']
manifest=dict(components={},previousBlend=sha(old/'A02.blend'),offlineCaptures=len(report['captures']),
              openReview=True,reference='crystal-salt-cave.jpg')
for path in ['Mira-Scene/infer_scripts/4_estimate_floor.py','Mira-Scene/infer_scripts/utils/scene_placement.py',
             'cases/A02/floor/floor_alignment.json','cases/A02/scene_graph.json','placement.json','assembly.json']:
    manifest['components'][path]=sha(root/path)
(dest/'provenance.json').write_text(json.dumps(manifest,indent=2))
print(checks['editionSha256'],checks['triangles'],len(report['captures']))
