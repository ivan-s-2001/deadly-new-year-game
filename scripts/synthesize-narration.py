#!/usr/bin/env python3
"""Generate local Russian speech from the MIT-licensed Silero V5 CIS base model.
No external service is contacted during game play; synthesis happens at build time.
Use only the official MIT CIS model, not the differently licensed Russian V5 releases.
"""
from pathlib import Path
import argparse,hashlib,json,subprocess,wave,urllib.request
import numpy as np
import torch
ROOT=Path(__file__).resolve().parents[1]
URL='https://models.silero.ai/models/tts/ru/v5_cis_base.pt'
LICENSE='https://raw.githubusercontent.com/snakers4/silero-models/master/LICENSE_CIS'
SR=24000
p=argparse.ArgumentParser();p.add_argument('--audition',action='store_true');p.add_argument('--manifest',default='narration/audition.json');p.add_argument('--out',default='output/voice-audition');p.add_argument('--model-file',default='output/model-cache/v5_cis_base.pt');p.add_argument('--speaker',default='ru_dmitriy');args=p.parse_args()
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
  with torch.inference_mode():audio=model.apply_tts(ssml_text=line['ssml'],speaker=v,sample_rate=SR)
  a=np.asarray(audio.detach().cpu(),dtype=np.float32).reshape(-1);assert len(a)>SR*.2 and np.isfinite(a).all() and np.max(np.abs(a))>.03,name
  a=a/max(1,np.max(np.abs(a))/.92);temp=out/(name+'.wav');dest=out/(name+'.ogg')
  with wave.open(str(temp),'wb') as w:w.setparams((1,2,SR,0,'NONE','not compressed'));w.writeframes((a*32767).astype('<i2').tobytes())
  subprocess.run(['ffmpeg','-v','error','-y','-i',str(temp),'-af','highpass=f=70,acompressor=threshold=-19dB:ratio=2:attack=15:release=100,alimiter=limit=0.92','-c:a','libvorbis','-q:a','5',str(dest)],check=True);temp.unlink();results.append({'id':line['id'],'speaker':v,'file':dest.name,'seconds':round(len(a)/SR,3),'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()})
assert results,'No voice clips generated';(out/'manifest.json').write_text(json.dumps({'model':'v5_cis_base','model_url':URL,'model_sha256':sha,'license':'MIT','license_url':LICENSE,'skipped':skipped,'clips':results},ensure_ascii=False,indent=2));urllib.request.urlretrieve(LICENSE,out/'LICENSE_CIS.txt');print('Produced',len(results),'clips; skipped',skipped,flush=True)
