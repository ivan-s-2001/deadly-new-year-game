"""Isolate the four original coins, frost, and trophy illustrations.
Usage: python scripts/prepare-token-trophy.py ATLAS
Locate artwork by connected components, not equal tiles: the trophy star
crosses the nominal lower-right tile's top edge in the source illustration.
"""
from PIL import Image
from scipy import ndimage
import numpy as np
import runpy, sys
from pathlib import Path
ART=Path(__file__).resolve().parents[1]/'public/art'
clean=runpy.run_path(str(Path(__file__).with_name('prepare-door-envelope.py')))['clean']
# Preserve existing runtime canvases and tabletop footing; no crop or stretch.
TARGET={'coin':((302,306),291,276,275),'token-pile':((450,340),333,419,326),'frost':((354,372),357,323,342),'trophy':((283,387),373,253,359)}

def make(src):
    sheet=Image.open(src).convert('RGBA')
    raw=np.array(sheet);alpha=raw[:,:,3];l,_=ndimage.label(alpha>100);counts=np.bincount(l.ravel());counts[0]=0
    ids=[i for i in np.argsort(counts)[-4:] if counts[i]>10000];assert len(ids)==4,'atlas requires four complete connected props'
    regions={}
    for id in ids:
        y,x=np.where(l==id);cx=(x.min()+x.max())/2;cy=(y.min()+y.max())/2
        name=('coin','token-pile','frost','trophy')[(2 if cy>=sheet.height/2 else 0)+(1 if cx>=sheet.width/2 else 0)]
        assert name not in regions
        x0,y0,x1,y1=max(0,x.min()-5),max(0,y.min()-5),min(sheet.width,x.max()+6),min(sheet.height,y.max()+6)
        region=clean(sheet.crop((x0,y0,x1,y1)));bbox=region.getchannel('A').getbbox();region=region.crop(bbox);regions[name]=region
        canvas,foot,w,h=TARGET[name];scale=min(w/region.width,h/region.height)
        size=(round(region.width*scale),round(region.height*scale));region=region.resize(size,Image.Resampling.LANCZOS)
        out=Image.new('RGBA',canvas);out.alpha_composite(region,((canvas[0]-region.width)//2,foot-region.height))
        out.save(ART/f'prop-{name}.webp',quality=92,method=6,alpha_quality=100)
    assert len(regions)==4

if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit(__doc__)
    make(sys.argv[1])
