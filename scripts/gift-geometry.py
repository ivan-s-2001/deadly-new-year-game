"""Check actual trimmed visual assets against the end-of-reveal CSS model. No browser required."""
from PIL import Image
from pathlib import Path
from math import sin,cos,radians
P=Path(__file__).resolve().parents[1]/'public/art'
for col in ('blue','gold','red'):
 lid=Image.open(P/f'prop-box-{col}-lid.webp'); assert lid.mode=='RGBA'; ratio=lid.height/lid.width
 # W = 1 (relative to its independent animation cell). Include rotated rectangle bound, not just alpha.
 lidW=.72*(.68*cos(radians(30))+.68*ratio*sin(radians(30)))
 left=.04+.68/2+.46*.68-lidW/2
 right=.26+.26/2-.56*.26+.26*1.05/2
 gap=left-right; print(col,'minimum final clearance',round(gap*100,2),'% of cell width')
 assert gap>.02, 'Coin or frost touches lid at end of rise'
 for suffix in ('','-base','-lid','-open'):
  a=Image.open(P/f'prop-box-{col}{suffix}.webp');assert a.mode=='RGBA' and a.getchannel('A').getextrema()[0]==0
print('PASS: 3 paper gift sets, transparent materials, minimum 2% clearance and separate foreground content')
