"""Asset regression: original runtime size, transparent gutters, stable footing,
complete connected artwork silhouette (including the trophy star)."""
from PIL import Image
from pathlib import Path
from scipy import ndimage
import numpy as np
art=Path(__file__).resolve().parents[1]/'public/art'
expected={'coin':(302,306,291),'token-pile':(450,340,333),'frost':(354,372,357),'trophy':(283,387,373)}
for name,(w,h,foot) in expected.items():
    im=Image.open(art/f'prop-{name}.webp').convert('RGBA');assert im.size==(w,h)
    alpha=im.getchannel('A');x0,y0,x1,y1=alpha.getbbox()
    assert min(x0,y0,w-x1,h-y1)>=6,f'{name} artwork touches frame edge'
    assert y1==foot,f'{name} misplaced base'
    assert abs((x0+x1)/2-w/2)<=1.5,f'{name} off-center'
    m=np.asarray(alpha)>80;labels,_=ndimage.label(m);counts=np.bincount(labels.ravel());counts[0]=0
    assert counts.max()>=m.sum()*.999,f'{name} has stray objects'
    assert m.sum()>=w*h*.34,f'{name} unexpectedly small/cropped silhouette'
print('PASS: coin, token pile, frost and complete trophy have stable bounds, alpha and connected silhouettes')
