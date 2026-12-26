"""Original, generated-in-code sound design. No outside samples, melodies or recordings."""
from pathlib import Path
import numpy as np
from scipy.signal import butter,sosfiltfilt
import subprocess,wave
P=Path(__file__).parent; SR=44100
rng=np.random.default_rng(20261231)
def time(d):return np.arange(int(SR*d))/SR
def noise(d,lo=80,hi=3000):
    x=rng.normal(size=len(time(d)));sos=butter(2,[lo,hi],fs=SR,btype='bandpass',output='sos');x=sosfiltfilt(sos,x);return x/(np.max(np.abs(x))+1e-10)
def env(t,attack=.02,decay=.5):
    return np.minimum(t/attack,1)*np.exp(-t/decay)
def bell(d,f,amp=1):
    t=time(d);y=np.zeros_like(t)
    for mult,a,dec in [(1,1,.6),(2.01,.36,.33),(2.73,.19,.28),(4.16,.11,.14),(5.43,.045,.08)]:
        y+=a*np.sin(2*np.pi*f*mult*t)*env(t,.007,dec)
    return amp*y
def tone(d,f,dec=.2):
    t=time(d);return np.sin(2*np.pi*f*t)*env(t,.015,dec)
def chirp(d,f0,f1):
    t=time(d);f=f0+(f1-f0)*t/d;return np.sin(2*np.pi*np.cumsum(f)/SR)*env(t,.012,.22)
def add(dst,src,at,amp=1):
    i=max(0,int(at*SR));n=min(len(src),len(dst)-i)
    if n>0:dst[i:i+n]+=src[:n]*amp
def reverb(x,amount=.13):
    y=x.copy()
    for dt,a in [(.031,.60),(.073,.40),(.121,.24),(.183,.15),(.271,.07)]:
        k=int(dt*SR);y[k:]+=x[:-k]*amount*a
    return y
