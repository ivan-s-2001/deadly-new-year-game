"""Create consistent local performer audio from our ORIGINAL synthesized voice reference.
No real actor recording, protected game audio, or personal input is used.
"""
from pathlib import Path
import argparse,hashlib,json,math,subprocess
import numpy as np
import torch
import soundfile as sf
from huggingface_hub import snapshot_download
from qwen_tts import Qwen3TTSModel
p=argparse.ArgumentParser()
p.add_argument('--ids',nargs='+');p.add_argument('--only-adaptive',action='store_true');p.add_argument('--only-rules',action='store_true');p.add_argument('--shard',type=int,required=True);p.add_argument('--shards',type=int,default=4);p.add_argument('--out',required=True)
a=p.parse_args()
assert 0<=a.shard<a.shards
root=Path(__file__).resolve().parents[1]
out=Path(a.out);out.mkdir(parents=True,exist_ok=True)
reference=root/'narration/qwen-reference.mp3'
meta=json.loads((root/'narration/qwen-reference.json').read_text())
refwav=out/'reference.wav'
subprocess.run(['ffmpeg','-v','error','-y','-i',str(reference),'-ac','1','-ar','24000',str(refwav)],check=True)
model_id='Qwen/Qwen3-TTS-12Hz-1.7B-Base'
revision='fd4b254389122332181a7c3db7f27e918eec64e3'
torch.set_num_threads(4)
folder=snapshot_download(model_id,revision=revision)
model=Qwen3TTSModel.from_pretrained(folder,device_map='cpu',dtype=torch.float32,attn_implementation='eager')
prompt=model.create_voice_clone_prompt(ref_audio=str(refwav),ref_text=meta['text'],x_vector_only_mode=False)
refwav.unlink()
source=json.loads((root/'narration/story-lines.json').read_text())['lines']
lines=[l for l in source if l.get('role','concierge')!='radio' and (not a.only_rules or l['id'].startswith('rule-')) and (not a.only_adaptive or l['id'].startswith('rule-final-') or l['id']=='rule-prologue-adaptive')]
if a.ids:
 lines=[l for l in lines if l['id'] in a.ids]
 assert set(a.ids)=={l['id'] for l in lines},'Unknown story line IDs'
results=[]
# Short reflections rather than audible repeated words. No pitch shifting.
filter_chain='highpass=f=65,equalizer=f=160:t=q:w=1:g=1.1,equalizer=f=280:t=q:w=1:g=-1,equalizer=f=2450:t=q:w=1:g=1.1,acompressor=threshold=-21dB:ratio=1.7:attack=15:release=100,aecho=0.98:0.96:29|57:0.035|0.018,loudnorm=I=-17:TP=-1.5:LRA=9'
for i,line in enumerate(lines):
 if i%a.shards!=a.shard:continue
 id=line['id'];text=line['text']
 # Whispered punctuation and intentional beats are generated at the source, not a long echo.
 print('Synthesizing',id,flush=True)
 torch.manual_seed(5411+i)
 wavs,sr=model.generate_voice_clone(text=text,language='Russian',voice_clone_prompt=prompt,max_new_tokens=350)
 y=np.asarray(wavs[0]).reshape(-1);assert np.isfinite(y).all() and len(y)>sr*.35 and np.max(np.abs(y))>.01,id
 tmp=out/(id+'.wav');dest=out/(id+'.ogg');sf.write(tmp,y,sr)
 subprocess.run(['ffmpeg','-v','error','-y','-i',str(tmp),'-af',filter_chain,'-ar','24000','-c:a','libvorbis','-q:a','5',str(dest)],check=True);tmp.unlink()
 sec=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(dest)]).decode().strip())
 assert .5<sec<max(12,len(text)*.19+4),f'{id}: suspicious duration {sec}'
 results.append({'id':id,'speaker':'original-qwen-concierge','profile':'director-v2-natural','file':dest.name,'seconds':round(sec,3),'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'text_sha256':hashlib.sha256(text.encode()).hexdigest()})
 (out/'manifest.json').write_text(json.dumps({'model':model_id,'revision':revision,'license':'Apache-2.0','reference_sha256':hashlib.sha256(reference.read_bytes()).hexdigest(),'reference_source':meta,'clips':results},ensure_ascii=False,indent=2))
