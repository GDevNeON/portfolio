"""Connected component and signed volume checks on the exact exported WebGL geometry."""
from pathlib import Path
import sys,json,hashlib
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

def inspect(folder):
    meta=json.loads((folder/'A01.mesh.json').read_bytes())
    mesh=folder/'A01.mesh'
    with mesh.open('rb') as f:
        assert hashlib.file_digest(f,'sha256').hexdigest()==meta['geometryHash']
    results=[]
    for row in meta['objects']:
        n=row['points']
        xyz=np.memmap(mesh,dtype='<f4',mode='r',offset=row['start'],shape=(n,3)).astype(float)
        tri=np.memmap(mesh,dtype='<u4',mode='r',offset=row['start']+16*n,shape=(row['triangles'],3))
        left=tri.ravel()
        right=tri[:,[1,2,0]].ravel()
        graph=coo_matrix((np.ones(len(left),dtype=bool),(left,right)),shape=(n,n)).tocsr()
        count,part=connected_components(graph,directed=False)
        origin=np.zeros((count,3))
        origin[part]=xyz
        centered=xyz-origin[part]
        a,b,c=centered[tri.T]
        det=np.einsum('ij,ij->i',a,np.cross(b,c))
        label=part[tri[:,0]]
        areas=np.bincount(label,weights=np.linalg.norm(np.cross(b-a,c-a),axis=1)/2,minlength=count)
        volume=np.bincount(label,weights=det/6,minlength=count)
        assert np.isfinite(volume).all()
        valid=areas>0
        ids=np.argsort(-abs(volume))[:3]
        largest=[]
        for i in ids:
            p=xyz[part==i]
            largest.append(dict(shell=int(i),volume=float(abs(volume[i])),box=np.ptp(p,axis=0).tolist(),
                                center=((p.min(0)+p.max(0))*.5).tolist(),faces=int((label==i).sum())))
        results.append(dict(name=row['name'],shells=int(valid.sum()),zero=int(((volume==0)&valid).sum()),
                       isolated=int((~valid).sum()),negative=int((volume<0).sum()),largest=largest))
    report=dict(hash=meta['geometryHash'],objects=results)
    for key in ('shells','zero','isolated','negative'):
        report[key]=sum(row[key] for row in results)
    return report

if __name__=='__main__':
    result=inspect(Path(sys.argv[1]))
    Path(sys.argv[2]).write_text(json.dumps(result,indent=2))
    print('3D components',[(k,result[k]) for k in ('shells','zero','isolated','negative')])
    for row in result['objects']:
        if row['zero'] or row['isolated'] or row['name'].split(' ')[0] in ['14','09','15']:
            print(row['name'],row['zero'],row['isolated'],[(round(s['volume'],2),np.round(s['box'],1).tolist(),
                np.round(s['center'],1).tolist()) for s in row['largest']])