def export(name,x,peak=.48,loop=False):
    x=np.asarray(x); 
    if x.ndim==1: x=np.stack([x,x],axis=1)
    if not loop:
        f=min(int(.035*SR),len(x)//4);w=np.linspace(0,1,f);x[:f]*=w[:,None];x[-f:]*=w[::-1,None]
    x=x/(np.max(np.abs(x))+1e-10)*peak
    wav=P/(name+'.wav');ogg=P/(name+'.ogg')
    with wave.open(str(wav),'wb') as f:f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR);f.writeframes((x*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-c:a','libvorbis','-q:a','5',str(ogg)],check=True);wav.unlink()
def effect(name,d,tones=(),noise_bands=(),sweeps=(),peak=.4):
    x=np.zeros(len(time(d)))
    for at,f,a,kind in tones:
       add(x,bell(d-at,f) if kind=='bell' else tone(d-at,f),at,a)
    for at,lo,hi,a,dt in noise_bands:
       dur=min(d-at,dt);t=time(dur);add(x,noise(dur,lo,hi)*env(t,.008,max(.045,dur*.28)),at,a)
    for at,f0,f1,a in sweeps:add(x,chirp(d-at,f0,f1),at,a)
    x=reverb(x,.3);right=np.roll(x,int(.008*SR))*.91;right[:int(.008*SR)]=0;export('sfx-'+name,np.stack([x,right],axis=1),peak)
effect('join',.72,[(0,523,.5,'bell'),(.10,704,.35,'bell')],[(0,200,1700,.14,.12)])
effect('room',.9,[],[(0,110,1600,.7,.7),(.26,800,4000,.18,.3)],[(0,145,67,.12)])
effect('question',.58,[(.19,392,.2,'bell')],[(0,500,7000,.7,.23),(.10,900,5200,.35,.3)])
effect('tick',.16,[(0,195,.25,'tone')],[(0,350,4000,.75,.10)],peak=.28)
effect('answer',.32,[(.025,410,.48,'tone')],[(0,600,4500,.6,.10)],peak=.32)
effect('correct',.92,[(0,392,.65,'bell'),(.11,587,.52,'bell'),(.27,784,.33,'bell')],[(0,1200,6200,.13,.31)],peak=.5)
effect('wrong',.90,[(0,170,.43,'tone'),(.11,121,.38,'tone')],[(0,80,900,.42,.3)],[(.08,310,105,.17)],peak=.42)
effect('box',.95,[(.24,620,.21,'bell')],[(0,150,2400,.6,.32),(.13,700,7800,.45,.28),(.23,1000,4000,.3,.2)])
effect('paper',.66,[],[(0,600,7800,.63,.36),(.12,1200,6400,.48,.18),(.27,500,5200,.25,.13)])
effect('key',.60,[(0,1120,.2,'bell'),(.18,780,.23,'bell')],[(0,350,5000,.46,.10),(.16,300,3400,.58,.14)])
effect('signal',.72,[(.02,870,.38,'tone'),(.17,870,.28,'tone')],[(0,1200,5200,.21,.53)],peak=.36)
effect('winner',2.2,[(0,293,.52,'bell'),(.12,440,.45,'bell'),(.23,620,.38,'bell'),(.48,587,.43,'bell'),(.56,880,.33,'bell'),(.70,1174,.22,'bell')],[(.16,300,1800,.13,.85)],peak=.55)
effect('freeze',1.05,[(.18,940,.24,'bell'),(.29,1360,.20,'bell')],[(0,2300,8000,.5,.5),(.1,150,2000,.25,.55)],[(0,570,180,.12)],peak=.37)
effect('memory',.73,[(0,636,.38,'bell'),(.15,842,.26,'bell')],[(0,1800,6800,.11,.32)],peak=.34)

# Original, deliberately non-thematic ambient musical textures, no borrowed melody.
# Each signal generated periodically so loop boundaries remain continuous.
def ambience(name,d,base,wind,notes,seed):
    rr=np.random.default_rng(seed);t=time(d);n=len(t);fr=np.fft.rfftfreq(n,1/SR);spec=(rr.normal(size=len(fr))+1j*rr.normal(size=len(fr)))
    filt=(fr/(fr+45))*(1/(1+(fr/1100)**3))*(1/(np.maximum(fr,1)**.46));spec*=filt;spec[0]=0
    z=np.fft.irfft(spec,n);z/=np.max(np.abs(z));amp=.45+.21*np.sin(2*np.pi*3*t/d)+.10*np.sin(2*np.pi*7*t/d+.8);z*=amp*wind
    l=z*.68;r=np.roll(z,int(.093*SR))*.67
    for j,f in enumerate(base):
        k=round(f*d);phase=rr.uniform(0,6.28);mod=.75+.2*np.sin(2*np.pi*(j+1)*t/d+phase)
        s=np.sin(2*np.pi*k*t/d+phase)*mod*(.035/(1+j*.35))
        l+=s*(1-.09*j);r+=s*(.86+.04*j)
    # Scattered original resonances (not a tune), circular delay to preserve endpoints.
    for at,f,a in notes:
        v=bell(3.2,f,a);i=int(at*SR);idx=(np.arange(len(v))+i)%n
        np.add.at(l,idx,v*.048);np.add.at(r,(idx+int(.017*SR))%n,v*.04)
        for dt,g in [(.14,.20),(.29,.10)]:
            np.add.at(l,(idx+int(dt*SR))%n,v*g*.048);np.add.at(r,(idx+int((dt+.025)*SR))%n,v*g*.04)
    export('amb-'+name,np.stack([l,r],axis=1),peak=.18,loop=True)
ambience('lobby',32,[65.41,98.00,146.83,220.00],.22,[(3,440,.6),(12,659,.4),(24,392,.4)],71)
ambience('quiz',32,[55,82.4,116.5,174.6],.18,[(5,330,.3),(16,492,.4),(26,610,.24)],72)
ambience('risk',24,[49,73.4,103.8,154],.30,[(3,420,.16),(10,310,.2),(18,550,.14)],73)
ambience('final',32,[73.4,110,164.8,220],.25,[(3,587,.3),(15,440,.35),(23,750,.3),(29,530,.27)],74)
print('created',len(list(P.glob('*.ogg'))),'original OGG files')
