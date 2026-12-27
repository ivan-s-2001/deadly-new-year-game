"""Validate shared sprite pivots and alpha coverage before live browser geometry.
The actual content/lid clearance, using transformed opaque pixels (not the
transparent common canvas rectangle), is tested in browser-test.py.
"""
from PIL import Image, ImageChops
from pathlib import Path
P=Path(__file__).resolve().parents[1]/'public/art'
for col in ('blue','gold','red'):
    sprites=[Image.open(P/f'prop-box-{col}{suffix}.webp') for suffix in ('','-base','-lid','-open')]
    assert all(im.mode=='RGBA' and im.getchannel('A').getextrema()[0]==0 for im in sprites)
    assert len({im.size for im in sprites})==1, (col,'common pivot canvas lost')
    closed,base,lid,opened=[im.getchannel('A').point(lambda a:255 if a>100 else 0) for im in sprites]
    union=ImageChops.lighter(base,lid)
    both=ImageChops.multiply(closed,union).histogram()[255]
    assert both/closed.histogram()[255]>.99 and both/union.histogram()[255]>.99,(col,'closed seam or spill')
    assert all(mask.histogram()[255]>15000 for mask in (base,lid,opened)),(col,'empty component')
    assert abs(base.getbbox()[3]-opened.getbbox()[3])<=2,(col,'base moved on opening')
    print(col,'shared canvas',sprites[0].size,'closed pose alpha reconstructed',round(100*both/closed.histogram()[255],3),'%')
print('PASS: all three gift pivots, opaque seams, separate transparent base/lid, stable bottom')
