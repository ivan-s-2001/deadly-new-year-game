"""Render a demonstration of the production gift choreography using actual game assets.
This is a sprite-layer visualization, not a capture of the browser. Output uses only own assets."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import math,sys
P=Path(__file__).resolve().parents[1]/'public/art';O=Path(sys.argv[1]);O.mkdir(parents=True,exist_ok=True)
W,H=960,540;bg=Image.open(P/'scene-boxes.webp').convert('RGBA').resize((W,H),Image.Resampling.LANCZOS);bg.alpha_composite(Image.new('RGBA',(W,H),(6,9,7,30)))
F='/usr/share/fonts/truetype/artifacts';f1=ImageFont.truetype(F+'/merriweather/Merriweather_700Bold.ttf',29);f2=ImageFont.truetype(F+'/inter/Inter_700Bold.ttf',17);f3=ImageFont.truetype(F+'/oswald/Oswald_700Bold.ttf',41)
A={n:Image.open(P/(n+'.webp')).convert('RGBA') for n in ['prop-coin','prop-frost',*[f'prop-box-{c}{s}' for c in ('blue','gold','red') for s in ('','-base','-lid')]]}
def t01(x):return max(0,min(1,x))
def ease(x):x=t01(x);return x*x*(3-2*x)
def mix(a,b,x):return tuple(v+(w-v)*x for v,w in zip(a,b))
def key(k,seq):
 if k<=seq[0][0]:return seq[0][1]
 for (a,x),(b,y) in zip(seq,seq[1:]):
  if k<=b:return mix(x,y,ease((k-a)/(b-a)))
 return seq[-1][1]
def place(im,sprite,cellx,bottom,cellw,cellh,left,bottom_p,width,tx=0,ty=0,angle=0,scale=1,opacity=1,clip=0):
 if opacity<.005:return
 a=A[sprite];w=cellw*width;h=w*a.height/a.width;X=cellx+left*cellw+w/2+tx*w;Y=bottom-bottom_p*cellh-h/2+ty*h
 a=a.resize((max(1,round(w*scale)),max(1,round(h*scale))),Image.Resampling.LANCZOS)
 if opacity<.999 or clip>0:
  al=a.getchannel('A').point(lambda p:round(p*opacity));d=ImageDraw.Draw(al);d.rectangle((0,round(a.height*(1-clip)),a.width,a.height),fill=0) if clip>0 else None;a.putalpha(al)
 if angle:a=a.rotate(-angle,Image.Resampling.BICUBIC,expand=True)
 im.alpha_composite(a,(round(X-a.width/2),round(Y-a.height/2)))
for j in range(120):
 t=j/24;im=bg.copy();d=ImageDraw.Draw(im);d.text((W/2,50),'КАМЕРА ХРАНЕНИЯ',font=f1,anchor='mm',fill='#f8e6bf',stroke_width=1,stroke_fill='#190e09');d.text((W/2,81),'Подарки открываются по очереди',font=f2,anchor='mm',fill='#e8cc94')
 for i,col in enumerate(('blue','gold','red')):
  cellx=[74,352,630][i];cw=270;ch=cw/1.55;bottom=423;local=t-(.9+i*.24)
  fade=ease((local-.31)/.18);lidp=t01((local-.32)/.70);content=t01((local-.83)/.63)
  place(im,'prop-box-'+col+'-base',cellx,bottom,cw,ch,.04,0,.68,opacity=fade)
  lx,ly,rot,sc,op=key(lidp,[(0,(0,0,0,1,0)),(.12,(.07,-.04,2,1,1)),(.38,(.20,-.13,7,.96,1)),(1,(.46,.10,30,.72,1))]);place(im,'prop-box-'+col+'-lid',cellx,bottom,cw,ch,.04,.43,.68,lx,ly,rot,sc,op)
  cx,cy,csc,cop,cl=key(content,[(0,(0,.40,.5,0,1)),(.20,(-.12,-.10,.83,1,.30)),(.65,(-.56,-.72,1.13,1,0)),(1,(-.56,-.61,1.05,1,0))]);place(im,'prop-coin' if i!=2 else 'prop-frost',cellx,bottom,cw,ch,.26,.37,.26,cx,cy,0,csc,cop,cl)
  place(im,'prop-box-'+col,cellx,bottom,cw,ch,.04,0,.68,opacity=1-fade)
  if local>1.38:
   a=ease((local-1.38)/.45);x=cellx+cw*.44;lay=Image.new('RGBA',(W,H));dd=ImageDraw.Draw(lay);dd.text((x,465),['+120','+240','0'][i],font=f3,fill='#f5cb78' if i!=2 else '#badfe8',anchor='mm');dd.text((x,508),['2 гостя','1 гость','0 гостей'][i],font=f2,fill='#fae9c2',anchor='mm');lay.putalpha(lay.getchannel('A').point(lambda v:round(a*v)));im.alpha_composite(lay)
 im.convert('RGB').save(O/f'{j:03}.png')
