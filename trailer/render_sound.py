#!/usr/bin/env python3
"""Original custom trailer score and foley; no borrowed melodies or recordings."""
from pathlib import Path
import math,random,subprocess,wave
import numpy as np
from render_trailer import SHOTS,STARTS,DURATION,ART,ROOT
SR=48000;N=int(DURATION*SR)+1;mix=np.zeros((N,2),dtype=np.float32);rng=np.random.default_rng(20261231)
def part(t,d,fn,vol=.1,pan=0):
 i=max(0,int(t*SR));n=min(N-i,int(d*SR));
 if n<=0:return
 x=np.arange(n,dtype=np.float32)/SR;y=fn(x)*vol;mix[i:i+n,0]+=y*np.sqrt((1-pan)/2);mix[i:i+n,1]+=y*np.sqrt((1+pan)/2)
def hz(n):return 440*2**((n-69)/12)
def pluck(t,n,vol=.10,pan=0,metal=False):
 f=hz(n)
 def voice(x):
  if metal: y=.80*np.sin(2*np.pi*f*x)+.32*np.sin(2*np.pi*f*2.013*x)*np.exp(-5*x)+.20*np.sin(2*np.pi*f*2.79*x)*np.exp(-8*x)+.09*np.sin(2*np.pi*f*4.25*x)*np.exp(-12*x);return y*np.minimum(x*260,1)*np.exp(-3.7*x)
  y=np.sin(2*np.pi*f*x)+.22*np.sin(2*np.pi*f*2*x)+.1*np.sin(2*np.pi*f*3*x);return y*np.minimum(x*185,1)*np.exp(-8*x)
 part(t,1.05 if metal else .6,voice,vol,pan)
def kick(t,vol=.15):part(t,.24,lambda x:np.sin(2*np.pi*(48*x+7*(1-np.exp(-35*x))))*np.exp(-16*x)*np.minimum(x*180,1),vol)
def clack(t,vol=.065,pan=0):
 part(t,.10,lambda x:(rng.normal(0,1,len(x))*.35+np.sin(2*np.pi*1220*x)*.45+np.sin(2*np.pi*1860*x)*.25)*np.exp(-38*x)*np.minimum(x*290,1),vol,pan)
def jingle(t,vol=.035,pan=.25):
 part(t,.16,lambda x:(np.sin(2*np.pi*3100*x)+.45*np.sin(2*np.pi*4163*x)+.24*rng.normal(0,1,len(x)))*np.exp(-25*x)*np.minimum(250*x,1),vol,pan)
def boom(t,vol=.1):part(t,.9,lambda x:(np.sin(2*np.pi*(36*x+4*(1-np.exp(-6*x))))+.25*np.sin(2*np.pi*55*x))*np.exp(-4.3*x)*np.minimum(x*130,1),vol)
def pad(t,len_,notes,vol=.045):
 def voice(x):
  y=np.zeros_like(x)
  for n in notes:
   f=hz(n);y+=.56*np.sin(2*np.pi*f*x+.14*np.sin(2*np.pi*.26*x))+.20*np.sin(2*np.pi*(f*1.004)*x)+.12*np.sin(2*np.pi*2*f*x)
  return y/len(notes)*np.minimum(x/.9,1)*np.minimum((len_-x)/.9,1)
 part(t,len_,voice,vol,0)
def sample(name,t,gain=.28,pan=0):
 p=ART/'audio'/name
 data=subprocess.check_output(['ffmpeg','-hide_banner','-loglevel','error','-i',str(p),'-f','f32le','-ac','2','-ar',str(SR),'-']);a=np.frombuffer(data,dtype=np.float32).reshape(-1,2);i=int(t*SR);n=min(len(a),N-i);a=a[:n].copy();mix[i:i+n]+=a*gain
# Cold original soundscape from the actual game, cross-faded below a bespoke theatrical score.
for name,start in [('amb-lobby.ogg',0),('amb-risk.ogg',9.5),('amb-final.ogg',DURATION-10)]:
 p=ART/'audio'/name;raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-f','f32le','-ac','2','-ar',str(SR),'-']);a=np.frombuffer(raw,dtype=np.float32).reshape(-1,2);stop=(9.5 if start==0 else DURATION-10 if start==9.5 else DURATION)+.8;i=int(start*SR);n=min(N-i,int((stop-start)*SR));inds=np.arange(n)%len(a);fade=np.minimum(np.arange(n)/(SR*.9),1)*np.minimum((n-np.arange(n))/(SR*.9),1);mix[i:i+n]+=a[inds]*(fade[:,None]*.16)
