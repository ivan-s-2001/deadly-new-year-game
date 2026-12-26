#!/usr/bin/env python3
"""Original motion-graphics game trailer; no commercial music or footage."""
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from pathlib import Path
import math,random,subprocess,sys,bisect
import numpy as np
ROOT=Path(__file__).resolve().parent; ART=ROOT.parent/'public/art'; OUT=ROOT.parent/'DeadlyNewYear-2027-trailer.mp4'
W,H,FPS=1280,720,24
F=ROOT/'fonts'; FONT={'serif':F/'merriweather/Merriweather_700Bold.ttf','sans':F/'inter/Inter_700Bold.ttf','cond':F/'oswald/Oswald_700Bold.ttf'}
COL={'paper':'#fae4b7','gold':'#eec982','red':'#b82f2c','ink':'#302218','muted':'#bab9a6','ice':'#c6e7ef'}
FONT_CACHE={}; A={}; B={}
def f(face,size):
 size=max(1,int(size));key=(face,size)
 if key not in FONT_CACHE:FONT_CACHE[key]=ImageFont.truetype(str(FONT[face]),size)
 return FONT_CACHE[key]
def asset(n):
 if n not in A:A[n]=Image.open(ART/(n+'.webp')).convert('RGBA')
 return A[n]
def back(n):
 if n not in B:
  p=ROOT/(n+'.webp') if n in ('exterior','table') else ART/('scene-'+n+'.webp');B[n]=Image.open(p).convert('RGB').resize((W+128,H+72),Image.Resampling.LANCZOS)
 return B[n]
def clamp(x):return max(0,min(1,x))
def smooth(x):x=clamp(x);return x*x*(3-2*x)
def fade(t,d=.35):return smooth(t/d)
def put(im,n,x,y,w,h,ang=0,alpha=1,stretch=False):
 if alpha<.01:return
 a=asset(n);a=a.resize((max(1,int(w)),max(1,int(h))),Image.Resampling.BICUBIC) if stretch else a.resize((max(1,int(a.width*min(w/a.width,h/a.height))),max(1,int(a.height*min(w/a.width,h/a.height)))),Image.Resampling.BICUBIC)
 if ang:a=a.rotate(-ang,Image.Resampling.BICUBIC,expand=True)
 if alpha<.99:a.putalpha(a.getchannel('A').point(lambda k:int(k*alpha)))
 im.alpha_composite(a,(int(x-a.width/2),int(y-a.height/2)))
def text(im,x,y,s,size=40,face='serif',color=None,anchor='mm',shadow=True,alpha=1):
 if alpha<.015:return
 ft=f(face,size);c=color or COL['paper'];layer=im
 if alpha<.99:layer=Image.new('RGBA',(W,H))
 d=ImageDraw.Draw(layer)
 if shadow:d.text((x+1,y+3),s,font=ft,fill='#070c0a',anchor=anchor,stroke_width=1,stroke_fill='#080d0a')
 d.text((x,y),s,font=ft,fill=c,anchor=anchor)
 if layer is not im:layer.putalpha(layer.getchannel('A').point(lambda p:int(p*alpha)));im.alpha_composite(layer)
# Dark lens-shaped central lighting, physical backgrounds preserved.
YY,XX=np.mgrid[0:H,0:W];rad=np.sqrt(((XX-W/2)/(W*.73))**2+((YY-H/2)/(H*.72))**2); vignette=np.clip((rad-.40)*70,0,65).astype('uint8');v=Image.new('RGBA',(W,H),(0,0,0,0));v.putalpha(Image.fromarray(vignette));
def bg(name,p,dark=0,pan=0):
 a=back(name);zoom=1+.025*smooth(p);ww,hh=int(W/zoom),int(H/zoom);cx=int(a.width/2+pan*(p-.5));cy=a.height//2;im=a.crop((cx-ww//2,cy-hh//2,cx+ww//2,cy+hh//2)).resize((W,H),Image.Resampling.BICUBIC).convert('RGBA');im.alpha_composite(v)
 if dark:im.alpha_composite(Image.new('RGBA',(W,H),(5,9,7,dark)))
 return im
