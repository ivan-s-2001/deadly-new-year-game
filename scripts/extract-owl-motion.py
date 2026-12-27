"""Extract a usable wing gesture from a generated green-screen video.
The clip briefly recreates the button eye incorrectly; only reviewed frames
where the button is intact are admitted. Exact original happy endpoints."""
from pathlib import Path
from PIL import Image
import numpy as np
import sys
frames=Path(sys.argv[1])
art=Path(__file__).resolve().parents[1]/'public/art'
W,H=360,240
order=[None,51,50,49,48,47,46,45,44,43,44,45,46,47,48,49,50,51,None]
def keyed(file):
 im=Image.open(file).convert('RGB'); a=np.asarray(im,dtype=np.float32)
 r,g,b=a.transpose(2,0,1)
 green=g-np.maximum(r,b)
 alpha=1-np.clip((green-18)/55,0,1)
 # Despill only edge/background pixels; body stays as authored.
 a[:,:,1]=np.where(alpha<.99,np.minimum(g,np.maximum(r,b)+13),g)
 rgba=np.dstack((a,alpha*255)).clip(0,255).astype('uint8')
 out=Image.fromarray(rgba,'RGBA').crop((190,60,1090,660)).resize((W,H),Image.Resampling.LANCZOS)
 return out
sheet=Image.new('RGBA',(W*len(order),H))
base=Image.open(art/'avatar-02-happy.webp').convert('RGBA').resize((180,H),Image.Resampling.LANCZOS)
anchor=Image.new('RGBA',(W,H));anchor.paste(base,((W-180)//2,0))
for i,n in enumerate(order):
 frame=keyed(frames/f'{n:03}.png') if n else anchor
 sheet.paste(frame,(i*W,0))
sheet.save(art/'motion/owl-happy-gesture.webp',quality=84,method=4,alpha_quality=100)
