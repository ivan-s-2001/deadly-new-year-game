# Original non-musical sound effects, generated locally. No sampled recordings.
import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write
from pathlib import Path
import tempfile,subprocess,json
R=44100
rng=np.random.default_rng(216)
root=Path(__file__).resolve().parents[1]/'public/art/audio'
def noise(sec,lo,hi):
    x=rng.normal(0,1,int(sec*R)); return sosfilt(butter(2,[lo,hi],fs=R,btype='bandpass',output='sos'),x)
def env(n,a=.02,d=.15):
    t=np.arange(n)/R;return np.minimum(t/a,1)*np.minimum((n/R-t)/d,1)
def sweep(sec,f0,f1):
    t=np.arange(int(sec*R))/R;return np.sin(2*np.pi*(f0*t+(f1-f0)*t*t/(2*sec)))
def step():
    t=np.arange(int(.28*R))/R
    return (.6*noise(.28,65,420)+.45*noise(.28,700,4000)+.29*np.sin(2*np.pi*72*t))*np.exp(-t*14)*np.minimum(t/.014,1)
def creak():
    x=.24*noise(1.05,100,900)+.12*sweep(1.05,240,115)+.07*sweep(1.05,690,360)
    t=np.arange(len(x))/R
    return x*env(len(x),.16,.22)*(0.5+.5*np.sin(2*np.pi*6*t)**2)
def paper(sec=.65):
    x=noise(sec,850,6500); t=np.arange(len(x))/R
    return x*env(len(x),.05,.17)*(.5+.5*np.sin(2*np.pi*11*t)**2)
def wind(sec):
    x=noise(sec,80,480)+.35*noise(sec,400,1700);return x*env(len(x),.3,.5)
def click():
    t=np.arange(int(.18*R))/R;return (.35*noise(.18,700,4000)+.23*np.sin(2*np.pi*1150*t))*np.exp(-t*30)
def writefx(name,sec,events):
    x=np.zeros(int(R*sec))
    for pos,gain,signal in events:
        start=int(pos*R);end=min(len(x),start+len(signal));x[start:end]+=gain*signal[:end-start]
    for delay,gain in ((.075,.13),(.143,.08)):
        off=int(R*delay);x[off:]+=gain*x[:-off].copy()
    x*=env(len(x),.012,.12);x=x/max(1e-8,np.max(np.abs(x)))*.57
    with tempfile.TemporaryDirectory() as td:
        wav=Path(td)/'s.wav';write(wav,R,np.int16(x*32767));subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),'-c:a','libvorbis','-q:a','4',str(root/f'sfx-shot-{name}.ogg')],check=True)
    return {'file':f'sfx-shot-{name}.ogg','seconds':sec,'license':'CC0-1.0','source':'original synthetic foley'}
specs=[('arrival',4.0,[(0,.6,wind(4)),(.9,.65,step()),(1.55,.65,step()),(2.42,.8,creak())]),
 ('corridor',3.65,[(.20,.7,step()),(.73,.65,step()),(1.27,.85,step()),(1.76,.7,click()),(1.95,1,creak()),(3.12,.3,step())]),
 ('return',2.45,[(.05,.6,step()),(.65,.75,step()),(1.25,.48,paper()),(1.91,.7,click())]),
 ('question',1.40,[(.05,.6,paper(.9)),(.90,.35,click())]),
 ('blackout',1.03,[(.15,.7,click()),(.34,.45,noise(.4,100,1900)*env(int(.4*R),.012,.2))]),
 ('finale',3.85,[(0,.5,wind(3.85)),(.26,.65,step()),(.95,.7,step()),(1.52,.8,step()),(2.4,.8,creak())]),
 ('verdict',2.65,[(.25,.55,click()),(.48,.8,creak()),(1.75,.48,wind(.90))])]
manifest=[writefx(*s) for s in specs]
(root/'cutscene-foley-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
