"""Record a real LAN game with actual Chromium video and PulseAudio output.
Five simulated participants, one real phone controller, no staged mockups.
Run in Xvfb 1280x720 with a PulseAudio null sink named playtest.
"""
import json, os, pathlib, signal, socket, subprocess, time, urllib.request, tempfile
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
FULL=os.getenv('DEADLY_PLAYTEST_FULL')=='1'
OUT=ROOT/('playtest-full-output' if FULL else 'playtest-output'); OUT.mkdir(exist_ok=True)
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
BASE=f'http://127.0.0.1:{port}'
def req(p,d=None):
    r=urllib.request.Request(BASE+p,data=json.dumps(d).encode() if d is not None else None,headers={'content-type':'application/json'})
    return json.load(urllib.request.urlopen(r,timeout=5))
def state(t=None): return req('/api/state'+('?token='+t if t else ''))
def post(p,t,**d): return req('/api/'+p,{'token':t,**d})
def pause(sec,tokens):
    end=time.monotonic()+sec
    while time.monotonic()<end:
        for t in tokens:state(t)
        time.sleep(min(.45,max(0,end-time.monotonic())))
with tempfile.TemporaryDirectory() as tmp:
    server=subprocess.Popen(['node','src/server.mjs'],cwd=ROOT,env={**os.environ,'PORT':str(port),'DEADLY_CONTENT_DIR':tmp})
    rec=None
    try:
        for _ in range(60):
            try:state();break
            except Exception:time.sleep(.1)
        else:raise RuntimeError('No server')
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=False,args=['--no-sandbox','--kiosk','--window-position=0,0','--window-size=1280,720','--autoplay-policy=no-user-gesture-required'])
            tv=browser.new_page(no_viewport=True)
            window=tv.context.new_cdp_session(tv)
            bounds=window.send('Browser.getWindowForTarget')
            window.send('Browser.setWindowBounds',{'windowId':bounds['windowId'],'bounds':{'windowState':'fullscreen'}})
            # Observe the actual media pipeline without replacing or mixing audio in post.
            tv.add_init_script("""window.__media=[];window.__voiceOverlaps=[];window.__voiceReports=[];const realFetch=window.fetch;window.fetch=function(u,o){const url=String(u),result=realFetch.call(this,u,o);if(url.includes('/api/stage-voice'))result.then(r=>window.__voiceReports.push({body:JSON.parse(o.body),status:r.status,at:Date.now()}));return result;}; const p=HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play=function(){const a=this,src=a.src,voice=/(?:\\/voice\\/|\\/question-voice\\/)/.test(src);if(voice&&window.__media.some(x=>x.a!==a&&/(?:\\/voice\\/|\\/question-voice\\/)/.test(x.src)&&!x.a.paused&&!x.a.ended))window.__voiceOverlaps.push(src);const ret=p.call(a);window.__media.push({src,at:Date.now(),a,phase:document.querySelector('.tv')?.dataset.phase,room:document.querySelector('.stage')?.dataset.room});return ret;};""")
            tv.goto(BASE+'/');tv.locator('.entry-play').click();tv.wait_for_selector('.lobby-stage');tv.locator('#sound-master').click()
            if not tv.evaluate('() => Boolean(document.fullscreenElement)'):tv.locator('#fullscreen').click()
            tv.wait_for_function('() => innerWidth===1280 && innerHeight===720 && outerWidth===1280 && outerHeight===720 && screenX===0 && screenY===0',timeout=15000)
            assert tv.evaluate('() => Array.isArray(window.__media)')
            print('Actual fullscreen geometry:',tv.evaluate('() => ({innerWidth,innerHeight,outerWidth,outerHeight,screenX,screenY,full:!!document.fullscreenElement})'),flush=True)
            phones=pw.chromium.launch(headless=True,args=['--no-sandbox'])
            host=phones.new_page(viewport={'width':390,'height':844});host.goto(BASE+'/join');host.get_by_label('Ваше имя').fill('Гость');host.locator('[data-choose="1"]').click();host.get_by_role('button',name='Присоединиться').click();host.wait_for_selector('[data-act="start"]')
            ht=host.evaluate("localStorage.getItem('deadly-new-year-token')")
            names=['Миша','Дима','Женя','Маша']
            tokens=[ht]+[req('/api/join',{'name':name,'avatar':i})['token'] for i,name in enumerate(names,2)]
            bank=req('/api/editor/bank')['pack'];questions={q['text']:q for q in bank['quiz']+bank['final']}
            post('config',ht,automatic=not FULL,seed='director-full' if FULL else 'adaptive-playtest-7',**({'rounds':15} if FULL else {}))
            room_bank=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {orders,words,bluffs,logic,sequences,estimates} from './src/content.mjs';console.log(JSON.stringify({orders,words,bluffs,logic,sequences,estimates}));"],cwd=ROOT))
            tv.bring_to_front();tv.wait_for_function("() => document.querySelectorAll('.guest').length===5")
            tv.screenshot(path=str(OUT/'expected-lobby.png'));
            logfile=(OUT/'capture.log').open('w')
            rec=subprocess.Popen(['ffmpeg','-hide_banner','-y','-thread_queue_size','1024','-f','x11grab','-draw_mouse','0','-framerate','30','-video_size','1280x720','-i',os.environ['DISPLAY'],'-thread_queue_size','1024','-f','pulse','-i','playtest.monitor','-c:v','libx264','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-af','alimiter=limit=0.95','-movflags','+faststart',str(OUT/'DeadlyNewYear-playtest.mp4')],stdin=subprocess.PIPE,stdout=logfile,stderr=logfile)
            start=time.monotonic();epoch=round(time.time()*1000);phases=[];seen=[];preview_seen=[];expected_prompt_voices=[]
            def linger_voice(turn,minimum=2.2):
                pause(minimum,tokens)
                # Wait until audible speech naturally ends, including chained nickname/response.
                quiet=0
                for _ in range(160):
                    active=tv.evaluate(r"""() => window.__media.some(x => /(?:\/voice\/|\/question-voice\/)/.test(x.src)&&!x.a.paused&&!x.a.ended)""")
                    quiet=quiet+1 if not active else 0
                    if quiet>=3:break
                    pause(.25,tokens)
                pause(.8,tokens)
            def wait_reading(turn,after=1.0):
                # The actual TV callback may move readUntil while speech is
                # playing. Keep polling, not sleeping until the watchdog.
                while True:
                    current=state()
                    if current['turn']!=turn:return
                    if not current.get('readUntil') or current['serverNow']>=current['readUntil']:break
                    pause(.25,tokens)
                pause(after,tokens)
            pause(2,tokens);assert rec.poll() is None,'FFmpeg stopped: see capture.log';post('start',ht)
            for _ in range(230):
                s=state();p=s['phase'];turn=s['turn'];phases.append({'phase':p,'turn':turn,'second':round(time.monotonic()-start,2),'room':(s.get('challenge') or {}).get('room',{}).get('id')})
                tv.wait_for_selector(f'.tv[data-phase="{p}"]')
                if p=='transition':
                    phases[-1]['shot']=s['transition']['kind']
                    assert s['question'] is None and s['challenge'] is None
                    while state()['phase']=='transition':pause(.2,tokens)
                    continue
                if p=='complete':
                    linger_voice(turn,8.6);break
                if p in ['questionIntro','questionResult','challengeIntro','challengeResult','finalIntro','finalResult','tieIntro','tieResult']:
                    if p=='challengeIntro':seen.append(s['challenge']['room']['id'])
                    linger_voice(turn,3.8 if p.endswith('Result') else 2.6)
                    fresh=state();pause(max(0,(fresh.get('advanceAfter') or 0)-fresh['serverNow'])/1000+.2,tokens);post('next',ht);continue
                if p=='preview':
                    preview_seen=s['challenge']['preview']
                    while state()['phase']=='preview':pause(.25,tokens)
                    continue
                if p in ['question','finalQuestion']:
                    wait_reading(turn,1.3)
                    for i,t in enumerate(tokens):
                        if state()['phase']!=p:break
                        if p=='question' and s['round']==1 and i==0:pause(2.5,tokens)
                        if p=='question' and s['round']==1 and i==4:pause(max(0,(s['deadline']-state()['serverNow'])/1000-3.5),tokens)
                        options=s['question']['options'];correct=questions[s['question']['text']]['correct'];good=(p=='question' and s['round']>1 and i==0) or (p=='finalQuestion' and (i==3 or i==0 and s['finalRound']==1));value=correct if good else next(o['id'] for o in options if o['id']!=correct)
                        if i==0:
                            host.wait_for_selector('[data-value]');host.locator(f'[data-value="{value}"]').click();host.wait_for_selector('.waiting')
                        else:post('answer',t,turn=turn,value=value)
                        pause(.65 if i<4 else .15,tokens)
                    continue
                if p=='tieQuestion':
                    for i,t in enumerate(tokens):
                        if state(t)['me']['canTie'] and state()['phase']==p:post('answer',t,turn=turn,value=min(s['tie']['max'],s['tie']['min']+i))
                    continue
                if p in ['challenge','bluffVote']:
                    c=s['challenge'];rid=c['room']['id'];
                    if c.get('voice'):expected_prompt_voices.append(c['voice'])
                    wait_reading(turn,2.5)
                    for i,t in enumerate(tokens):
                        now=state(t)
                        if now['phase']!=p:break
                        if p=='bluffVote':
                            truth=next(x['truth'] for x in room_bank['bluffs'] if x['term']==c['term']); choices=[x for x in c['choices'] if x['id']!=now['challenge'].get('own')];val=next((x['id'] for x in choices if (x['label']==truth)==(i==0)),choices[0]['id'])
                        elif rid=='memory':val=next(x for x in c['choices'] if (x in preview_seen)==(i==0))
                        elif rid=='boxes':val=(max if i==0 else min)(c['choices'],key=lambda x:x['value'])['id']
                        elif rid=='risk':val=1 if i==0 else 3
                        elif rid=='unique':val=c['choices'][i%len(c['choices'])]
                        elif rid=='auction':val=min(i,now['challenge']['maxBid'])
                        elif rid=='order':val=next(x['items'] for x in room_bank['orders'] if x['prompt']==c['prompt']) if i==0 else c['choices']
                        elif rid=='word':val=next(x['answer'] for x in room_bank['words'] if x['clue']==c['prompt']) if i==0 else 'Труп'
                        elif rid=='bluff':val=['Старинное проклятье на оливье','Человека замели снегом','Советский сорт конфет','Тайное имя консьержа','Гость, который не платит'][i]
                        elif rid in ['logic','sequence']:
                            bank=room_bank['logic' if rid=='logic' else 'sequences']; correct=next(x['correct'] for x in bank if x['text']==c['prompt']);val=correct if i==0 else next(x['id'] for x in c['choices'] if x['id']!=correct)
                        elif rid=='estimate':val=min(c['max'],next(x['target'] for x in room_bank['estimates'] if x['prompt']==c['prompt'])+i)
                        elif rid=='dial':val=''.join(preview_seen) if i==0 else '0'*c['digits']
                        elif rid=='route':
                            cells={x['id']:x for x in c['cells']};start_cell=c['start'];goal=c['goal'];queue=[[start_cell]];path=[start_cell]
                            while queue:
                                path=queue.pop(0)
                                if path[-1]==goal:break
                                if len(path)>c['maxSteps']:continue
                                a=cells[path[-1]]
                                queue.extend(path+[b['id']] for b in cells.values() if b['type']!='blocked' and b['id'] not in path and abs(a['row']-b['row'])+abs(a['col']-b['col'])==1)
                            val=path if i==0 else [start_cell]
                        elif rid=='receipt':
                            from itertools import combinations
                            choices=c['items'];solution=next(list(x['id'] for x in combo) for n in range(1,len(choices)+1) for combo in combinations(choices,n) if sum(x['value'] for x in combo)==c['target'])
                            val=solution if i==0 else [choices[i%len(choices)]['id']]
                        elif rid=='signal':
                            if i==0:
                                while state()['phase']==p and state()['challenge']['signal']['current']!=state()['challenge']['signal']['target']:pause(.12,tokens)
                                if state()['phase']!=p:break
                            val='catch'
                        else:raise RuntimeError(rid)
                        post('answer',t,turn=turn,value=val);pause(.6,tokens)
                    continue
                raise RuntimeError(p)
            else:raise RuntimeError('Game did not finish')
            if FULL:
                assert len(seen)==15 and len(set(seen))==15 and s['finalReason']=='limit',seen
                assert len(expected_prompt_voices)>=6,expected_prompt_voices
            else:
                assert 3<=len(seen)<=15 and s['finalReason'] in ['one','none','limit'],seen
                assert s['finalRound']<=8,s['finalRound']
                assert s['result']['entries'][0]['name'],s['result']
            assert len([x for x in s['result']['entries'] if x['rank']==1])==1
            media=tv.evaluate("""() => window.__media.map(x=>({src:new URL(x.src).pathname,at:x.at,seconds:x.a.duration||0,played:x.a.currentTime,ended:x.a.ended,phase:x.phase,room:x.room}))""")
            for category in ['/art/audio/amb-','/art/audio/sfx-','/art/voice/','/art/question-voice/q-','/art/question-voice/n-','/art/audio/sfx-tick','/art/audio/sfx-horror-']:
                assert any(x['src'].startswith(category) and x['played']>.1 for x in media),category
            assert not tv.evaluate('window.__voiceOverlaps'),tv.evaluate('window.__voiceOverlaps')
            reports=tv.evaluate('window.__voiceReports');assert len(reports)>=20 and all(x['status']==200 for x in reports),reports
            starts={(x['body']['turn'],x['body']['kind']) for x in reports if x['body']['event']=='start'};ends={(x['body']['turn'],x['body']['kind']) for x in reports if x['body']['event']=='done'};assert starts==ends,(starts-ends,ends-starts)
            for url in expected_prompt_voices:assert any(x['src']==url and x['played']>=x['seconds']-.3 and x['played']>.3 for x in media),(url,'prompt not finished')
            (OUT/'playtest.json').write_text(json.dumps({'captureEpoch':epoch,'rooms':seen,'phases':phases,'media':media,'voiceReports':reports,'winner':s['result']['entries'][0]['name'],'automatic':s['automatic'],'finalReason':s['finalReason'],'finalRounds':s['finalRound']},ensure_ascii=False,indent=2))
            rec.stdin.write(b'q\n');rec.stdin.flush();assert rec.wait(timeout=45)==0
            rec=None;logfile.close();browser.close();phones.close()
            movie=OUT/'DeadlyNewYear-playtest.mp4'
            probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,duration','-of','json',str(movie)]))
            assert {x['codec_type'] for x in probe['streams']}=={'audio','video'},probe
            logs=subprocess.run(['ffmpeg','-hide_banner','-i',str(movie),'-vn','-af','volumedetect','-f','null','-'],capture_output=True,text=True,check=True).stderr
            import re
            mean=re.search(r'mean_volume: (-?[0-9.]+) dB',logs)
            assert mean and float(mean.group(1))>-45,logs[-1000:]
            # A real desktop capture must match the browser's visible content, not
            # include chrome or clip the row of scores at the bottom of the screen.
            from PIL import Image,ImageChops,ImageStat
            first=OUT/'captured-lobby.png'
            subprocess.run(['ffmpeg','-v','error','-y','-ss','1','-i',str(movie),'-frames:v','1',str(first)],check=True)
            expected=Image.open(OUT/'expected-lobby.png').convert('RGB');actual=Image.open(first).convert('RGB')
            assert expected.size==actual.size==(1280,720),(expected.size,actual.size)
            for box in [(0,0,1280,55),(0,665,1280,720)]:
                diff=ImageStat.Stat(ImageChops.difference(expected.crop(box),actual.crop(box))).mean
                assert sum(diff)/3<24,('browser chrome or cropped screen detected',box,diff)
            print('Fullscreen recording edges verified.',flush=True)

    finally:
        if rec is not None:
            rec.send_signal(signal.SIGINT);rec.wait(timeout=30)
        server.terminate();server.wait(timeout=10)
