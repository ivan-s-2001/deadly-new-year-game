"""Original, non-musical material SFX. Seeded synthetic acoustics, no samples.
Each file records a physical action: paper, wood, glass, gears, snow, ice.
"""
import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write
from pathlib import Path
import tempfile,subprocess,json,hashlib,argparse
RATE=44100
rng=np.random.default_rng(411979)
ROOT=Path(__file__).resolve().parents[1]/'public/art/audio'
def time(sec):return np.arange(int(RATE*sec))/RATE
def noise(sec,lo,hi):
    return sosfilt(butter(2,[lo,hi],fs=RATE,btype='bandpass',output='sos'),rng.normal(0,1,len(time(sec))))
def envelope(t,a=.007,d=14):return np.minimum(t/a,1)*np.exp(-d*t)
def knock(sec,frequencies,weight=.5,decay=18):
    t=time(sec);res=sum(g*np.sin(2*np.pi*f*t+phi) * np.exp(-t*decay*(1+i*.36)) for i,(f,g,phi) in enumerate((f,1/(i+1),.23*i) for i,f in enumerate(frequencies)))
    return np.minimum(t/.003,1)*(weight*res+.32*noise(sec,220,5800)*np.exp(-22*t))
def scrape(sec,lo,hi):
    t=time(sec);env=np.sin(np.pi*t/sec)**1.15
    return noise(sec,lo,hi)*env*(.61+.28*np.sin(t*2*np.pi*15)**2+.11*np.sin(t*2*np.pi*37)**2)
def burst(sec):
    t=time(sec);return (.65*noise(sec,80,480)+.28*noise(sec,650,2900)+.07*noise(sec,3000,8000))*envelope(t,.012,8)
def crack(sec):
    t=time(sec);return (.55*noise(sec,500,6800)+ .35*noise(sec,90,900)+.12*knock(sec,[117,271,881],.9,25))*envelope(t,.002,19)
def relay():
    t=time(.17);return .8*knock(.17,[166,410,793,1433],.65,32)+.28*noise(.17,1400,7400)*envelope(t,.001,26)
def writefx(name,description,sec,events,peak=.48):
    x=np.zeros(len(time(sec)))
    for offset,gain,signal in events:
        start=int(offset*RATE);end=min(len(x),start+len(signal));x[start:end]+=gain*signal[:end-start]
    # Tiny room reflections; not pitched music.
    for delay,gain in ((.034,.10),(.081,.07)):
        off=int(RATE*delay);x[off:]+=gain*x[:-off].copy()
    t=time(sec);x*=np.minimum(t/.005,1)*np.minimum((sec-t)/.035,1)
    x=x/max(1e-8,np.max(np.abs(x)))*peak
    with tempfile.TemporaryDirectory() as td:
        wav=Path(td)/'s.wav';write(wav,RATE,np.int16(x*32767));dest=ROOT/f'sfx-room-{name}.ogg'
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),'-c:a','libvorbis','-q:a','4','-fflags','+bitexact',str(dest)],check=True)
    return {'file':dest.name,'seconds':sec,'description':description,'license':'CC0-1.0','source':'original synthetic non-musical foley','sha256':hashlib.sha256(dest.read_bytes()).hexdigest()}
spec=[
 ('inventory-pass','Sliding wooden tray, soft stop; identical for every batch',.49,[(0,.8,scrape(.37,140,2100)),(.29,.50,knock(.20,[115,231,350],.65))],.34),
 ('inventory-stamp','Inventory record stamped and book closed',.68,[(0,.8,scrape(.32,900,6500)),(.30,1,knock(.34,[92,176,292],.85))],.51),
 ('kitchen-sort','Enamel bowl and wooden counter; short cupboard clatter',.78,[(.02,.68,scrape(.18,420,3400)),(.13,.74,knock(.42,[172,560,930,1640],.78,10)),(.32,.68,knock(.26,[108,279,507],.75)),(.49,.35,knock(.26,[322,894,1900],.5,19))],.49),
 ('rotary-preview','Mechanical dial return; brass ratchet',.62,[(.015+i*.072,.55-.025*i,relay()) for i in range(7)],.40),
 ('rotary-result','Telephone hook and contact settling',.56,[(0,.81,knock(.30,[118,333,730],.7)),(.16,.58,relay()),(.29,.40,scrape(.22,250,1400))],.46),
 ('radio-step','Neutral radio relay and brief static; same cue for all symbols',.30,[(.02,.62,relay()),(.08,.84,scrape(.18,820,5100))],.32),
 ('radio-ready','Broadcast stops; relay closes',.39,[(.01,.35,scrape(.16,760,3800)),(.13,1,relay())],.36),
 ('radio-result','Radio contact, paper log and seal',.62,[(0,.85,relay()),(.14,.66,scrape(.29,900,5300)),(.36,.7,knock(.24,[110,294,430],.6))],.45),
 ('garland-lit','Contact snaps, brief filament crackle and glass resonance',.71,[(0,.85,relay()),(.11,.4,scrape(.23,2100,7600)),(.23,.44,knock(.43,[560,1390,2630],.68,7))],.43),
 ('garland-open','Unconnected circuit relay drops out',.45,[(0,.85,relay()),(.17,.48,knock(.24,[132,410,670],.64,29))],.38),
 ('snowball-hit','Compressed snow strike, powder dispersing',.85,[(0,.93,burst(.46)),(.20,.64,burst(.48)),(.43,.48,scrape(.37,410,3200))],.49),
 ('route-steps','Two compact steps on crusted snow',.60,[(0,.85,burst(.24)),(.31,.70,burst(.26))],.41),
 ('receipt-print','Paper dragged through mechanical slot, stamp',.67,[(0,.55,scrape(.39,1000,6800)),(.05,.46,relay()),(.31,.67,knock(.29,[105,244,361],.7))],.45),
 ('winner-thaw','Brittle ice cracks, three fractures and small falling chips',.94,[(0,.68,crack(.22)),(.21,.91,crack(.30)),(.43,.47,crack(.22)),(.57,.30,knock(.28,[402,1060,1970],.8,16)),(.69,.17,crack(.19))],.46),
 ('keylock-turn','Brass lock pin slides home and the tongue clicks',.19,[(0,.62,scrape(.105,450,4200)),(.079,.91,knock(.11,[190,705,1650],.72,31))],.42),
 ('keylock-jam','Brass tooth catches against the lock plate',.18,[(0,.38,scrape(.068,650,4300)),(.047,.86,knock(.13,[258,832,2236],.65,38))],.37),
 ('train-stop','Clockwork toy display releases its brass latch against a wooden stop',.29,[(0,.62,knock(.20,[223,788,1763],.60,30)),(.073,.30,scrape(.12,680,3600)),(.131,.88,knock(.15,[114,267,493],.78,34))],.43),
]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--only',choices=[s[0] for s in spec],help='Regenerate just one cue; preserve all other manifest entries.')
args=parser.parse_args()
manifest=ROOT/'room-foley-manifest.json'
if args.only:
    rows=json.loads(manifest.read_text())
    row=writefx(*next(s for s in spec if s[0]==args.only))
    rows=[x for x in rows if x['file']!=row['file']]+[row]
else:rows=[writefx(*s) for s in spec]
manifest.write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
