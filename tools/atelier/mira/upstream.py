"""Install only the two upstream Mira-Scene geometry modules needed for A02."""
from pathlib import Path
import sys, hashlib, urllib.request, json

revision='ddfe6de1d2ed1d23745b8852d70fcd515693d856'
root=Path(sys.argv[1]).resolve()
root.mkdir(parents=True,exist_ok=True)
base='https://raw.githubusercontent.com/VAST-AI-Research/Mira-Scene/'+revision+'/'
files={
    'infer_scripts/4_estimate_floor.py':'cf18993a45d38aad74c91a1bad9a9a2ed976fcdc',
    'infer_scripts/utils/scene_placement.py':'6b1aa29c274012beaf795669ff95524ae6601a36',
}
for path in ['LICENSE',*files]:
    out=root/'Mira-Scene'/path
    out.parent.mkdir(exist_ok=True,parents=True)
    content=out.read_bytes() if out.exists() else urllib.request.urlopen(base+path,timeout=60).read()
    if path in files:
        actual=hashlib.sha1(f'blob {len(content)}\0'.encode()+content).hexdigest()
        if actual!=files[path]:
            raise ValueError('Unexpected upstream file '+path)
    if not out.exists():out.write_bytes(content)
index=root/'tree.json'
if not index.exists():index.write_text(json.dumps(dict(sha=revision)))
assert json.loads(index.read_text())['sha']==revision
print('Mira-Scene',revision)
