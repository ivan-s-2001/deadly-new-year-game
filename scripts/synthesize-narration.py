#!/usr/bin/env python3
"""Generate local Russian speech from the MIT-licensed Silero V5 CIS base model.
No external service is contacted during game play; synthesis happens at build time.
Use only the official MIT CIS model, not the differently licensed Russian V5 releases.
"""
from pathlib import Path
import argparse,hashlib,json,subprocess,wave,urllib.request,re
import numpy as np
import torch
ROOT=Path(__file__).resolve().parents[1]
URL='https://models.silero.ai/models/tts/ru/v5_cis_base.pt'
LICENSE='https://raw.githubusercontent.com/snakers4/silero-models/master/LICENSE_CIS'
SR=24000
p=argparse.ArgumentParser();p.add_argument('--audition',action='store_true');p.add_argument('--manifest',default='narration/audition.json');p.add_argument('--out',default='output/voice-audition');p.add_argument('--model-file',default='output/model-cache/v5_cis_base.pt');p.add_argument('--speaker',default='ru_bogdan');p.add_argument('--profile',choices=['clean','cinematic'],default='clean');args=p.parse_args()
model_file=ROOT/args.model_file;model_file.parent.mkdir(parents=True,exist_ok=True);out=ROOT/args.out;out.mkdir(parents=True,exist_ok=True)
if not model_file.exists():torch.hub.download_url_to_file(URL,str(model_file),progress=True)
sha=hashlib.sha256(model_file.read_bytes()).hexdigest();print('model SHA256:',sha,flush=True);assert sha=='ba41b18f6a707ad93605a162998865e7c087153d2e010a26dd02229dab0e672a','Official model changed; review before loading' 
torch.set_num_threads(4);model=torch.package.PackageImporter(str(model_file)).load_pickle('tts_models','model');model.to(torch.device('cpu'))
print('speakers:',getattr(model,'speakers','not exposed'),flush=True)
manifest=json.loads((ROOT/args.manifest).read_text());available=set(getattr(model,'speakers',[]) or []);candidates=manifest.get('candidates',[]) if args.audition else [args.speaker];results=[];skipped=[]
for speaker in candidates:
 if available and speaker not in available:skipped.append(speaker);continue
 for line in manifest['lines']:
  role=line.get('role','concierge');v=speaker if role!='radio' or args.audition else 'ru_ekaterina';v=v if not available or v in available else speaker
  name=f'{speaker}-{line["id"]}' if args.audition else line['id'];print('synthesizing',v,name,flush=True)
  ssml=line['ssml']
  if role!='radio' and not args.audition:ssml=re.sub(r'time="(\d+)ms"',lambda m:f'time="{min(900,int(m.group(1))+110)}ms"',ssml)
  with torch.inference_mode():audio=model.apply_tts(ssml_text=ssml,speaker=v,sample_rate=SR)
  a=np.asarray(audio.detach().cpu(),dtype=np.float32).reshape(-1);assert len(a)>SR*.2 and np.isfinite(a).all() and np.max(np.abs(a))>.03,name
  a=a/max(1,np.max(np.abs(a))/.92);temp=out/(name+'.wav');dest=out/(name+'.ogg')
  with wave.open(str(temp),'wb') as w:w.setparams((1,2,SR,0,'NONE','not compressed'));w.writeframes((a*32767).astype('<i2').tobytes())
  # Distinct studio character: pronounced low register, measured pace, compressed
  # narration and subtle room reflections; radio remains deliberately band-limited.
  studio='rubberband=tempo=0.88:pitch=0.87:formant=preserved:transients=smooth,highpass=f=58,equalizer=f=110:t=q:w=0.7:g=3,equalizer=f=260:t=q:w=1.1:g=-2,equalizer=f=2500:t=q:w=1:g=2.4,acompressor=threshold=-25dB:ratio=3.2:attack=8:release=100:makeup=2.1,asoftclip=type=tanh:threshold=0.9:output=1,aecho=0.92:0.93:30|68:0.09|0.05,loudnorm=I=-16:TP=-1.5:LRA=6'
  radio='highpass=f=220,lowpass=f=3900,acompressor=threshold=-24dB:ratio=2.5:attack=10:release=100,loudnorm=I=-18:TP=-2:LRA=7'
  # The clean profile keeps the actor's pitch/formants untouched. A short
  # joke can be slightly quicker, but no mechanical global pitch effect.
  pace=1.025 if line['id'].startswith('banter-') else 0.985
  clean=f'atempo={pace},highpass=f=65,equalizer=f=150:t=q:w=1:g=1.2,equalizer=f=260:t=q:w=1:g=-1,equalizer=f=2600:t=q:w=1:g=1.2,acompressor=threshold=-21dB:ratio=1.7:attack=15:release=100,loudnorm=I=-17:TP=-1.5:LRA=9'
  chain=radio if role=='radio' and not args.audition else studio if args.profile=='cinematic' else clean
  subprocess.run(['ffmpeg','-v','error','-y','-i',str(temp),'-af',chain,'-ar',str(SR),'-c:a','libvorbis','-q:a','5',str(dest)],check=True);temp.unlink()
  seconds=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(dest)]).decode().strip())
  results.append({'id':line['id'],'speaker':v,'profile':'radio' if chain==radio else args.profile,'file':dest.name,'seconds':round(seconds,3),'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()})
assert results,'No voice clips generated';(out/'manifest.json').write_text(json.dumps({'model':'v5_cis_base','model_url':URL,'model_sha256':sha,'license':'MIT','license_url':LICENSE,'skipped':skipped,'clips':results},ensure_ascii=False,indent=2));urllib.request.urlretrieve(LICENSE,out/'LICENSE_CIS.txt');print('Produced',len(results),'clips; skipped',skipped,flush=True)
