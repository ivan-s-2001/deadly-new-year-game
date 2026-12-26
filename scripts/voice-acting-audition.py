"""Generate original audition lines with an instruction-conditioned or emotion-conditioned Russian TTS.
No actor recordings, commercial game assets or private inputs are used.
"""
import argparse,sys,os,subprocess,re,json,hashlib
from pathlib import Path
import numpy as np
import torch
from scipy.io.wavfile import write
from huggingface_hub import snapshot_download
p=argparse.ArgumentParser();p.add_argument('engine',choices=['dialogs','qwen']);args=p.parse_args()
out=Path('output/voice-acting-'+args.engine);out.mkdir(parents=True,exist_ok=True)
torch.set_num_threads(4)
lines=[
 ('welcome','Добро пожаловать! Последний автобус ушёл. Водитель тоже. Приятного отдыха. Ха!', 'Добр+о пож+аловать! Посл+едний авт+обус ушёл. Вод+итель т+оже. При+ятного +отдыха. Ха!',0),
 ('allwrong','Ой. Все ошиблись? Вот это я понимаю, коллективный суицид интеллекта.', 'Ой. Все ошибл+ись? Вот +это я поним+аю, коллект+ивный суиц+ид интелл+екта.',3),
 ('first','Первый ответ принят. Скорость есть. А с мозгами сейчас разберёмся.', 'П+ервый отв+ет пр+инят. Ск+орость есть. А с мозг+ами сейч+ас разберёмся.',3),
 ('freeze','Замёрз? Ничего, товарищ! Холодец тоже часть новогоднего стола.', 'Замёрз? Ничег+о, тов+арищ! Холод+ец т+оже часть новог+однего стол+а.',1),
]
if args.engine=='dialogs':
 repo='frappuccino/dialogs-ru-vits2';rev='72b3253b8e3dabc75fcaf1efcce1b83c2b4c52bb';license_name='OpenRAIL'
 folder=snapshot_download(repo,revision=rev);os.environ['DIALOGS_LOCAL_CKPT']=folder;sys.path.insert(0,folder)
 from tts import DialogsTTS
 model=DialogsTTS()
 infer=lambda line:model.synthesize(line[2],speaker_id=2,emotion_id=line[3],normalize=False,auto_stress=False,length_scale=1.02)[:2]
else:
 repo='Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign';rev='5ecdb67327fd37bb2e042aab12ff7391903235d3';license_name='Apache-2.0'
 folder=snapshot_download(repo,revision=rev)
 from qwen_tts import Qwen3TTSModel
 model=Qwen3TTSModel.from_pretrained(folder,device_map="cpu",dtype=torch.float32,attn_implementation="eager")
 def infer(line):
  audio,sr=model.generate_voice_design(text=line[1],language="Russian",instruct="A native Russian-speaking male game-show host, age 35-45, medium-low resonant voice, clear and lively actor's delivery, playfully sinister, mischievous sarcasm, relaxed conversational rhythm with a deliberate comic pause before the punchline, naturally changing intonation. Not monotone, not a radio announcer reading a script, no whisper or exaggerated artificial bass, clear studio recording.",max_new_tokens=350)
  return sr,np.asarray(audio[0])
results=[]
for line in lines:
 torch.manual_seed(5411)
 print('Synthesizing:',line[0],flush=True)
 sr,data=infer(line);data=np.asarray(data).reshape(-1);assert len(data)>sr*.5 and np.isfinite(data).all()
 if data.dtype!=np.int16:
  data=(np.clip(data,-1,1)*32767).astype('<i2')
 temp=out/(line[0]+'.wav');dest=out/(line[0]+'.mp3');write(temp,sr,data)
 subprocess.run(['ffmpeg','-v','error','-y','-i',str(temp),'-af','highpass=f=65,equalizer=f=2500:t=q:w=1:g=1,acompressor=threshold=-20dB:ratio=1.8:attack=15:release=100,loudnorm=I=-17:TP=-1.5:LRA=9','-ar','24000','-c:a','libmp3lame','-b:a','96k',str(dest)],check=True);temp.unlink()
 results.append({'line':line[0],'text':line[1],'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()})
 (out/'manifest.json').write_text(json.dumps({'model':repo,'revision':rev,'license':license_name,'original_text':True,'clips':results},ensure_ascii=False,indent=2))
