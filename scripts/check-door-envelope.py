"""Pixel-level regression for the door and letter anchors (Pillow + NumPy)."""
from PIL import Image
from pathlib import Path
import numpy as np
art=Path(__file__).resolve().parents[1]/'public/art'
def arr(img):return np.array(img.convert('RGBA')).astype(float)
def bbox(img):return img.convert('RGBA').getchannel('A').getbbox()
for color in ('blue','red','green'):
    frames=[Image.open(art/f'prop-door-{color}{suffix}.webp') for suffix in ('','-open')]
    assert all(f.size==(360,420) for f in frames)
    assert bbox(frames[0])==bbox(frames[1]),f'{color} door jumps'
    a,b=map(arr,frames)
    assert all(x[0,0,3]==x[-1,-1,3]==0 for x in (a,b)),f'{color} background is not transparent'
    dif=np.abs(a-b)
    assert max(dif[:40].mean(),dif[:,:70].mean(),dif[:,290:].mean())<1.5,f'{color} frame changes'
    assert dif[55:370,100:270].mean()>15,f'{color} leaf did not open'
strip=Image.open(art/'motion/envelope-opening.webp');assert strip.size==(1320,484)
frames=[strip.crop((440*i,0,440*(i+1),484)) for i in range(3)]
boxes=list(map(bbox,frames))
assert len({(x0,x1,y1) for x0,y0,x1,y1 in boxes})==1,boxes
assert boxes[0][1]>boxes[1][1]>boxes[2][1],boxes
for i,name in ((0,'prop-word.webp'),(2,'prop-word-open.webp')):
    static=Image.open(art/name);assert static.size==(440,484)
    assert np.abs(arr(static)-arr(frames[i])).mean()<1.2,f'{name} does not match motion cel'
assert np.abs(arr(frames[1])[425:473]-arr(frames[2])[425:473]).mean()<4,'front panel jumps when letter rises'
print('PASS: 3 fixed jambs, layered openings, 3 exact envelope anchors and matched stills')