R=random.Random(310126);snow=[(R.random()*W,R.random()*H,R.uniform(14,86),R.uniform(15,100),R.uniform(.6,2.4)) for i in range(125)]
def snowfall(im,t,heavy=False):
 layer=Image.new('RGBA',(W,H));d=ImageDraw.Draw(layer)
 for x,y,vx,vy,r in snow:
  a=(x+vx*t)%W;b=(y+vy*t)%H;k=r*(1.3 if heavy else .65);d.line((a-k*3,b-k,a+k,b+k),fill=(209,228,238,int(85+24*r)),width=max(1,int(k)))
 im.alpha_composite(layer)
def meta(im,num,name,t):
 text(im,53,43,f'КОМНАТА {num:02d} / 12',23,'cond',COL['gold'],anchor='lm',alpha=fade(t,.18));text(im,53,77,name.upper(),18,'sans',COL['paper'],anchor='lm',alpha=fade(t,.18))
def headline(im,title,sub,t,y=150):
 text(im,W/2,y+7*(1-fade(t)),title,50,'serif',alpha=fade(t,.20));text(im,W/2,y+53,sub,24,'sans',COL['gold'],alpha=fade(t-.22,.25))
def slip(im,label,x,y,w=540,h=70,angle=0,alpha=1,i=0):
 put(im,'ui-slip-ivory' if i%2==0 else 'ui-slip-warm',x,y,w,h,angle,alpha,True);text(im,x,y,label,min(30,h*.40),'sans',COL['ink'],shadow=False,alpha=alpha)
def avatars(im,t,score=False,y=567):
 for i in range(5):
  e=smooth((t-i*.075)/.42);x=215+i*213;hop=math.sin(e*math.pi)*15;mood='happy' if score and i in (0,2,4) else 'sad' if score else 'calm';put(im,f'avatar-{i+1:02d}-{mood}',x,y+40*(1-e)-hop,154,165,(-1)**i*(1-e)*5,e)
  put(im,'ui-slip-ivory',x,y+91,125,29,(-1)**i*.5,e,True);text(im,x,y+91,'ГОСТЬ '+str(i+1),14,'sans',COL['ink'],shadow=False,alpha=e)
def box_props(im,t):
 for i,col in enumerate(('blue','gold','red')):
  x=315+i*330;local=t-i*.16;opened=smooth((local-.22)/.48);rise=smooth((local-.58)/.44);scr=fade(local-1.10,.28)
  if opened<1:put(im,'prop-box-'+col,x,405,218,162,alpha=1-opened)
  if opened>0:
   put(im,'prop-box-'+col+'-base',x-11,414,218,152,alpha=opened)
   put(im,'prop-box-'+col+'-lid',x+3+100*opened,335-32*opened,218-42*opened,140-35*opened,28*opened,opened)
   if rise>0:put(im,'prop-coin' if i!=2 else 'prop-frost',x-48*rise,375-106*rise,82,82,alpha=rise)
  text(im,x,534,['+120','+240','0'][i],58,'cond',COL['ice'] if i==2 else COL['gold'],alpha=scr)
