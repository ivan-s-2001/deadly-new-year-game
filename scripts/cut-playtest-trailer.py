"""Cut a concise trailer from the real, full-session recording.
No replacement narration, no stock visuals, no added music.
Use known phase/voice timestamps to preserve real jokes and reveal beats.
"""
import json,pathlib,subprocess,tempfile,statistics,re
source=pathlib.Path('full-recording/DeadlyNewYear-playtest.mp4')
meta=json.loads(pathlib.Path('full-recording/playtest.json').read_text())
phases=meta['phases'];epoch=meta['captureEpoch']
video_length=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(source)]))
media=meta['media']
# Early captures used Python's monotonic clock for phase times and browser
# wall-clock media times. A hosted runner clock jump can make those diverge.
# For the already-recorded v0.1.15 session, all 56 audible scene-change
# markers match the corresponding transition sequence exactly. Recover the
# one known discontinuity, at the end of the sequence/train challenge,
# using the independently recorded real audio events (not video stretching).
if phases[-1]['second'] > video_length:
    events=[(re.search(r'sfx-shot-(.*)\.ogg$',m['src']).group(1),(m['at']-epoch)/1000)
            for m in media if re.search(r'sfx-shot-(.*)\.ogg$',m['src'])]
    kinds={k for k,t in events}
    markers=[p for p in phases if p.get('shot') in kinds]
    assert len(markers)==len(events) and [p['shot'] for p in markers]==[k for k,t in events], 'cannot align transition anchors'
    offsets=[t-p['second'] for p,(k,t) in zip(markers,events)]
    jumps=[i for i in range(1,len(offsets)) if abs(offsets[i]-offsets[i-1])>5]
    assert len(jumps)==1, ('unexpected clock discontinuities', jumps)
    j=jumps[0]
    prior,following=markers[j-1]['second'],markers[j]['second']
    edges=[p for p in phases if prior<p['second']<following and p['phase']=='challengeResult' and p.get('room')=='sequence']
    assert len(edges)==1, ('unidentifiable capture discontinuity',edges)
    boundary=edges[0]['second']
    correction=statistics.median(offsets[j:])
    assert max(abs(o-correction) for o in offsets[j:])<1.0, 'unstable clock correction'
    assert max(abs(o) for o in offsets[:j])<1.0, 'unexpected early clock difference'
    for p in phases:
        if p['second']>=boundary:p['second']+=correction
    assert 0<phases[-1]['second']<video_length, 'final scene outside real capture'
    print(f'Recovered {correction:.3f}s clock jump using {len(events)} actual audio anchors.')
assert all(0<=p['second']<video_length for p in phases), 'phase outside capture'
assert all(a['second']<=b['second'] for a,b in zip(phases,phases[1:])), 'phase order broken'
def bounds(phase,room=None):
    idx=next(i for i,p in enumerate(phases) if p['phase']==phase and (room is None or room==p.get('room')))
    return phases[idx]['second'],phases[idx+1]['second'] if idx+1<len(phases) else video_length
def choose_voice(phase,room=None,maximum=12):
    a,b=bounds(phase,room)
    clips=[m for m in media if '/voice/' in m['src'] and m.get('phase')==phase and (room is None or m.get('room')==room) and m['seconds']<=maximum and a<=((m['at']-epoch)/1000)<b]
    if not clips:return a+.35,min(3,b-a-.35)
    c=clips[0];t=max(a,(c['at']-epoch)/1000-.12);return t,min(c['seconds']+.5,b-t)
def shot(kind,length):
    a=next(p['second'] for p in phases if p.get('shot')==kind); return a+.1,length
def action(phase,room,start=0.25,length=3):
    a,b=bounds(phase,room)
    return a+start,min(length,b-a-start)
def after_voice(phase,room,offset=.35,length=3):
    a,b=bounds(phase,room)
    endings=[(m['at']-epoch)/1000+m['seconds'] for m in media if '/question-voice/' in m['src'] and m.get('phase')==phase and m.get('room')==room and a<=((m['at']-epoch)/1000)<b]
    start=max(a,max(endings,default=a))+offset
    # Public read lock may outlast the file by a small callback padding. If
    # the action ended rapidly, use the actual last visible gameplay beat.
    if b-start<1.2:start=max(a,b-min(length,b-a))
    return start,min(length,b-start)
clips=[(0,2.0),shot('arrival',3.3),choose_voice('questionIntro',maximum=15),
       shot('corridor',3.4),action('preview','memory',.3,3.8),
       action('preview','dial',.3,2.8),action('challenge','route',.4,2.4),action('challengeResult','receipt',1.2,2.8),
       action('challengeResult','boxes',.8,3.1),
       action('challengeResult','risk',.6,3.2),
       after_voice('challenge','signal',1.35,3.8),
       action('preview','estimate',2.45,3.1),after_voice('challenge','order',.3,2.7),
       action('challengeResult','snowball',.65,3.0),
       action('challengeResult','garland',.45,2.8),
       action('challenge','word',1.0,2.6),
       action('bluffVote','bluff',1.2,3.2),
       action('challengeResult','unique',.6,2.9),
       action('challengeResult','auction',.7,2.7),
       action('challenge','sequence',1.8,2.8),action('challengeResult','logic',.3,2.6),
       shot('finale',3.4),action('finalQuestion',None,1.0,3.2),shot('verdict',2.4),
       choose_voice('complete',maximum=15)]
with tempfile.TemporaryDirectory() as tmp:
    temp=pathlib.Path(tmp);files=[]
    for i,(start,duration) in enumerate(clips):
        assert duration>1,(i,start,duration)
        out=temp/f'{i:02}.mp4';d=min(duration,video_length-start-.05)
        assert 0<=start<video_length and d>1,(i,start,d,video_length)
        # Gentle 100–180 ms punctuation between scenes; preserve real sound.
        vf=f'fade=t=in:st=0:d=0.10,fade=t=out:st={max(.1,d-.14):.3f}:d=0.14'
        af=f'afade=t=in:st=0:d=0.08,afade=t=out:st={max(.08,d-.18):.3f}:d=0.18'
        subprocess.run(['ffmpeg','-v','error','-y','-ss',str(start),'-i',str(source),'-t',str(d),'-vf',vf,'-af',af,'-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-ar','48000',str(out)],check=True)
        files.append(out)
    listing=temp/'list.txt';listing.write_text(''.join("file '"+str(x)+"'\n" for x in files))
    subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',str(listing),'-c','copy','-movflags','+faststart','DeadlyNewYear-trailer.mp4'],check=True)
print('Trailer from real 17-room recording; no synthetic montage or overdub.')
