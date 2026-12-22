"""Reproducible A01 comparison. Reads rendered stills and both published triangle buffers."""
import sys,hashlib,json
from pathlib import Path
import numpy as np
from scipy import ndimage as ndi
from PIL import Image

work,base=map(Path,sys.argv[1:3])
W,H=1920,476
def sha(path):
    with path.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
def read(path):return json.loads(path.read_bytes())
def photo(path):
    with Image.open(path) as img:
        assert img.size==(W,H)
        return np.array(img.convert('RGB'),dtype='f4')
def luma(a):return a@np.array([.299,.587,.114],dtype='f4')
def ssim(a,b):
    # Standard local luminance SSIM, 11x11 Gaussian window.
    blur=lambda v:ndi.gaussian_filter(v,1.5,radius=5,mode='reflect')
    m,n=blur(a),blur(b)
    va,vb=blur(a*a)-m*m,blur(b*b)-n*n
    cov=blur(a*b)-m*n
    c1,c2=(.01*255)**2,(.03*255)**2
    return (2*m*n+c1)*(2*cov+c2)/((m*m+n*n+c1)*(va+vb+c2))
def edges(a):
    b=ndi.gaussian_filter(a,.85)
    x,y=ndi.sobel(b,axis=1)/8,ndi.sobel(b,axis=0)/8
    g=np.hypot(x,y)
    # Thin strong responses along the local gradient.
    j=np.mod(np.rint(np.arctan2(y,x)*4/np.pi).astype('i4'),4)
    e=np.zeros_like(g,dtype=bool)
    for k,delta in enumerate(((0,1),(1,1),(1,0),(1,-1))):
        up=np.roll(g,delta,axis=(0,1))
        dn=np.roll(g,(-delta[0],-delta[1]),axis=(0,1))
        e|=(j==k)&(g>=12)&(g>up)&(g>=dn)
    e[:4]=e[-4:]=False
    e[:,:4]=e[:,-4:]=False
    return e
def basis(cam):
    unit=lambda x:x/np.linalg.norm(x)
    eye=np.array(cam['eye'])
    d=unit(np.array(cam['center'])-eye)
    right=unit(np.cross(d,[0,0,1]))
    return np.stack((right,np.cross(right,d),d),axis=0)
def worldcam(source,dest,z):
    y,x=np.indices(z.shape,dtype=np.float32)
    xyz=np.stack((source['left']+(x+.5)/W*(source['right']-source['left']),
                  source['top']-(y+.5)/H*(source['top']-source['bottom']),np.ones_like(z)),axis=2)*z[:,:,None]
    relative=xyz@basis(source)+np.array(source['eye'])-np.array(dest['eye'])
    u,v,d=(relative@basis(dest).T).transpose(2,0,1)
    ix=(u/np.maximum(d,1e-6)-dest['left'])*W/(dest['right']-dest['left'])-.5
    iy=(dest['top']-v/np.maximum(d,1e-6))*H/(dest['top']-dest['bottom'])-.5
    return ix,iy,d
source=Path('portfolio-planning/sketches/resources/young-qin-10re.jpg')
ref=photo(source)
ref_gray=luma(ref)
ref_ed=edges(ref_gray)
assert sha(source)=='90a674b1fe09c69cbb61380ec76120ab87a2ea0cb6f0b7b8115cd49904bcd29b'
regions={'common':[448,0,W,H],'all':[0,0,W,H],'crystals':[464,0,1012,235],
         'city':[728,186,896,279],'cascade':[691,335,915,476],
         'bridge':[1120,174,1440,343],'water':[895,279,1074,347],
         'gate':[1570,118,1825,356],'garden':[1450,260,1830,476]}
def crop(a,region):
    x,y,r,b=region
    return a[y:b,x:r]