# Actual project backgrounds and prop art; titles are a trailer concept, not live footage.
SHOTS=[('exterior',3.6),('table',3.0),('lobby',3.0),('phones',2.65),('quiz',2.4),('memory',2.05),('boxes',2.50),('risk',2.0),('freeze',.95),('order',2.0),('word',2.0),('bluff',2.30),('logic',2.0),('signal',2.1),('auction',2.1),('unique',2.0),('estimate',2.0),('sequence',2.0),('final',4.1),('title',4.5)]
ENDS=np.cumsum([d for _,d in SHOTS]); STARTS=[0]+list(ENDS[:-1]); DURATION=float(ENDS[-1]);
ROOM={'memory':(1,'Ёлочная кладовая'),'boxes':(2,'Камера хранения'),'risk':(3,'Старая котельная'),'order':(4,'Кухонный переполох'),'word':(5,'Телеграмма Деду Морозу'),'bluff':(6,'Комната странных слов'),'logic':(7,'Номер с загадкой'),'signal':(8,'Радиорубка'),'auction':(9,'Ночной аукцион'),'unique':(10,'Тихий коридор'),'estimate':(11,'Подсобка Деда Мороза'),'sequence':(12,'Комната головоломок')}
def frame(t):
 i=min(len(SHOTS)-1,bisect.bisect_right(ENDS,t));name,d=SHOTS[i];q=t-STARTS[i];p=q/d;k=fade(q,.28);im=bg('lobby' if name in ('title','phones') else 'risk' if name=='freeze' else name,p, dark=35 if name in ROOM else (18 if name in ('lobby','quiz','final','title') else 0),pan=30 if i%2 else -28)
 if name in ROOM:meta(im,*ROOM[name],q)
 if name=='exterior':
  snowfall(im,t,True);text(im,640,86,'31 ДЕКАБРЯ 2026',34,'cond',COL['paper'],alpha=fade(q-.35,.55));text(im,640,136,'ГДЕ-ТО В РОССИИ',22,'sans',COL['ice'],alpha=fade(q-.85,.55));text(im,640,655,'Пансионат «Метель»',38,'serif',alpha=fade(q-1.65,.55))
 elif name=='table':
  text(im,640,104,'ОЛИВЬЕ ХВАТИТ ВСЕМ.',48,'serif',alpha=fade(q,.3));text(im,640,177,'ТЕПЛА — НЕ ВСЕМ.',64,'cond','#f16858',alpha=fade(q-1.0,.22));
 elif name=='lobby':
  text(im,640,146,'ПЯТЬ ГОСТЕЙ',86,'cond',alpha=k);text(im,640,252,'Один победитель.',42,'serif',COL['gold'],alpha=fade(q-.75,.45));avatars(im,q,y=477);text(im,640,650,'Праздновать будут все. Выиграет один.',24,'sans',COL['paper'],alpha=fade(q-1.15,.35))
 elif name=='phones':
  text(im,640,100,'ТЕЛЕВИЗОР — ОБЩАЯ СЦЕНА',45,'serif',alpha=k);text(im,640,157,'ТЕЛЕФОНЫ — ВАШИ ПУЛЬТЫ',29,'cond',COL['gold'],alpha=fade(q-.4,.3));d0=ImageDraw.Draw(im);d0.rounded_rectangle((371,210,909,514),radius=15,fill='#0e1513',outline='#725332',width=5);d0.rectangle((387,226,893,497),fill='#203827');text(im,640,263,'ВХОД В ПАНСИОНАТ',26,'cond',COL['gold']);text(im,640,307,'Гостей: 5 / 8',24,'sans');
  for j in range(5):put(im,f'avatar-{j+1:02d}-calm',440+j*97,408,80,105)
  for j in range(2):
   e=fade(q-.18-j*.20,.4);x=255 if j==0 else 1025;y=421+120*(1-e);lay=Image.new('RGBA',(W,H));d=ImageDraw.Draw(lay);d.rounded_rectangle((x-99,y-153,x+99,y+153),radius=26,fill='#080c0a',outline='#b39a69',width=3);d.rounded_rectangle((x-91,y-145,x+91,y+145),radius=19,fill='#233b30');d.rounded_rectangle((x-29,y-141,x+29,y-132),radius=5,fill='#090c0a');text(lay,x,y-109,'Ваш пульт',16,'sans');put(lay,f'avatar-{j+1:02d}-thinking',x,y-56,60,78);text(lay,x,y-6,'Ваш ответ',16,'sans');
   for z in range(3):d.rounded_rectangle((x-71,y+20+z*37,x+71,y+50+z*37),radius=5,fill='#e8d5a5' if z!=1 else '#ba9b57');text(lay,x,y+35+z*37,['Вариант А','Вариант Б','Вариант В'][z],13,'sans',COL['ink'],shadow=False)
   lay.putalpha(lay.getchannel('A').point(lambda a:int(a*e)));im.alpha_composite(lay)
  text(im,640,634,'ОДНА СЕТЬ. НИКАКИХ ОТДЕЛЬНЫХ ПРИЛОЖЕНИЙ.',23,'cond',COL['paper'],alpha=fade(q-.5,.25))
 elif name=='quiz':
  text(im,57,51,'ПРОВЕРКА У КОНСЬЕРЖА',24,'cond',COL['gold'],anchor='lm');text(im,640,126,'Что обычно доедают 1 января?',43,'serif');put(im,'prop-clock',1115,150,95,120);text(im,1115,154,str(max(1,14-int(q*6))),28,'cond',COL['ink'],shadow=False)
  for n,s in enumerate(['А. Оливье','Б. Совесть','В. Запас терпения','Г. Всё вышеперечисленное']):
   e=fade(q-n*.12,.34);slip(im,s,640-70*(1-e),220+n*76,775,65,(-1)**n*.65,e,n)
  if q>1.40:put(im,'ui-check',1020,220,75,75,-12,fade(q-1.40,.22));text(im,640,598,'ОТВЕЧАЙ. ПОКА ЕЩЁ ТЕПЛО.',30,'cond',COL['gold'],alpha=fade(q-.8,.25))
 elif name=='memory':
  headline(im,'ЗАПОМНИ УКРАШЕНИЯ','Они исчезнут. Как зарплата в декабре.',q,145);put(im,'prop-tree',640,444,405,410,alpha=k)
  for j,(x,y) in enumerate([(610,305),(690,373),(555,430),(703,505)]):
   e=fade(q-j*.09,.3)*(1-fade(q-1.42,.25) if j==2 else 1);put(im,f'ornament-{[1,2,7,9][j]:02d}',x,y,111,118,math.sin(q*5+j)*5,e)
  if q>1.52: text(im,1015,443,'?',116,'cond',COL['gold'],alpha=fade(q-1.52,.23))
 elif name=='boxes':
  headline(im,'ПОДАРКИ БЕСПЛАТНЫЕ','Но дружба иногда дорого обходится.',q,145);box_props(im,q)
 elif name=='risk':
  headline(im,'КОТЁЛ НЕ РЕЗИНОВЫЙ','Возьми тепло. Не жадничай.',q,140);put(im,'prop-thermal-dial',470,400,310,310);a=math.radians(-105+210*smooth((q-.2)/1.2));d=ImageDraw.Draw(im);d.line((470,390,470+83*math.sin(a),390-83*math.cos(a)),fill='#b42822',width=9);d.ellipse((461,381,479,399),fill='#aa8247');text(im,470,455,f'{int(12*smooth(q/1.2))} / 10',40,'cond',COL['ink'],shadow=False)
  for j in range(3):put(im,'prop-coin',833,518-j*61,107,105,6*(-1)**j,fade(q-j*.12,.3))
  if q>1.08:text(im,890,380,'ПЕРЕГРУЗКА!',38,'cond','#f76858',alpha=fade(q-1.08,.22))
 elif name=='freeze':
  im=bg('risk',p, dark=65);im.alpha_composite(Image.new('RGBA',(W,H),(15,39,62,70)));snowfall(im,t,True);put(im,'avatar-03-sad',640,411,370,430,ang=-3,alpha=1);put(im,'prop-frost',870,280,185,185,10+p*10);text(im,640,105,'ПОДМОРОЗИЛО!',100,'cond','#c8e7f2',alpha=fade(q,.10));text(im,640,655,'Но из игры не выгоняем.',30,'sans',COL['paper'],alpha=fade(q-.17,.13))
 elif name=='order':
  headline(im,'НАВЕДИ ПОРЯДОК','Хотя бы здесь.',q,145)
  for j,s in enumerate(['ПЕРВЫЙ','ВТОРОЙ','ТРЕТИЙ','ЧЕТВЁРТЫЙ']):
   e=fade(q-j*.095,.34);slip(im,s,640+(1-e)*(200 if j%2 else -200),255+j*79,580,58,(-1)**j*(2-1.4*e),e,j)
  text(im,640,641,'СМОТРИ. ДУМАЙ. РАСКЛАДЫВАЙ.',24,'cond',COL['gold'],alpha=fade(q-.6,.3))
 elif name=='word':
  headline(im,'ТЕЛЕГРАММА','Дед Мороз что-то недоговорил.',q,145);e=fade(q,.55);put(im,'prop-word',640,438,360,245,-3,e);r=fade(q-.75,.5);put(im,'prop-letter-open',640,440-102*r,390,210,-1,r);slip(im,'ОДНО СЛОВО',640,396-88*r,380,72,-2,r);text(im,640,610,'ОТВЕТ ДАЖЕ НЕ ОБЯЗАТЕЛЬНО МАТЕРНЫЙ.',24,'cond',COL['gold'],alpha=fade(q-.9,.2))
 elif name=='bluff':
  headline(im,'ВРИ УБЕДИТЕЛЬНО','Как про «один бокал».',q,143);put(im,'prop-mask',350,427,300,270,math.sin(q*3)*3,k)
  for j,s in enumerate(['Секретное блюдо','Зимняя галлюцинация','Забытый тост']):
   e=fade(q-.2-j*.11,.32);slip(im,s,865+92*(1-e),290+j*99,520,77,(-1)**j*1.1,e,j)
  if q>1.55:put(im,'ui-cross',1106,388,82,82,13,fade(q-1.55,.25))
 elif name=='logic':
  headline(im,'СОБЕРИ МОЗГИ','Пока они ещё пригодны.',q,145);put(im,'prop-keyhole',850,422,310,330,alpha=k);z=smooth((q-.2)/1.25);put(im,'prop-key',360+320*z,460-35*z,295,280,-56+50*z,alpha=k);if_ok=fade(q-1.25,.25);put(im,'ui-check',1055,315,95,95,-10,if_ok)
 elif name=='signal':
  headline(im,'ЛОВИ СИГНАЛ','Пока не отрубили свет.',q,140);put(im,'prop-radio',640,425,520,345,alpha=k);screen=['ornament-02','ornament-12','ornament-01','ornament-07'][min(3,int(q*2.15))];put(im,screen,640,395,102,112,alpha=k);slip(im,'ПОЙМАЛ СИГНАЛ!',640,598,415,64,-1,fade(q-.8,.25));
 elif name=='auction':
  headline(im,'СТАВИШЬ ПОСЛЕДНЕЕ?','Всё как обычно перед Новым годом.',q,145);put(im,'prop-ledger',800,430,440,280,alpha=k);put(im,'prop-coin',405,420,290,290,ang=q*10,alpha=k);text(im,405,417,'500',70,'cond',COL['ink'],shadow=False)
  for j in range(3):text(im,815,390+j*47,f'{[40,80,120][j]} ОЧКОВ',25,'cond',COL['ink'],shadow=False,alpha=fade(q-j*.16,.25))
 elif name=='unique':
  headline(im,'ВЫБИРАЙ ДВЕРЬ','Только не ту же, что сосед.',q,143)
  for j in range(5):
   e=fade(q-.05*j,.25);x=230+j*200;openp=fade(q-1.05,.5) if j==2 else 0;put(im,'prop-door',x+20*openp,425,162*(1-.32*openp),280,ang=-12*openp,alpha=e);text(im,x,398,str(j+1),41,'cond',COL['paper'],alpha=e)
  if q>1.20:put(im,'ui-check',640,560,94,94,-8,fade(q-1.2,.25))
 elif name=='estimate':
  headline(im,'УГАДАЙ ЧИСЛО','Нет, не количество промилле.',q,145);put(im,'prop-ledger',640,425,650,365,alpha=k);text(im,640,413,str(int(740*smooth(q/1.2))),110,'cond',COL['ink'],shadow=False);text(im,640,509,'БЛИЖЕ ВСЕХ',29,'cond',COL['ink'],shadow=False,alpha=fade(q-.9,.25))
 elif name=='sequence':
  headline(im,'ПРОДОЛЖИ РЯД','Даже после третьего тоста.',q,145);put(im,'prop-clock',640,311,130,165,alpha=k)
  for j,s in enumerate(['2','4','6','?']):
   e=fade(q-.10*j,.3);put(im,'ui-slip-ivory',340+j*200,482,168,122,(-1)**j*1.2,e,True);text(im,340+j*200,482,s,66,'cond',COL['ink'],shadow=False,alpha=e)
 elif name=='final':
  text(im,640,95,'ДО ПОЛУНОЧИ',55,'serif',alpha=k);text(im,640,165,'ПОСЛЕДНИЙ ПУТЬ',22,'sans',COL['gold'],alpha=k)
  for j in range(5):
   y=232+j*88;xstart=250;xend=1050;dr=smooth((q-.55-j*.11)/2.75);fraction=min(.95,[.69,.55,.88,.62,.44][j]*dr+.12);d1=ImageDraw.Draw(im);d1.rounded_rectangle((xstart,y-15,xend,y+15),radius=3,fill='#121b1c',outline='#a38659',width=2);d1.rectangle((xstart,y-13,xstart+(xend-xstart)*fraction,y+13),fill='#bd914c');put(im,f'avatar-{j+1:02d}-'+('happy' if j==2 and q>3 else 'thinking'),xstart+(xend-xstart)*fraction,y-10,76,93,math.sin(q*8+j)*2,alpha=k);text(im,170,y,'ГОСТЬ '+str(j+1),20,'cond');
  put(im,'prop-door',1130,410,112,306,alpha=k)
  if q>2.65:text(im,640,675,'ОДИН ПОБЕДИТЕЛЬ. ОСТАЛЬНЫЕ — ДОЕДАТЬ САЛАТ.',22,'cond',COL['gold'],alpha=fade(q-2.65,.35))
 elif name=='title':
  im=bg('exterior',p, dark=135,pan=-20);snowfall(im,t,False);put(im,'ui-sign',640,253,1030,322,0,k,True);text(im,640,220,'СМЕРТЕЛЬНЫЙ',73,'cond',COL['paper'],alpha=k);text(im,640,314,'НОВЫЙ ГОД',102,'cond',COL['paper'],alpha=k);text(im,640,419,'ПАНСИОНАТ «МЕТЕЛЬ»',30,'sans',COL['gold'],alpha=fade(q-.55,.3));avatars(im,q-.40,y=523);text(im,640,668,'2–8 ИГРОКОВ   •   12 КОМНАТ   •   ТВ + ТЕЛЕФОНЫ   •   18+',22,'cond',COL['paper'],alpha=fade(q-1.1,.4));
 # Very brief cinematic wash on cuts and opening/end fade; no prolonged flashing.
 if i==0:im=Image.blend(Image.new('RGBA',(W,H),'#070d12'),im,fade(q,.65))
 elif q<.095:im=Image.blend(Image.new('RGBA',(W,H),'#16110c'),im,fade(q,.095))
 if name=='title' and q>d-.55:im=Image.blend(im,Image.new('RGBA',(W,H),'#070a09'),smooth((q-d+.55)/.55))
 return im.convert('RGB')

if __name__=='__main__':
 if '--preview' in sys.argv:
  O=ROOT/'stills';O.mkdir(exist_ok=True)
  thumbs=Image.new('RGB',(960, math.ceil(len(SHOTS)/3)*180),'#0a0c0a')
  for i,(name,d) in enumerate(SHOTS):
   im=frame(STARTS[i]+d*.77);im.save(O/f'{i:02d}-{name}.jpg',quality=92);thumbs.paste(im.resize((320,180),Image.Resampling.LANCZOS),((i%3)*320,(i//3)*180))
  thumbs.save(ROOT/'storyboard.jpg',quality=91);print('shots',len(SHOTS),'duration',DURATION)
 else:
  frames=math.ceil(DURATION*FPS);proc=subprocess.Popen(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',str(ROOT/'picture.mp4')],stdin=subprocess.PIPE)
  for i in range(frames):
   proc.stdin.write(frame(i/FPS).tobytes())
   if i%144==0:print(f'frame {i}/{frames}',flush=True)
  proc.stdin.close();assert proc.wait()==0;print('picture complete',frames,DURATION)
