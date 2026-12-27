"""One-time mechanical atlas splitting for the original generated room art.

The scene plates and playable objects are independent. This script never
draws new artwork; it crops, cleans alpha and resamples generated PNGs.
"""
from pathlib import Path
from PIL import Image, ImageOps
import numpy as np
from scipy import ndimage
import sys
root=Path(__file__).parent.parent
out=root/'public/art'
source=Path(sys.argv[1]) if len(sys.argv)>1 else root.parent/'generated_images'
ATLAS={
 'exec-6f7ed643-9a53-4948-bd9f-f1513521da09.png':['boxes','risk','order','signal'],
 'exec-2addf475-29b8-4cb3-a6e3-0bc1d223e2cc.png':['memory','word','dial','bluff'],
 'exec-6c6eb960-c93e-48f3-a12f-cc1194782375.png':['auction','receipt','logic','unique'],
 'exec-69ef072f-471e-409c-ad8c-69e044f62a9a.png':['estimate','sequence','route',None],
}
PROPS={
 'exec-1547e316-7df9-4dd4-9b48-353b1e23a77d.png':['boiler','room-radio','room-dial','room-worktable'],
 'exec-db7fc085-aaac-4ab2-8563-1d82791eaa87.png':['room-tree','room-book','room-register','room-clock'],
 'exec-558b7088-e469-4a9a-8156-3e36d85d950b.png':['room-gavel','room-mask','room-lock','room-key'],
}
def quadrants(im, margin=3):
 w,h=im.size
 for i in range(4):
  col,row=i%2,i//2
  x0=0 if col==0 else w//2+margin; x1=w//2-margin if col==0 else w
  y0=0 if row==0 else h//2+margin; y1=h//2-margin if row==0 else h
  yield im.crop((x0,y0,x1,y1))
def largest_regions(mask,min_area=300):
 L,n=ndimage.label(mask)
 stats=np.bincount(L.ravel()); keep=np.flatnonzero(stats>=min_area)
 keep=keep[keep!=0]
 return np.isin(L,keep),L,keep,stats

def clean_sprite(im,name):
 a=np.array(im.convert('RGBA'))
 rgb=a[:,:,:3].astype(float)
 if np.min(a[:,:,3])>30:
  # Incorrectly flattened white atlas: remove neutral near-white
  # connected background without erasing amber display areas.
  lo,hi=np.min(rgb,axis=2),np.max(rgb,axis=2)
  sat=hi-lo
  candidate=(lo>=180)&(sat<=38)
  border=np.zeros(candidate.shape,dtype=bool);border[[0,-1],:]=1;border[:,[0,-1]]=1
  bg=ndimage.binary_propagation(border&candidate,mask=candidate)
  # Enclosed white holes (under telephone handle / table legs).
  bg|=(lo>=229)&(sat<20)
  mask,_,_,_=largest_regions(~bg,500)
  mask=ndimage.binary_fill_holes(mask)&~((lo>=229)&(sat<20))
  # Remove pale lone pixels around cutout; antialias actual contour.
  alpha=np.clip(ndimage.gaussian_filter(mask.astype(float),.5)*255,0,255)
  alpha[alpha<8]=0;alpha[alpha>246]=255
  factor=alpha[:,:,None]/255
  edge=(alpha>0)&(alpha<255)
  rgb[edge]=np.clip((rgb[edge]-(1-factor[edge])*255)/np.maximum(factor[edge],.15),0,255)
  a[:,:,:3]=rgb.astype('uint8');a[:,:,3]=alpha.astype('uint8')
 else:
  # Genuine alpha atlas: reject seam/noise islands, preserving soft edges.
  core=a[:,:,3]>55
  mask,_,_,_=largest_regions(core,300)
  region=ndimage.binary_dilation(mask,iterations=2)
  a[:,:,3]=np.where(region,a[:,:,3],0)
  a[:,:,3][a[:,:,3]<9]=0
 im=Image.fromarray(a,'RGBA')
 box=im.getbbox(); assert box, name
 im=im.crop(box)
 return ImageOps.expand(im,border=6,fill=(0,0,0,0))

def save_prop(im,name):
 im.save(out/f'prop-{name}.webp','WEBP',quality=91,method=6)
 print(name,im.size)

for file,names in ATLAS.items():
 for im,name in zip(quadrants(Image.open(source/file)),names):
  if name: im.convert('RGB').resize((1600,900),Image.Resampling.LANCZOS).save(out/f'scene-{name}.webp','WEBP',quality=86,method=6)
for file,names in PROPS.items():
 for im,name in zip(quadrants(Image.open(source/file)),names):
  piece=clean_sprite(im,name);save_prop(piece,name)
  if name=='room-worktable':
   # Common tabletop layer for the wider boards – same painted object.
   crop=piece.crop((0,0,piece.width,int(piece.height*.31)))
   save_prop(crop,'room-shelf')
  if name=='room-gavel':
   a=np.array(piece);regions,L,keep,stats=largest_regions(a[:,:,3]>80,1000)
   largest=sorted(keep,key=lambda x:stats[x],reverse=True)[:2]
   if len(largest)==2:
    parts=[]
    for lab in largest:
     part=a.copy();part[:,:,3]=np.where(ndimage.binary_dilation(L==lab,iterations=2),a[:,:,3],0)
     pim=Image.fromarray(part)
     box=pim.getbbox();parts.append((box,pim.crop(box)))
    parts.sort(key=lambda t:t[0][1])
    save_prop(ImageOps.expand(parts[0][1],border=6,fill=0),'room-gavel-hammer')
    save_prop(ImageOps.expand(parts[1][1],border=6,fill=0),'room-gavel-block')
