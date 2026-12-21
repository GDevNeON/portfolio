"""Compare camera renders to the supplied painting in sRGB independently of geometry checks."""
import hashlib,json,sys
from pathlib import Path
import numpy as np
from PIL import Image

old,new=map(Path,sys.argv[1:3])
original=Path('portfolio-planning/sketches/resources/crystal-salt-cave.jpg')
assert hashlib.sha256(original.read_bytes()).hexdigest()=='f4ddf31e4df79b8d0853bf0d95ddc823323b135fe9abae1dbe9d56718fcdb327'
def pixels(p):
    im=Image.open(p).convert('RGB')
    assert im.size==(600,1200)
    return np.asarray(im,dtype=np.float32)
ref=pixels(original)
report={'metric':'Mean absolute sRGB channel difference in [0,255]. Source camera only. Vertex pigment uses source colours.'}
for name,path in [('atelier',old),('mira',new)]:
    im=pixels(path/'A02.png')
    delta=np.abs(im-ref)
    cells=delta.reshape(4,300,3,200,3).mean(axis=(1,3,4))
    report[name]=dict(mae=float(delta.mean()),cells=cells.round(3).tolist(),
                      brightPixels=int((im.min(2)>250).sum()),filename='A02.png')
    print(name,report[name]['mae'])
report['lowerErrorCells']=int((np.array(report['mira']['cells'])<np.array(report['atelier']['cells'])).sum())
(new/'comparison.json').write_text(json.dumps(report,indent=2))
