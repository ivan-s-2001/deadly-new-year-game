"""Prepare aligned, independently authored Rybinsk prop cels.
Usage: python scripts/prepare-door-envelope.py DOOR_ATLAS ENVELOPE_ATLAS
The door jamb is the same raster in both states. The front paper panel is the
same raster in torn/open states. Both sets share fixed scale and foundation.
No external artwork and no change of game behavior.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
import numpy as np
import sys

ART = Path(__file__).resolve().parents[1] / 'public/art'

def clean(img):
    arr=np.array(img.convert('RGBA')); alpha=arr[:,:,3]
    labels,_=ndimage.label(alpha>100); counts=np.bincount(labels.ravel()); counts[0]=0
    if counts.max()<1000: raise ValueError('empty prop')
    main=labels==counts.argmax(); edge=ndimage.binary_dilation(main,iterations=1)
    arr[:,:,3]=np.where(edge,np.clip((alpha.astype(float)-32)*255/220,0,255),0).astype(np.uint8)
    interior=ndimage.binary_erosion(main,iterations=2)&(alpha>220)
    # Transparent-edge RGB from nearest actual paint rather than saturated
    # backdrop fringes. Fully opaque original wood/paper is untouched.
    ij=ndimage.distance_transform_edt(~interior,return_distances=False,return_indices=True)
    fringe=(arr[:,:,3]>0)&~interior&(alpha<240)
    arr[fringe,:3]=arr[ij[0][fringe],ij[1][fringe],:3]
    return Image.fromarray(arr)

def save(img,path):
    img.save(path,quality=92,method=6,alpha_quality=100)

def on_canvas(img,canvas,body_size,base_y):
    img=img.resize(body_size,Image.Resampling.LANCZOS)
    out=Image.new('RGBA',canvas)
    out.alpha_composite(img,((canvas[0]-img.width)//2,base_y-img.height))
    return out

def poly_mask(size,points,radius=1):
    m=Image.new('L',size);ImageDraw.Draw(m).polygon(points,fill=255)
    return m.filter(ImageFilter.GaussianBlur(radius)) if radius else m

def doors(src):
    sheet=Image.open(src).convert('RGBA');assert sheet.size==(1536,1024)
    for i,color in enumerate(('blue','red','green')):
        left=138-45*i+512*i
        closed=clean(sheet.crop((left-2,12,left+328,490)))
        opening=clean(sheet.crop((left-2,12+513,left+328,490+513)))
        # Door leaf and its dark aperture are the moving interior. Never
        # regenerate or move the solid lintel and jamb from frame to frame.
        moving=poly_mask(closed.size,[(50,48),(280,48),(280,472),(50,472)],1.2)
        opened=Image.composite(opening,closed,moving)
        for state,img in (('',closed),('-open',opened)):
            frame=on_canvas(img,(360,420),(276,400),413)
            save(frame,ART/f'prop-door-{color}{state}.webp')
    # Generic intro artwork is the exact same authored blue doorway.
    save(Image.open(ART/'prop-door-blue.webp'),ART/'prop-door.webp')

def envelope(src):
    sheet=Image.open(src).convert('RGBA');assert sheet.size==(2172,724)
    # All three positions share the envelope base rectangle (approximately
    # 652×391) with the flap and emerging letter occupying added headroom.
    positions=((31,676),(36,676),(41,677))
    cels=[]
    for i,(left,bottom) in enumerate(positions):
        x=i*724+left-2
        im=clean(sheet.crop((x,bottom-654,x+656,bottom+2)))
        cels.append(im)
    # The envelope's physical front panel (the area in front of the letter)
    # and broken wax seal literally stay in place when the sheet rises.
    panel=poly_mask(cels[1].size,[(3,262),(328,450),(653,262),(653,651),(3,651)],1.5)
    # Include the two halves of the seal above the diagonal front seam.
    seal=Image.new('L',cels[1].size);ImageDraw.Draw(seal).ellipse((254,409,399,555),fill=255)
    panel=Image.fromarray(np.maximum(np.array(panel),np.array(seal.filter(ImageFilter.GaussianBlur(1.2)))))
    cels[2]=Image.composite(cels[1],cels[2],panel)
    frames=[on_canvas(c,(440,484),(428,428),474) for c in cels]
    strip=Image.new('RGBA',(1320,484))
    for i,frame in enumerate(frames):strip.alpha_composite(frame,(440*i,0))
    save(strip,ART/'motion/envelope-opening.webp')
    save(frames[0],ART/'prop-word.webp');save(frames[2],ART/'prop-word-open.webp')
    # prop-letter-open is also used in a separate ordering room. Its distinct
    # illustration is intentional, not a phase of this envelope.

if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit(__doc__)
    doors(sys.argv[1]);envelope(sys.argv[2])