# Twelve actual ornaments match the authoritative ornamentNames order.
om=Image.open(source/'exec-bba612ed-8ca0-4204-b841-c2f2cd8fce33.png')
for i in range(12):
 col,row=i%4,i//4;w,h=om.size
 x0=int(col*w/4)+(2 if col else 0);y0=int(row*h/3)+(2 if row else 0)
 x1=int((col+1)*w/4)-(2 if col<3 else 0);y1=int((row+1)*h/3)-(2 if row<2 else 0)
 piece=clean_sprite(om.crop((x0,y0,x1,y1)),f'ornament-{i+1:02}')
 # Remove disconnected neighboring-row arcs left by atlas packing.
 a=np.array(piece); labels,n=ndimage.label(a[:,:,3]>55); counts=np.bincount(labels.ravel()); counts[0]=0
 main=labels==counts.argmax(); region=ndimage.binary_dilation(main,iterations=3)
 a[:,:,3]=np.where(region,a[:,:,3],0); piece=Image.fromarray(a,'RGBA'); piece=ImageOps.expand(piece.crop(piece.getbbox()),border=6,fill=0)
 piece.save(out/f'ornament-{i+1:02}.webp','WEBP',quality=90,method=6)
# New closed forms come from the same exact base/lid, no separate generated
# closed object with inconsistent perspective or ribbon.
boxes=Image.open(source/'exec-9f814c88-d335-47d6-967c-b451149b85cf.png')
w,h=boxes.size
for i,color in enumerate(['blue','gold','red']):
 def cell(row):
  x0=int(i*w/3)+(2 if i else 0);x1=int((i+1)*w/3)-(2 if i<2 else 0)
  y0=int(row*h/2)+(2 if row else 0);y1=int((row+1)*h/2)-(2 if row<1 else 0)
  # Bottom of the base crosses the exact grid split slightly.
  if row==0:y1=min(h//2+12,h)
  return clean_sprite(boxes.crop((x0,y0,x1,y1)),f'box-{color}-{row}')
 base=cell(0);lid=cell(1)
 B=base.resize((448,round(base.height*448/base.width)),Image.Resampling.LANCZOS)
 L=lid.resize((478,round(lid.height*478/lid.width)),Image.Resampling.LANCZOS)
 # Front lip occurs at 43% of base height; lid bottom sits exactly on it.
 canvas=(520,620);b=Image.new('RGBA',canvas);l=Image.new('RGBA',canvas)
 by=canvas[1]-B.height-6;ly=by+round(B.height*.43)-L.height
 b.alpha_composite(B,((canvas[0]-B.width)//2,by))
 l.alpha_composite(L,((canvas[0]-L.width)//2,max(4,ly)))
 closed=Image.alpha_composite(b,l)
 # Runtime retains a stable shared canvas for all states; the open-preview
 # pose uses the same pieces, displaced to show their joining surfaces.
 opened=b.copy();lift=L.resize((350,round(L.height*350/L.width)),Image.Resampling.LANCZOS)
 opened.alpha_composite(lift,(170,4))
 for suffix,img in [('-base',b),('-lid',l),('',closed),('-open',opened)]:
  img.save(out/f'prop-box-{color}{suffix}.webp','WEBP',quality=90,method=6)
 display=ImageOps.expand(closed.crop(closed.getbbox()),border=8,fill=0)
 display.save(out/f'prop-box-{color}-display.webp','WEBP',quality=92,method=6)
# The gavel's three discrete poses are assembled from the independently
# generated hammer and block, pivoting on the same handle endpoint.
if (out/'prop-room-gavel-hammer.webp').exists():
 hammer=Image.open(out/'prop-room-gavel-hammer.webp').convert('RGBA')
 block=Image.open(out/'prop-room-gavel-block.webp').convert('RGBA')
 W,H=560,400
 hammer=hammer.resize((385,round(hammer.height*385/hammer.width)),Image.Resampling.LANCZOS)
 block=block.resize((190,round(block.height*190/block.width)),Image.Resampling.LANCZOS)
 sheet=Image.new('RGBA',(3*W,H))
 for i,angle in enumerate([-13,20,10]):
  f=Image.new('RGBA',(W,H));f.alpha_composite(block,(118,270))
  hm=Image.new('RGBA',(W,H));hm.alpha_composite(hammer,(135,62))
  hm=hm.rotate(angle,resample=Image.Resampling.BICUBIC,center=(502,250))
  f=Image.alpha_composite(f,hm);sheet.alpha_composite(f,(i*W,0))
 sheet.save(out/'motion/gavel-strike.webp','WEBP',quality=90,method=6)
