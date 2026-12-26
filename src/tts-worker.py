"""Optional local Qwen speech renderer. No question text leaves the computer."""
import sys, os, json, pathlib, subprocess
from pathlib import Path
MODEL='Qwen/Qwen3-TTS-12Hz-1.7B-Base'
REV='fd4b254389122332181a7c3db7f27e918eec64e3'
root=Path(__file__).parent
os.environ['HF_HOME']=str(root/'models')
os.environ['HF_HUB_DISABLE_XET']='1'
os.environ['TORCH_FORCE_WEIGHTS_ONLY_LOAD']='1'
def phase(s): print(s,flush=True)
if sys.argv[1]=='prepare':
    from huggingface_hub import snapshot_download
    phase('Загрузка модели голоса (несколько ГБ)…')
    snapshot_download(MODEL,revision=REV)
    import torch, qwen_tts, soundfile, imageio_ffmpeg
    (root/'ready.json').write_text(json.dumps({'model':MODEL,'revision':REV}),encoding='utf-8')
    phase('Голос установлен.')
elif sys.argv[1]=='render':
    os.environ['HF_HUB_OFFLINE']='1'
    import numpy as np, torch, soundfile as sf, imageio_ffmpeg
    from huggingface_hub import snapshot_download
    from qwen_tts import Qwen3TTSModel
    task=json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
    work=Path(sys.argv[2]).parent
    ff=imageio_ffmpeg.get_ffmpeg_exe()
    refwav=work/'ref.wav'
    subprocess.run([ff,'-v','error','-y','-i',str(root/'qwen-reference.mp3'),'-ac','1','-ar','24000',str(refwav)],check=True)
    ref=json.loads((root/'qwen-reference.json').read_text(encoding='utf-8'))
    phase('Подготавливаем голос…')
    torch.set_num_threads(min(6,os.cpu_count() or 2))
    gpu=torch.cuda.is_available()
    model=Qwen3TTSModel.from_pretrained(snapshot_download(MODEL,revision=REV,local_files_only=True),device_map='cuda:0' if gpu else 'cpu',dtype=torch.bfloat16 if gpu else torch.float32,attn_implementation='eager')
    prompt=model.create_voice_clone_prompt(ref_audio=str(refwav),ref_text=ref['text'],x_vector_only_mode=False)
    parts=[];sr=24000
    for i,txt in enumerate(task['segments']):
        phase(f'Озвучиваем фрагмент {i+1} из {len(task["segments"])}…')
        torch.manual_seed(5411+i)
        waves,sr=model.generate_voice_clone(text=txt,language='Russian',voice_clone_prompt=prompt,max_new_tokens=350)
        y=np.asarray(waves[0]).reshape(-1)
        if not np.isfinite(y).all() or len(y)<sr*.25 or np.max(np.abs(y))<.01 or len(y)/sr>max(12,len(txt)*.22+5):raise RuntimeError('Не удалось получить чистую реплику. Повторите.')
        parts.extend([y,np.zeros(int(sr*.19),dtype=y.dtype)])
    wave=np.concatenate(parts);seconds=len(wave)/sr+.10
    if seconds>59.5:raise RuntimeError('Реплика слишком длинная; сократите варианты.')
    wav=work/'out.wav';sf.write(wav,wave,sr)
    chain='highpass=f=65,equalizer=f=160:t=q:w=1:g=1.1,equalizer=f=280:t=q:w=1:g=-1,equalizer=f=2450:t=q:w=1:g=1.1,acompressor=threshold=-21dB:ratio=1.7:attack=15:release=100,aecho=0.96:0.94:23|51|87:0.07|0.045|0.025,loudnorm=I=-17:TP=-1.5:LRA=9'
    subprocess.run([ff,'-v','error','-y','-i',str(wav),'-af',chain,'-ar','24000','-c:a','libvorbis','-q:a','5',str(work/'out.ogg')],check=True)
    (work/'result.json').write_text(json.dumps({'seconds':seconds}),encoding='utf-8')
    phase('Озвучка готова.')
else: raise SystemExit(2)
