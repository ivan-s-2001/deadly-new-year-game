#!/usr/bin/env python3
"""Extract coordinate-registered warm light layers, without moving any pixels.

Usage: python scripts/prepare-city-glow.py krestovaya.png red-square.png
Source originals are generated matte paintings, not reference photographs.
"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]/'public/art'
# Local light-only regions on the original 1672 x 941 canvas. Avoid global
# thresholding which would light snow, building stone and shop sign paint.
ROIS={
 'krestovaya': [(520,100,1470,285),(765,290,1215,453),(830,440,1160,655),(515,145,625,274),(1268,150,1370,278),(770,335,845,431),(1130,345,1215,435),(860,435,926,503),(1107,435,1170,521),(900,495,932,560),(1090,505,1130,560)],
 'red-square': [(305,335,1250,382),(680,373,862,431),(635,528,875,586),(350,540,545,604),(922,536,1067,589),(22,367,98,471),(190,479,253,541),(295,533,337,573),(1270,542,1337,586),(1473,494,1514,542),(1640,360,1672,435)],
}
for name,source in zip(ROIS,sys.argv[1:]):
 im=Image.open(source).convert('RGB'); assert im.size==(1672,941), im.size
 arr=np.asarray(im,dtype=np.float32)
 roi=Image.new('L',im.size); d=ImageDraw.Draw(roi)
 for bounds in ROIS[name]: d.rectangle(bounds,fill=255)
 r,g,b=arr.transpose(2,0,1)
 strength=np.clip((r-208)/47,0,1)*np.clip((g-135)/100,0,1)*np.clip((r-b-38)/85,0,1)*(np.asarray(roi)/255.)
 peak=Image.fromarray(np.uint8(strength*190))
 halo=peak.filter(ImageFilter.GaussianBlur(radius=6))
 alpha=np.uint8(np.clip(np.asarray(peak,dtype=float)*.77+np.asarray(halo,dtype=float)*.82,0,210))
 # Warm additive screen glow, using source color so physically placed lights pulse.
 rgb=np.dstack((np.maximum(r,225),np.maximum(g,160),np.maximum(b,80))).astype('uint8')
 rgba=Image.fromarray(np.dstack((rgb,alpha)),'RGBA')
 im.save(ROOT/f'scene-location-{name}.webp',quality=91,method=6)
 rgba.save(ROOT/f'location-fx-{name}-glow.webp',lossless=True,method=6)
 print(name, 'size',im.size, 'nonzero alpha',int((alpha>0).sum()), 'max',int(alpha.max()))
