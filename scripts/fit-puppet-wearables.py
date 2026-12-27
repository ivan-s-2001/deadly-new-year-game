"""Art-directed tailoring of the original sewn accessories, not recolouring.
Each native body has a different skull/neck section. Preserve the painted
texture but adapt brim curvature, crown taper, side pads and scarf collar.
The fit transforms operate on premultiplied RGBA to avoid cutout fringes.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage
import numpy as np
ART=Path(__file__).resolve().parents[1]/'public/art'
# Flame, cushion, triangle, square, drooping ears, round, pear, clover.
# upper width, lower width, wrap curvature, scarf collar width, tail width,
# tail lean (fraction of source width), pad roundness.
SHAPES=[(.65,.94,.045,.71,.83,.09,.82),(.91,.97,.014,.96,.96,.06,.94),(.69,.90,.04,.74,.87,.10,.9),(.98,.98,-.024,.99,.97,.03,.98),(.82,.94,.02,.78,.85,.08,.91),(.86,.95,.021,.88,.86,.04,.92),(.80,.93,.027,.79,.87,.07,.87),(.92,.97,.008,.92,.93,.08,.94)]

def source(name):return Image.open(ART/(name+'.webp')).convert('RGBA')
def save(img,name):img.save(ART/(name+'.webp'),quality=92,method=4,alpha_quality=100)

def warp(img,mode,fit):
 a=np.asarray(img).astype(float)/255;h,w=a.shape[:2];yy,xx=np.mgrid[0:h,0:w];x=(xx+.5)/w-.5;y=(yy+.5)/h
 top,brim,curve,collar,tails,lean,pad=fit
 edge=(np.abs(x)*2)**2
 if mode=='hat':
  # Crown tapers to fit the distinct skull, brim edge arcs along the head.
  width=top+(brim-top)*np.clip(y/.72,0,1)
  sy=y+curve*edge*np.clip((y-.42)/.58,0,1)
  sx=x/width
 elif mode=='band':
  # A flatter arch for the square head, higher arch on pointed skulls.
  width=brim;sy=y+(curve-.015)*edge*.85;sx=x/width
 elif mode=='scarf':
  # Collar width and lower tails are independent; only the tails lean. This
  # keeps the actual wrap centred at the throat, unlike shifting an entire PNG.
  p=np.clip((y-.26)/.45,0,1);width=collar+(tails-collar)*p
  sx=(x-lean*p*p)/width;sy=y+(curve*.65)*edge*(1-p)
 elif mode=='bow':
  # Narrow wings on skinny necks; broad square/broad body gets more horizontal
  # ribbon shoulder. Core knot is unchanged; warp only away from the centre.
  width=.76+.24*collar;sx=x/width;sy=y-curve*.8*edge*np.sin(np.pi*y)
 elif mode=='pad':
  width=pad+(1-pad)*np.sin(np.pi*y);sx=x/width;sy=y+(curve*.8)*edge
 else:raise ValueError(mode)
 premul=a.copy();premul[:,:,:3]*=premul[:,:,3:4];coords=np.array([sy*h-.5,(sx+.5)*w-.5])
 out=np.stack([ndimage.map_coordinates(premul[:,:,k],coords,order=1,mode='constant',cval=0) for k in range(4)],axis=2)
 out[:,:,:3]=np.divide(out[:,:,:3],out[:,:,3:4],out=np.zeros_like(out[:,:,:3]),where=out[:,:,3:4]>1e-5)
 return Image.fromarray(np.uint8(np.clip(out*255+.5,0,255)))

def split_scarf(img):
 # The original rear woven arc is separated along the visible knitted seam.
 # Front retains the crossed knot and tails; the rear arc lies underneath the
 # neck, allowing the actual body to occupy the collar opening.
 w,h=img.size;m=Image.new('L',(w,h));d=ImageDraw.Draw(m)
 d.polygon([(30,0),(w-30,0),(w-18,24),(w-25,46),(int(.70*w),54),(int(.48*w),40),(int(.25*w),52),(22,49)],fill=255)
 m=m.filter(ImageFilter.GaussianBlur(2));a=np.array(img);mask=np.asarray(m)/255.;back=a.copy();front=a.copy();back[:,:,3]=(a[:,:,3]*mask).astype(np.uint8);front[:,:,3]=(a[:,:,3]*(1-mask)).astype(np.uint8)
 return Image.fromarray(back),Image.fromarray(front)

def main():
 for id,shape in enumerate(SHAPES,1):
  suffix=f'-body-{id:02}'
  for item in ('wearable-01','wearable-03','wearable-04','wearable-02-cap'):
   save(warp(source(item),'hat',shape),item+suffix)
  save(warp(source('wearable-08-band'),'band',shape),'wearable-08-band'+suffix)
  for item in ('wearable-08-left','wearable-08-right','wearable-02-left','wearable-02-right'):
   save(warp(source(item),'pad',shape),item+suffix)
  save(warp(source('wearable-05'),'bow',shape),'wearable-05'+suffix)
  scarf=warp(source('wearable-06'),'scarf',shape);back,front=split_scarf(scarf);save(back,'wearable-06-back'+suffix);save(front,'wearable-06-front'+suffix)
 # Original right and left metal frames on separate eyes; adjustable bridge.
 glasses=source('wearable-07')
 for name,box in {'left':(0,0,146,123),'right':(174,0,320,123),'bridge':(132,36,188,79)}.items():save(glasses.crop(box),'wearable-07-'+name)
if __name__=='__main__':main()
