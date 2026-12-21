"""Verify the saved meshes and generate a labelled native versus 2x contact sheet."""
import sys,json,hashlib,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np
work,base=map(Path,sys.argv[1:3])
def load(p):return json.loads(p.read_text(encoding='utf8'))
def sha(p):
    with p.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
def rgb(p):return Image.open(p).convert('RGB')
def run(id):
    folder=work/id
    fit=work.parent/'Mira-A03' if id=='A03' else folder
    out=base/(id+'-Mira')
    raw=base/('A01' if id=='A01' else 'Sources')
    ref=out/'offline'/(id+'.jpg')
    v=load(out/'verified.json')
    web=load(folder/'browser/review.json')
    survey=load(out/'survey.json')['rows'][0]
    descriptor=load(out/(id+'.mesh.json'))
    renders=load(out/'renders.json')
    prior=load(folder/'source.json')
    manifest=load(Path('portfolio/src/foundation/config/source-manifest.json'))
    original=next(row for row in manifest['sources'] if row['sourceId']==id)
    assert sha(ref)==original['sha256']==sha(Path('portfolio-planning/sketches/resources')/original['filename'])
    assert sha(raw/(id+'.blend'))==prior['sourceHash']==v['source']
    assert len(renders)==3 and renders[0]['camera']!=renders[1]['camera'] and renders[0]['camera']==renders[2]['camera']
    assert [r['file'] for r in renders]==[id+suffix for suffix in ['.png','-offset.png','-2x.png']]
    # A mesh-only rebuild leaves the previous renders beside the new edition.
    saved=(out/(id+'.blend')).stat().st_mtime_ns
    assert all((out/r['file']).stat().st_mtime_ns>=saved for r in renders),f'Render again after updating {id}'
    assert v['editionSha256']==sha(out/(id+'.blend'))
    assert v['meshSha256']==survey['geometryHash']==web['hash']==sha(out/(id+'.mesh'))==descriptor['geometryHash']
    assert web['totalTriangles']==v['triangles'] and not web['external'] and not web['issues']
    shots={shot['name'] for shot in web['captures']}
    assert len(shots)>=15 and {'front','offset','clay','recovered','web-390','web-320'}<=shots
    assert web['recovery']=='restored'
    for shot in web['captures']:assert sha(folder/'browser'/(shot['name']+'.png'))==shot['sha256']
    assert sum(o['collapsed'] for o in survey['objects'])==0 and v['clearanceLowerBound']>0
    details={item['name'] for item in v['additions']+v.get('carvings',[])}
    assert details=={o['name'] for o in v['objects'] if o['name'].startswith('Mira |')}
    for obj in v['objects']:
        assert not (obj['collapsed'] or obj['winding'] or obj['nonManifold']),obj['name']
        if id=='A01' or obj['name'] in details:assert not obj['boundary'],obj['name']
    placement=load(fit/'placement.json')
    assert v['miraRevision']==placement['revision'] and len(v['additions'])>0
    assert all(x['status']=='applied' for x in placement['contacts'])
    case=fit/'cases'/id
    assert (case/'floor/floor_alignment.json').is_file()
    for title in ['index.html','offline/viewer.js','offline/'+id+'.js']:assert (out/title).is_file()
    w,h=prior['size']
    source=rgb(ref)
    assert np.array_equal(np.asarray(source),np.asarray(rgb(case/'input/scene.png')))
    front,offset,large=[rgb(out/r['file']) for r in renders]
    assert source.size==front.size==offset.size==(w,h) and large.size==(2*w,2*h)
    old=rgb(raw/(id+'.png'))
    assert old.size==front.size
    def pix(image):return np.asarray(image,dtype=np.float32)
    refdata,main,other=pix(source),pix(front),pix(offset)
    native=pix(large.resize((w,h),Image.Resampling.LANCZOS))
    error=np.abs(refdata-main)
    previous=np.abs(refdata-pix(old))
    assert main.std()>10 and other.std()>10 and np.abs(other-main).mean()>.25
    # Probe horizontal motion in textured patches at many screen positions.
    # Record the strongest reliable patches and reject identical camera views.
    radius=max(9,round(min(w,h)*.026))
    limit=int(w*.13)
    shifts=[]
    for y in np.linspace(radius+1,h-radius-1,15).astype(int):
        for x in np.linspace(limit+radius+1,w-limit-radius-1,10).astype(int):
            a=main[y-radius:y+radius:3,x-radius:x+radius:3]
            if a.mean(2).std()<11:continue
            score=lambda dx:float(np.mean(np.abs(a-other[y-radius:y+radius:3,x+dx-radius:x+dx+radius:3])))
            coarse=min(range(-limit,limit+1,3),key=score)
            dx=min(range(max(-limit,coarse-3),min(limit,coarse+3)+1),key=score)
            gain=score(0)-score(dx)
            if gain>3 and score(dx)<score(0)*.8:shifts.append(dict(x=int(x),y=int(y),dx=dx,gain=round(gain,2)))
    shifts.sort(key=lambda r:r['dx'])
    assert len(shifts)>=3 and shifts[-1]['dx']-shifts[0]['dx']>=2,(id,shifts)
    cols,rows=(3,4) if w<h else (4,3)
    cw=min(384,2*w//cols);ch=min(410,2*h//rows)
    card=2*cw+6
    sheet=Image.new('RGB',(48+cols*(card+20),90+rows*(ch+46)),'#17191b')
    draw=ImageDraw.Draw(sheet)
    font=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',22)
    heading=ImageFont.truetype('C:/Windows/Fonts/georgia.ttf',30)
    text=id+'    /    Mira-Scene + Blender'
    draw.text((24,18),text,'#f3e9da',font=heading)
    draw.text((sheet.width-28,28),'Trái    Ảnh gốc        /        Phải    Cycles  '+str(w*2)+' × '+str(h*2),'#fad392',font=font,anchor='ra')
    stats=[]
    for j in range(rows):
        for i in range(cols):
            x1,x2=i*w//cols,(i+1)*w//cols
            y1,y2=j*h//rows,(j+1)*h//rows
            sl=np.s_[y1:y2,x1:x2]
            a=main[sl];b=native[sl]
            drift=float(np.abs(a-b).mean())
            assert 2<a.mean()<254 and a.std()>1 and drift<35,(id,i,j,a.std(),drift)
            stats.append(dict(x=x1,y=y1,mae=float(error[sl].mean()),previous=float(previous[sl].mean()),native2x=drift))
            x=24+i*(card+20);y=70+j*(ch+46)
            draw.text((x,y),f'{len(stats):02d}    /    {x1} – {x2}    ·    {y1} – {y2}',font=font,fill='#f1ca90')
            crop=source.crop((x1,y1,x2,y2)).resize((cw,ch),Image.Resampling.LANCZOS)
            match=large.crop((2*x1,2*y1,2*x2,2*y2)).resize((cw,ch),Image.Resampling.LANCZOS)
            sheet.paste(crop,(x,y+36));sheet.paste(match,(x+cw+6,y+36))
    (out/'detail').mkdir(exist_ok=True)
    sheet.save(out/'detail'/(id+'.png'))
    summary=dict(scene=id,reference=sha(ref),previous=sha(raw/(id+'.png')),referenceUse='Visible vertex pigments and reference comparison',
                 triangles=v['triangles'],matches=shifts,records=stats,mae=float(error.mean()),oldMae=float(previous.mean()),
                 closedAdditions=len(v['additions']),contacts=len(placement['contacts']),captures=len(web['captures']),
                 recovery=web['recovery'],boundary=sum(o['boundary'] for o in v['objects']),
                 nonManifold=sum(o['nonManifold'] for o in v['objects']),winding=sum(o['winding'] for o in v['objects']),
                 sourceSha256=v['source'],hashes={})
    for name in [id+'.blend',id+'.mesh',id+'.mesh.json',id+'.png',id+'-offset.png',id+'-2x.png','index.html',
                 'detail/'+id+'.png','offline/'+id+'.js','offline/'+id+'.jpg','offline/viewer.js','offline/spectral.css','verified.json','renders.json']:
        summary['hashes'][name]=sha(out/name)
    (out/'delivery.json').write_text(json.dumps(summary,indent=2))
    print(id,summary['triangles'],summary['mae'],summary['oldMae'],len(shifts),flush=True)
for scene in sys.argv[3:]:run(scene)
