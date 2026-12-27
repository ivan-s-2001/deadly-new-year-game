"""Reviewed gesture: one joyful arm raise and tail movement. The generated
frames use a locked camera; align to the exact original anchor at both ends."""
from pathlib import Path
from PIL import Image
import numpy as np
import sys
frames=Path(sys.argv[1])
art=Path(__file__).resolve().parents[1]/'public/art'
W,H=220,240
order=[None,7,9,11,13,15,17,19,21,23,25,27,29,31,33,35,37,39,41,43,None]
def anchor(mood):
 im=Image.open(art/f'avatar-01-{mood}.webp').convert('RGBA').resize((180,H),Image.Resampling.LANCZOS)
 out=Image.new('RGBA',(W,H));out.paste(im,((W-180)//2,0));return out
def keyed(n):
 a=np.asarray(Image.open(frames/f'{n:03}.png').convert('RGB'),dtype=np.float32)
 r,g,b=a.transpose(2,0,1);green=g-np.maximum(r,b)
 alpha=1-np.clip((green-18)/55,0,1)
 a[:,:,1]=np.where(alpha<.99,np.minimum(g,np.maximum(r,b)+13),g)
 out=Image.fromarray(np.dstack((a,alpha*255)).clip(0,255).astype('uint8'),'RGBA')
 return out.crop((365,51,915,651)).resize((W,H),Image.Resampling.LANCZOS)
sheet=Image.new('RGBA',(W*len(order),H))
for i,n in enumerate(order):
 frame=keyed(n) if n else anchor('calm' if i==0 else 'happy')
 assert frame.getbbox()[0]>0 and frame.getbbox()[2]<W
 sheet.paste(frame,(i*W,0))
sheet.save(art/'motion/fox-happy-gesture.webp',quality=84,method=4,alpha_quality=100)