# Original irregular minor-and-chromatic music box figure, not a quotation of any holiday melody.
for k,(t,n) in enumerate([(0.65,74),(1.54,69),(2.80,77),(3.86,72),(5.16,67),(6.35,76),(7.22,71),(8.44,78),(9.05,73),(10.12,66)]):pluck(t,n,.12,.25*(-1)**k,True)
pad(0,5.3,[38,45,63],.13);pad(5.33,5.9,[36,43,56],.09)
# Accelerating plucked low strings and clockwork percussion during the rooms.
start=12.25;end=DURATION-4.5;beat=.48;roots=[38,38,39,35,42,38,36,37];motif=[74,68,77,70,79,73,71,76,67,81,75,72]
for j in range(int((end-start)/beat)+1):
 t=start+j*beat;root=roots[(j//4)%len(roots)];intensity=.8+.30*clamp((t-start)/(end-start)) if 'clamp' in globals() else .9
 pluck(t,root+(12 if j%4==3 else 0),.125,(-1)**j*.11);kick(t,.12 if j%4 in (0,2) else .055);clack(t+beat*.50,.07 if j%2 else .035,(-1)**j*.35);jingle(t+beat*.76,.043,(-1)**j*.48)
 if j%4 in (0,1,3):pluck(t+(.17 if j%4==1 else 0),motif[(j*5+j//4)%len(motif)],.095,(-1)**j*.32,True)
 if j%8==0:pad(t,beat*8,[root,root+7,root+18],.07)
# Exact scene transitions and event foley. These recordings were generated for this game.
cue={'exterior':'sfx-room','table':'sfx-paper','lobby':'sfx-join','phones':'sfx-question','quiz':'sfx-question','memory':'sfx-memory','boxes':'sfx-box','risk':'sfx-tick','freeze':'sfx-freeze','order':'sfx-paper','word':'sfx-paper','bluff':'sfx-answer','logic':'sfx-key','signal':'sfx-signal','auction':'sfx-box','unique':'sfx-key','estimate':'sfx-correct','sequence':'sfx-tick','final':'sfx-room','title':'sfx-winner'}
for i,(name,d) in enumerate(SHOTS):
 s=float(STARTS[i]);sample(cue[name]+'.ogg',s+.025,.30 if name not in ('title','freeze') else .45);boom(s,.065 if name not in ('freeze','final','title') else .23)
 if name=='boxes':
  for j in range(3):sample('sfx-box.ogg',s+.30+j*.17,.19);pluck(s+.93+j*.16,76+2*j,.12,(-1)**j*.25,True)
 if name=='memory':sample('sfx-memory.ogg',s+1.4,.20)
 if name=='quiz':sample('sfx-correct.ogg',s+1.42,.19)
 if name=='risk':sample('sfx-wrong.ogg',s+1.10,.24)
 if name=='signal':
  for j in range(3):sample('sfx-signal.ogg',s+.38+j*.43,.15)
 if name=='logic':sample('sfx-key.ogg',s+1.16,.22)
 if name=='unique':sample('sfx-key.ogg',s+1.15,.22)
 if name=='bluff':sample('sfx-wrong.ogg',s+1.54,.22)
 if name=='title':
  pad(s,4.35,[38,45,57,64,70],.13)
  for j,n in enumerate([74,69,76,82,71]):pluck(s+.30+j*.28,n,.12,(-1)**j*.22,True)
# Suspense: take a tiny breath before the punchline and freeze cut; a final dramatic fade.
for t in [4.42, next(float(STARTS[i]) for i,(n,d) in enumerate(SHOTS) if n=='freeze')-.10]:
 a=int(t*SR);b=min(N,a+int(.10*SR));mix[a:b]*=.55
fadeout=np.minimum((N-np.arange(N))/(SR*.58),1);mix*=fadeout[:,None];mix=np.tanh(mix*1.12);peak=np.max(np.abs(mix));mix*=.88/max(peak,.001);rms=np.sqrt(np.mean(mix**2));print('original stereo score peak:',float(np.max(np.abs(mix))),'RMS:',float(rms),'duration',len(mix)/SR)
with wave.open(str(ROOT/'sound.wav'),'wb') as w:w.setparams((2,2,SR,0,'NONE','not compressed'));w.writeframes((mix*32767).astype('<i2').tobytes())
