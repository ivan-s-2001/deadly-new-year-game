"""Install only complete, verified, text-matched synthesis batches.
Usage: python scripts/merge-director-voices.py [artifact-folder] [--story-only]
The existing 192 question/name recordings are preserved byte-for-byte.
"""
import argparse,hashlib,json,math,subprocess,zipfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
P=argparse.ArgumentParser()
P.add_argument('folder',nargs='?',default='voice-artifacts/director-v2')
P.add_argument('--story-only',action='store_true')
a=P.parse_args();root=Path(__file__).resolve().parents[1];folder=root/a.folder
def prepare(prefix,plan):
    known={x['id']:x['text'] for x in json.loads((root/'narration'/plan).read_text())['lines']}
    seen={};blobs={};base=None
    for zpath in sorted(folder.glob(prefix+'-*.zip')):
        with zipfile.ZipFile(zpath) as z:
            m=json.loads(z.read('manifest.json'));base=m
            for c in m['clips']:
                id=c['id'];assert id in known and id not in seen,(prefix,id)
                assert c['file']==id+'.ogg' and c['speaker']=='original-qwen-concierge',id
                data=z.read(c['file'])
                assert data[:4]==b'OggS' and hashlib.sha256(data).hexdigest()==c['sha256'],id
                assert hashlib.sha256(known[id].encode()).hexdigest()==c['text_sha256'],id
                assert .3<float(c['seconds'])<30,id
                seen[id]=c;blobs[id]=data
    assert seen.keys()==known.keys(),(prefix,'missing',sorted(known.keys()-seen.keys()),'unexpected',sorted(seen.keys()-known.keys()))
    return dict(base,clips=[seen[id] for id in known],skipped=[]),blobs
def write(dest,manifest,blobs):
    dest.mkdir(parents=True,exist_ok=True)
    for id,data in blobs.items():(dest/(id+'.ogg')).write_bytes(data)
    def duration(c):
        file=dest/c['file']
        actual=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(file)]).decode().strip())
        assert abs(actual-c['seconds'])<.08,(c['id'],actual,c['seconds'])
        return actual
    with ThreadPoolExecutor(max_workers=8) as ex:times=list(ex.map(duration,[c for c in manifest['clips'] if c['id'] in blobs]))
    (dest/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    print(dest.name,len(blobs),'clips verified, duration',round(min(times),2),'–',round(max(times),2),'s')
story,story_blobs=prepare('qwen-director','story-lines.json')
if a.story_only:write(root/'public/art/voice',story,story_blobs)
else:
    room,room_blobs=prepare('qwen-rooms','room-voice-plan.json')
    old=json.loads((root/'public/art/question-voice/manifest.json').read_text())
    old['clips']=[c for c in old['clips'] if c['id'] not in room_blobs]+room['clips']
    write(root/'public/art/voice',story,story_blobs);write(root/'public/art/question-voice',old,room_blobs)
