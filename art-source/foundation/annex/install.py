"""Install one validated local study, once. No overwrites or downloads.

From the portfolio directory:
  python -I -B art-source/foundation/annex/install.py r01
Pass an existing successful build folder's revision. The original lab is
never a target. The manifest is copied last, when all three URLs exist.
"""
import ast
import datetime
import json
from pathlib import Path
import re
import sys
import time

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from inspect_glb import KEYS, name_for, sha, inspect

ROOT = HERE.parents[2]
EVIDENCE = ROOT.parent / 'portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/evidence/01-05-annex'


def install(rev):
    assert Path.cwd().resolve() == ROOT and re.fullmatch('r[0-9]{2}',rev)
    src=EVIDENCE/rev
    result=src/'install.json'
    assert not result.exists()
    t=time.monotonic()
    log=dict(stage='install',revision=rev,status='incomplete',copied=[],exitCode=1,
             source='Local Máng dẫn sáng study; no publication, replacement or art approval.',
             installerSHA256=sha(HERE/'install.py'))
    try:
        record=json.loads((src/'export.json').read_text(encoding='utf-8'))
        assert record['exitCode']==0 and record['status']=='complete'
        for key,h in record['scripts'].items():
            path=HERE/key
            assert path.resolve().parent==HERE and sha(path)==h
            ast.parse(path.read_bytes())
        for key,h in record['maps'].items():
            assert sha(HERE.parent/key)==h
        manifest,checks=inspect(src,HERE.parent)
        assert manifest==json.loads((src/'annex-assets.json').read_text(encoding='utf-8'))
        assert checks==record['inspection']
        assert all(row['meetsStudyTarget'] for row in checks.values())
        targets=[(ROOT/'public/foundation/lab'/name_for(k),manifest['variants'][k]['sha256'])
                 for k in KEYS]
        targets.append((HERE/'light-channel.blend',record['master']['sha256']))
        targets.append((ROOT/'src/foundation/config/annex-assets.json',record['manifestSHA256']))
        for dest,expected in targets:
            assert dest.resolve().is_relative_to(ROOT) and not dest.exists()
            assert dest.parent.is_dir() and sha(src/dest.name)==expected
        for dest,expected in targets:
            data=(src/dest.name).read_bytes()
            with dest.open('xb') as file:
                file.write(data)
            assert sha(dest)==expected
            log['copied'].append(dict(path=dest.relative_to(ROOT).as_posix(),sha256=expected,bytes=len(data)))
        log.update(status='complete',exitCode=0)
    except Exception as exc:
        log['error']=str(exc) or type(exc).__name__
        raise
    finally:
        log['seconds']=round(time.monotonic()-t,3)
        log['completedUtc']=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
        with result.open('x',encoding='utf-8',newline='\n') as f:
            json.dump(log,f,ensure_ascii=False,indent=2)
            f.write('\n')


if __name__=='__main__':
    install(sys.argv[1])