def stats(a):return [round(float(s),3) for s in np.percentile(a,[10,50,90])]
def score(name,path):
    probe=work/(name.lower()+'-probe')
    geo=read(probe/'geometry.json')
    m=read(path/'A01.mesh.json')
    assert geo['hash']==m['geometryHash']==sha(path/'A01.mesh')
    assert m['blendHash']==sha(path/'A01.blend')
    for key in ['front','offset']:
        for field,val in baseline['cameras'][key].items():
            assert np.allclose(m['cameras'][key][field],val,atol=.0001),(key,field,m['cameras'][key][field],val)
    front=photo(path/'A01.png')
    offset=photo(path/'A01-offset.png')
    assert np.mean(abs(front-offset))>1
    fg=luma(front)
    edged=edges(fg)
    near_reference=ndi.distance_transform_edt(~ref_ed)<=2
    matched=edged&near_reference
    recalled=ref_ed&(ndi.distance_transform_edt(~edged)<=2)
    errors=np.abs(front-ref).mean(2)
    structural=ssim(ref_gray,fg)
    def data(label,kind):return np.fromfile(probe/label,kind).reshape(H,W)
    z=data('front.depth','f4')
    dz=data('offset.depth','f4')
    ids=data('front.index','i4')
    further=data('front.further','u1')
    for key in ['front','offset','stress']:
        Image.fromarray(data(key+'.shade','u1')).save(probe/(key+'-clay.png'))
    test=data('stress.depth','f4')
    missing=test==0
    test_window=missing[44:432,448:1760]
    stress=dict(eye=geo['stress']['eye'],target=geo['stress']['center'],uncoveredPixels=int(missing.sum()),
                uncoveredFraction=float(missing.mean()),innerRect=[448,44,1760,432],
                innerUncoveredFraction=float(test_window.mean()))
    old,new=(m['cameras'][k] for k in ('front','offset'))
    u,v,d=worldcam(old,new,z)
    yy,xx=np.indices((H,W))
    keep=(z>0)&(d>0)&(u>=0)&(u<W-1)&(v>=0)&(v<H-1)
    shift=u-xx
    # Reproject the offset view back into the first camera, allowing 1-pixel uncertainty.
    uu,vv,dd=worldcam(new,old,dz)
    inside=(dz>0)&(uu>=1)&(uu<W-1)&(vv>=1)&(vv<H-1)&(dd>0)
    vis=ndi.map_coordinates(ndi.maximum_filter(z,3),[vv,uu],order=0,mode='constant')
    behind=(dd>1.03*vis)&(vis>0)&inside
    Image.fromarray(np.uint8(behind)*255).save(probe/'new-surfaces.png')
    clay=edges(data('front.shade','u1').astype('f4'))
    clay_matched=clay&near_reference
    clay_recalled=ref_ed&(ndi.distance_transform_edt(~clay)<=2)
    rows={}
    for k,reg in regions.items():
        sub=lambda a:crop(a,reg)
        prec=float(sub(matched).sum()/max(1,sub(edged).sum()))
        rec=float(sub(recalled).sum()/max(1,sub(ref_ed).sum()))
        f1=2*prec*rec/max(1e-8,prec+rec)
        cprec=float(sub(clay_matched).sum()/max(1,sub(clay).sum()))
        crec=float(sub(clay_recalled).sum()/max(1,sub(ref_ed).sum()))
        clay_f1=2*cprec*crec/max(1e-8,cprec+crec)
        valid=sub(keep)
        rows[k]=dict(rect=reg,mae=float(sub(errors).mean()),ssim=float(sub(structural).mean()),
            edgePrecision=prec,edgeRecall=rec,edgeF1=f1,clayEdgeF1=clay_f1,
            clayPixels=int(sub(clay).sum()),clayRecall=crec,clayPrecision=cprec,
            edgePixels=int(sub(edged).sum()),originalEdgePixels=int(sub(ref_ed).sum()),
            depth=stats(sub(z)[valid]),shiftPx=stats(sub(shift)[valid]),
            newSurfaceFraction=float(sub(behind).sum()/max(1,sub(inside).sum())),
            furtherObjectFraction=float(sub(further).mean()),
            visibleObjects=int(len(np.unique(sub(ids)[valid]))))
    result=dict(scene=name,meshHash=geo['hash'],blendHash=m['blendHash'],objects=len(m['objects']),
                triangles=sum(o['triangles'] for o in m['objects']),visibleTriangles=geo['visibleTriangles'],regions=rows,
                unfilled=[int(np.sum(arr==0)) for arr in (z,dz)],stress=stress)
    print(name,result['triangles'],'common',rows['common'],'uncovered',result['unfilled'],flush=True)
    return result
baseline=read(base/'A01-Mira/A01.mesh.json')
stats_out={'source':sha(source),'definitions':{
    'common':'Columns 448 through 1919. Excludes the flag and rigging deliberately omitted from both scenes.',
    'mae':'Mean absolute sRGB channel error in [0,255].',
    'ssim':'Luminance SSIM, 11px window with Gaussian sigma 1.5.',
    'edgeF1':'F1 between thinned Sobel edges in both images, sigma .85, threshold 12 and 2px tolerance.',
    'clayEdgeF1':'Same F1 comparing edges from untextured directional shading against the illustration. A contour proxy, not a measurement of true depth.',
    'shiftPx':'10th, median and 90th percentile of signed horizontal motion from front depth reprojected into offset camera.',
    'newSurfaceFraction':'Among offset hits reprojecting inside the first image, fraction behind all valid 3x3 front hits by >3%. Includes inferred closures. No independent second image.',
    'furtherObjectFraction':'Front rays intersecting another non-sky mesh object >10% farther back. Sensitive to grouping. Not a quality score.',
    'probes':'Two-sided triangle tests on pixel centres, no colour, fog, antialiasing or transparency. Ignore triangles crossing the clipping planes.'}}
for name in sys.argv[3:] or ['Mira','HY']:
    stats_out[name]=score(name,base/('A01-'+name))
if 'HY' in stats_out:
    (base/'A01-HY/comparison.json').write_text(json.dumps(stats_out,indent=2))
else:
    (work/'base-stats.json').write_text(json.dumps(stats_out,indent=2))
