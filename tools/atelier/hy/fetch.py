"""Fetch a pinned, checked subset of Tencent HY-World 2.0 for local reconstruction."""
from pathlib import Path
import concurrent.futures as cf,sys,hashlib,json,subprocess
git='df9988efb87bfc0f4947eb3889411cf957478b06'
hf='d78a16c91c7a56488894a1c8de4f5c7cc28aa8b0'
model_hash='9fff06539d3d9e85338d7de1ffb5afffb7739fa5bf4d62b4b7c319b5ecdde54f'
def get(url,dest,blob=None):
    dest.parent.mkdir(parents=True,exist_ok=True)
    if not dest.exists():
        tmp=dest.with_name(dest.name+'.partial')
        subprocess.run(['curl.exe','-fLsS','--retry','3','--connect-timeout','25','--max-time','90','-o',str(tmp),url],check=True)
        tmp.replace(dest)
    content=dest.read_bytes()
    if blob and hashlib.sha1(f'blob {len(content)}\0'.encode()+content).hexdigest()!=blob:
        raise ValueError(f'content mismatch: {dest}')
    return content
def fetch(root,row):
    name=row['path']
    get('https://raw.githubusercontent.com/Tencent-Hunyuan/HY-World-2.0/'+git+'/'+name,root/'upstream'/name,row['sha'])
if __name__=='__main__':
    root=Path(sys.argv[1]).resolve()
    root.mkdir(exist_ok=True,parents=True)
    tree=json.loads(get('https://api.github.com/repos/Tencent-Hunyuan/HY-World-2.0/git/trees/'+git+'?recursive=1',root/'tree.json'))
    assert tree['sha']==git
    info=json.loads(get('https://huggingface.co/api/models/tencent/HY-World-2.0/revision/'+hf+'?blobs=true',root/'hf.json'))
    assert info['sha']==hf
    for name in ['License.txt','HY-WorldMirror-2.0/config.json']:
        item=next(r for r in info['siblings'] if r['rfilename']==name)
        get('https://huggingface.co/tencent/HY-World-2.0/resolve/'+hf+'/'+name,root/Path(name).name,item['blobId'])
    files=[r for r in tree['tree'] if r['type']=='blob' and (r['path'].startswith('hyworld2/worldrecon/') and r['path'].endswith(('.py','.yaml','.json','.yml')) or r['path'] in ('License.txt','hyworld2/__init__.py','requirements.txt','DOCUMENTATION.md','README.md'))]
    with cf.ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda row:fetch(root,row),files))
    print('Upstream files',len(files),git,flush=True)
    if '--weights' in sys.argv:
        dest=root/'model.safetensors'
        if not dest.exists() or dest.stat().st_size<5053553272:
            subprocess.run(['curl.exe','-C','-','-fsSL','--retry','4','--connect-timeout','30','-o',str(dest),'https://huggingface.co/tencent/HY-World-2.0/resolve/'+hf+'/HY-WorldMirror-2.0/model.safetensors'],check=True)
        with dest.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==model_hash
        print('WorldMirror-2 checkpoint verified',flush=True)
