#!/usr/bin/env python3
"""Original, scenario-specific music and foley. No commercial recording or melody.
Dependency: numpy, scipy, FFmpeg. Generates offline Ogg Vorbis files."""
from pathlib import Path
import math,subprocess,wave,tempfile
import numpy as np
from scipy.signal import butter,sosfilt
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'public/art/audio';SR=32000
R=np.random.default_rng(312027)
ROOMS={
 'prologue':(18,34,[50,57,63,54],1.2,'bell',.04),
 'memory':(16,45,[62,69,65,58],.68,'celesta',.035),
 'boxes':(16,42,[57,63,69,61],.59,'pluck',.035),
 'order':(14,43,[55,59,64,61],.47,'wood',.025),
 'word':(16,39,[59,66,61,68],.79,'pluck',.035),
 'risk':(14,36,[49,55,50,53],.51,'metal',.12),
 'bluff':(16,40,[56,61,67,59],.62,'reed',.035),
 'signal':(14,35,[51,58,56,62],.86,'radio',.065),
 'auction':(14,44,[56,63,59,66],.54,'coin',.035),
 'logic':(16,36,[51,57,60,55],.65,'metal',.04),
 'unique':(16,33,[49,56,52,61],.81,'wood',.06),
 'estimate':(14,43,[60,65,58,64],.56,'tick',.022),
 'sequence':(14,41,[53,61,57,65],.49,'clock',.04),
}
def hz(m):return 440*2**((m-69)/12)
def render_mix(duration):return np.zeros((int(duration*SR),2),dtype=np.float32)
def add(mix,start,dur,fun,vol=.1,pan=0):
 i=max(0,int(start*SR));n=min(len(mix)-i,round(dur*SR));
 if n<=0:return
 t=np.arange(n,dtype=np.float32)/SR;y=fun(t)*vol;mix[i:i+n,0]+=y*np.sqrt((1-pan)/2);mix[i:i+n,1]+=y*np.sqrt((1+pan)/2)
def filt_noise(t,lo=80,hi=3000):
 return sosfilt(butter(2,[lo,hi],btype='bandpass',fs=SR,output='sos'),R.standard_normal(len(t))).astype(np.float32)
def pluck(t,n,kind):
 f=hz(n);att=np.minimum(t*220,1)
 if kind in ('bell','celesta','coin','metal'):return att*(np.sin(2*np.pi*f*t)+.24*np.sin(2*np.pi*2.013*f*t)*np.exp(-7*t)+.17*np.sin(2*np.pi*3.59*f*t)*np.exp(-12*t))*np.exp(-4.2*t)
 if kind=='reed':return att*(np.sin(2*np.pi*f*t+.22*np.sin(2*np.pi*4.5*t))+.24*np.sin(2*np.pi*f*3*t))*np.exp(-5*t)
 return att*(np.sin(2*np.pi*f*t)+.24*np.sin(2*np.pi*f*2*t)+.1*np.sin(2*np.pi*f*3*t))*np.exp(-8*t)
def tick(t,kind):
 if kind=='radio':return filt_noise(t,650,4200)*np.exp(-18*t)*np.minimum(t*400,1)
 if kind in ('coin','metal','bell'):return (np.sin(2*np.pi*1310*t)+.4*np.sin(2*np.pi*2297*t)+.2*filt_noise(t,700,4000))*np.exp(-23*t)*np.minimum(400*t,1)
 return (.45*np.sin(2*np.pi*740*t)+filt_noise(t,300,4500))*np.exp(-34*t)*np.minimum(400*t,1)
def save(mix,name,peak=.76):
 mix=np.tanh(mix*1.1);v=np.max(np.abs(mix));mix*=peak/max(v,.001);assert np.isfinite(mix).all() and v>.002
 n=min(len(mix)//2,int(.015*SR));mix[:n]*=np.linspace(0,1,n)[:,None];mix[-n:]*=np.linspace(1,0,n)[:,None]
 with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
  with wave.open(tmp.name,'wb') as w:w.setparams((2,2,SR,0,'NONE','not compressed'));w.writeframes((mix*32767).astype('<i2').tobytes())
  subprocess.run(['ffmpeg','-v','error','-y','-i',tmp.name,'-c:a','libvorbis','-q:a','3',str(OUT/(name+'.ogg'))],check=True)
 print(name,round(len(mix)/SR,2),'s',flush=True)
for i,(room,(dur,root,motif,beat,kind,texture)) in enumerate(ROOMS.items()):
 m=render_mix(dur);x=np.arange(len(m),dtype=np.float32)/SR
 # Slightly detuned, breathing drone with slow original chord changes, phase-stable stereo field.
 for j,offset in enumerate([0,7,13]):
  f=hz(root+offset);env=(.57+.43*np.sin(2*np.pi*x/dur+1.6*j)**2);y=np.sin(2*np.pi*f*x+.14*np.sin(2*np.pi*.26*x))*env; m[:,j%2]+=y*.035/(1+j*.35);m[:,1-j%2]+=y*.02/(1+j*.35)
 n=filt_noise(x,45,230 if room in ('risk','unique','prologue') else 1100 if room=='signal' else 600);m[:,0]+=n*texture;m[:,1]+=np.roll(n,90)*texture*.82
 for j in range(int(dur/beat)):
  t=j*beat+.05;vol=.095 if j%4 in (0,2) else .045
  add(m,t,.65,lambda q,n=root+[0,0,7,5][(j//2)%4]:pluck(q,n,'pluck'),vol,(-1)**j*.13)
  if j%4 in (0,2,3) and room!='signal':
   t+=.17 if j%4==3 else 0;note=motif[(j+i*j//3)%len(motif)];add(m,t,.85,lambda q,n=note,k=kind:pluck(q,n,k),.055,(-1)**j*.38)
  if room!='memory' or j%3==0:add(m,j*beat+beat*.55,.14,lambda q,k=kind:tick(q,k),.025 if room!='risk' else .04,(-1)**j*.4)
 save(m,'amb-'+room,.68)
# Unique room reveal foley, each made with a distinct physical timbre and cadence.
for i,(room,(_,root,motif,beat,kind,texture)) in enumerate(ROOMS.items()):
 if room=='prologue':continue
 dur=1.5 if room!='risk' else 1.8;m=render_mix(dur)
 if room in ('boxes','word','order'):add(m,0,.35,lambda t:filt_noise(t,220,5000)*np.sin(np.pi*np.minimum(t/.35,1))*np.exp(-2*t),.30,-.20)
 if room in ('risk','unique','signal'):add(m,.0,.8,lambda t:filt_noise(t,55,600 if room!='signal' else 3000)*np.exp(-4*t),.26,.12)
 notes=motif[:3] if room not in ('risk','unique') else [root+12,root+13,root+7]
 for j,n in enumerate(notes):
  add(m,.16+j*.18,.8,lambda t,n=n,k=kind:pluck(t,n+12,k),.17,(-1)**j*.29)
  if room in ('auction','logic','boxes','sequence'):add(m,.12+j*.19,.16,lambda t,k=kind:tick(t,k),.08,(-1)**j*.35)
 save(m,'sfx-room-'+room,.82)
# Original clock tower: twelve measured resonant strokes, no melody or identifiable recording.
m=render_mix(7.5)
for i in range(12):
 add(m,.1+i*.54,1.8,lambda t:(np.sin(2*np.pi*198*t)+.36*np.sin(2*np.pi*394.8*t)+.15*np.sin(2*np.pi*563*t))*np.exp(-2.2*t)*np.minimum(t*110,1),.16,(-1)**i*.12)
save(m,'sfx-midnight',.78)
