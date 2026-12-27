"""Frame atlas from the original five transparent, authored expressions.
A soft puppet mesh moves head/torso independently; feet and canvas anchor stay
fixed. Every row starts and ends with the original pose, without crossfades."""
from pathlib import Path
from PIL import Image
import numpy as np
from math import sin,pi
root=Path(__file__).resolve().parents[1]
art=root/'public/art'
out=art/'motion';out.mkdir(exist_ok=True)
W,H=180,240
moods=['calm','thinking','answered','happy','sad']
# Each identity has its own head height and amplitude. No rigid movement of
# the whole rectangle; lower legs are protected, head moves as a soft joint.
head=[.35,.35,.37,.31,.33,.31,.35,.30]
weight=[.84,.65,.90,.70,.72,.84,.64,.59]
Y,X=np.indices((H,W),dtype=float)
# Premultiplication before sampling prevents colored halos on transparency.
def warp(src,idx,mood,t):
 if t in (0,1):return src.copy()
 a=np.asarray(src,dtype=np.float32)/255
 a[:,:,:3]*=a[:,:,3:4]
 p=Y/(H-1)
 pin=np.clip((.89-p)/.54,0,1);pin=pin*pin*(3-2*pin)
 # A fixed foot contact plus an independently weighted head/torso.
 pulse=sin(pi*t)**2
 if mood=='calm': dx=1.5*sin(2*pi*t)*weight[idx];dy=.6*pulse
 elif mood=='thinking':dx=2.3*pulse*weight[idx];dy=1.2*pulse
 elif mood=='answered':dx=.8*sin(2*pi*t);dy=2*pulse
 elif mood=='happy':dx=2.2*sin(2*pi*t);dy=-4.0*pulse
 else:dx=-1.9*pulse;dy=2.6*pulse
 headw=np.exp(-((p-head[idx])/.23)**2)
 sx=X-dx*pin-(X-W/2)*(.007*pulse*headw)
 sy=Y-dy*pin-((X-W/2)/W)*dx*headw*.7
 sx=np.clip(sx,0,W-1);sy=np.clip(sy,0,H-1)
 x0=sx.astype(int);y0=sy.astype(int);x1=np.minimum(x0+1,W-1);y1=np.minimum(y0+1,H-1)
 tx=(sx-x0)[:,:,None];ty=(sy-y0)[:,:,None]
 b=a[y0,x0]*(1-tx)*(1-ty)+a[y0,x1]*tx*(1-ty)+a[y1,x0]*(1-tx)*ty+a[y1,x1]*tx*ty
 b[:,:,:3]=np.divide(b[:,:,:3],b[:,:,3:4],out=np.zeros_like(b[:,:,:3]),where=b[:,:,3:4]>.001)
 return Image.fromarray(np.uint8(np.clip(b,0,1)*255),'RGBA')
for idx in range(8):
 sheet=Image.new('RGBA',(W*7,H*5))
 for row,mood in enumerate(moods):
  src=Image.open(art/f'avatar-{idx+1:02}-{mood}.webp').convert('RGBA').resize((W,H),Image.Resampling.LANCZOS)
  for col in range(7):
   sheet.paste(warp(src,idx,mood,col/6),(col*W,row*H))
 sheet.save(out/f'puppet-{idx+1:02}.webp',quality=78,method=6,alpha_quality=100)
