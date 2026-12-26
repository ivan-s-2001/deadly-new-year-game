"""Append exact new original narrator/room recordings without changing existing clips."""
from pathlib import Path
import json,zipfile,hashlib,subprocess
from concurrent.futures import ThreadPoolExecutor
root=Path(__file__).resolve().parents[1]
folder=root.parent/'voices'
def digest(b):return hashlib.sha256(b).hexdigest()
plans={p: {x['id']:x['text'] for x in json.loads((root/'narration'/p).read_text())['lines']} for p in ['story-lines.json','new-room-voice-plan.json']}
def merge(path,plan,archives):
 dest=root/'public/art'/path
 old=json.loads((dest/'manifest.json').read_text())
 known=plans[plan];existing={c['id']:c for c in old['clips']}
 expected={k:v for k,v in known.items() if k not in existing};seen={}
 for z in archives:
  with zipfile.ZipFile(z) as f:
   m=json.loads(f.read('manifest.json'))
   assert old['reference_sha256']==m['reference_sha256']
   for c in m['clips']:
    k=c['id']
    if k not in expected:continue
    data=f.read(c['file'])
    assert c['file']==k+'.ogg' and c['speaker']=='original-qwen-concierge' and .3<c['seconds']<30,k
    assert digest(data)==c['sha256'] and data[:4]==b'OggS',k
    assert digest(expected[k].encode())==c['text_sha256'],k
    if k in seen:assert seen[k][0]['sha256']==c['sha256'],k
    seen[k]=(c,data)
 assert expected.keys()==seen.keys(),('missing',list(expected.keys()-seen.keys()))
 for k,(c,data) in seen.items():(dest/c['file']).write_bytes(data)
 def duration(c):
  actual=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(dest/c['file'])]))
  assert abs(actual-c['seconds'])<.08,(c['id'],actual,c['seconds'])
 with ThreadPoolExecutor(max_workers=8) as e:list(e.map(duration,[x[0] for x in seen.values()]))
 old['clips']+= [seen[k][0] for k in expected];old['skipped']=[]
 (dest/'manifest.json').write_text(json.dumps(old,ensure_ascii=False,indent=2)+'\n')
 print(path,len(seen),'new; total',len(old['clips']))
merge('voice','story-lines.json',sorted(folder.glob('qwen-v016-story-*.zip')))
merge('question-voice','new-room-voice-plan.json',sorted(folder.glob('qwen-v016-[0-9].zip'))+sorted(folder.glob('qwen-v016-fix-*.zip')))
