"""Run a bounded, reproducible Blender still set. Run from the application root.

python -B art-source/proposals/A06/render.py A06 --blender "<path-to-blender.exe>"
A06, A07, A08 and A09 share the pigment and batch scripts here.
Add --draft for half-size local proofs (not published in the review folder).
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import time
from datetime import datetime, timezone

root=Path(__file__).resolve().parent.parent
project=root.parent.parent
parser=argparse.ArgumentParser()
parser.add_argument('scene',choices=['A06','A07','A08','A09'])
parser.add_argument('--blender',default=shutil.which('blender'))
parser.add_argument('--draft',action='store_true')
parser.add_argument('--view',choices=['wide','side','addition-on','addition-off','all'],default='all')
parser.add_argument('--samples',type=int,default=7)
args=parser.parse_args()
if not args.blender or not Path(args.blender).is_file():
    parser.error('Supply the local Blender executable with --blender')
if not 1<=args.samples<=64:parser.error('Samples must be between 1 and 64')
source=root/args.scene
args_for_blender=['--background','--factory-startup','--disable-autoexec','--offline-mode','-t','3','--python-exit-code','1',
                  '--python','scene.py','--','--samples',str(args.samples),'--view',args.view]
if args.draft:args_for_blender.append('--draft')
receipt={'sceneId':args.scene,'invocation':['blender']+args_for_blender,
         'mode':'draft' if args.draft else 'proposal','timeoutSeconds':600}
started=time.monotonic()
rc=1
try:
    result=subprocess.run([args.blender,*args_for_blender],cwd=source,timeout=600,stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT,check=False,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    rc=result.returncode
    receipt['blenderExitCode']=rc
    lines=result.stdout.decode(errors='replace').splitlines()
    if rc:
        receipt['error']='\n'.join(lines[-25:]).replace(str(source),args.scene)
    else:
        receipt['stats']=[line for line in lines if line.startswith(('Geometry:',args.scene+' complete','Blender 5.'))]
        if not args.draft:
            rc=1
            data=json.loads((source/'metadata.json').read_text(encoding='utf-8'))
            images=data['images']
            assert set(images)=={'wide','side','addition-on','addition-off'}
            for key,datum in images.items():
                file=project/'public'/'foundation'/'review'/'proposals'/args.scene/(key+'.png')
                content=file.read_bytes()
                assert content[:8]==b'\x89PNG\r\n\x1a\n'
                assert struct.unpack('>II',content[16:24])==(datum['width'],datum['height'])
                assert hashlib.sha256(content).hexdigest()==datum['sha256']
                assert len(content)==datum['bytes']
            assert data['camera']['addition-on']==data['camera']['addition-off']
            assert len({im['sha256'] for im in images.values()})==4
            receipt['checks']=['PNG headers and dimensions','byte counts','SHA-256','fixed feature camera','distinct frames']
            rc=0
except Exception as exc:
    rc=1
    receipt['error']=str(exc)
finally:
    receipt['elapsedSeconds']=round(time.monotonic()-started,3)
    receipt['completedAt']=datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00','Z')
    receipt['exitCode']=rc
    path=source/('draft-receipt.json' if args.draft else 'receipt.json')
    path.write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(receipt))
sys.exit(rc)
