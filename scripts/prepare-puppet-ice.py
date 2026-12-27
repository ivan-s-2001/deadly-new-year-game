"""Prepare the original four ice block artwork cels into one 360×480 rig.
Usage: python scripts/prepare-puppet-ice.py ICE_ATLAS
The centre of the frontal glaze stays translucent; each cel uses the same
footing and a consistent exterior silhouette. No false background or glow.
"""
from pathlib import Path
from scipy import ndimage
from PIL import Image
import numpy as np
import sys
ART=Path(__file__).resolve().parents[1]/'public/art'

def clean(im,front=False):
 a=np.array(im.convert('RGBA'));alpha=a[:,:,3];l,_=ndimage.label(alpha>100);c=np.bincount(l.ravel());c[0]=0;main=l==c.argmax();assert c.max()>5000
 # Fill the perimeter's transparent interior, retaining its original low-alpha
 # glaze. Remove only pixels outside the physical block (glow, spill, noise).
 solid=ndimage.binary_fill_holes(main);mask=ndimage.binary_dilation(solid,iterations=1)
 a[:,:,3]=np.where(mask,np.clip((alpha.astype(float)-5)*255/248,0,255),0).astype(np.uint8)
 if front:
  # The front surface is ice, not an obscuring opaque panel. Stronger bevels
  # and cracks remain visible, even against pale doll cloth.
  a[:,:,3]=np.round(a[:,:,3].astype(float)*.78).astype(np.uint8)
 result=Image.fromarray(a);return result.crop(result.getchannel('A').getbbox())

def make(src):
 im=Image.open(src).convert('RGBA')
 for i,name in enumerate(('back','front','crack','thaw')):
  x=i%2;y=i//2;piece=im.crop((x*im.width//2,y*im.height//2,(x+1)*im.width//2,(y+1)*im.height//2))
  block=clean(piece,i!=0).resize((350,472),Image.Resampling.LANCZOS)
  canvas=Image.new('RGBA',(360,480));canvas.alpha_composite(block,(5,4));canvas.save(ART/f'puppet-ice-{name}.webp',quality=92,method=5,alpha_quality=100)
if __name__=='__main__':
 if len(sys.argv)!=2:raise SystemExit(__doc__)
 make(sys.argv[1])
