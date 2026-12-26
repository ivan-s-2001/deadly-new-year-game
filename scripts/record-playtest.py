"""Record a real LAN game with actual Chromium video and PulseAudio output.
Five simulated participants, one real phone controller, no staged mockups.
Run in Xvfb 1280x720 with a PulseAudio null sink named playtest.
"""
import json, os, pathlib, signal, socket, subprocess, time, urllib.request, tempfile
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'playtest-output'; OUT.mkdir(exist_ok=True)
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
            tv=browser.new_page(viewport={'width':1280,'height':720})
            # Observe the actual media pipeline without replacing or mixing audio in post.
            tv.add_init_script("""window.__media=[]; const p=HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play=function(){const a=this; const ret=p.call(a); window.__media.push({src:a.src,at:Date.now(),a}); return ret;};""")
            tv.goto(BASE+'/');tv.locator('.entry-play').click();tv.wait_for_selector('.lobby-stage');tv.locator('#sound-master').click()
            tv.locator('#fullscreen').click();tv.wait_for_timeout(1200)
            phones=pw.chromium.launch(headless=True,args=['--no-sandbox'])
            host=phones.new_page(viewport={'width':390,'height':844});host.goto(BASE+'/join');host.get_by_label('Ваше имя').fill('Гость');host.locator('[data-choose="1"]').click();host.get_by_role('button',name='Присоединиться').click();host.wait_for_selector('[data-act="start"]')
            ht=host.evaluate("localStorage.getItem('deadly-new-year-token')")
            names=['Саша','Полина','Тестостерон300х','Наташа']
            tokens=[ht]+[req('/api/join',{'name':name,'avatar':i})['token'] for i,name in enumerate(names,2)]
            bank=req('/api/editor/bank')['pack'];questions={q['text']:q for q in bank['quiz']+bank['final']}
            post('config',ht,rounds=4,seed='playtest-10')
            tv.bring_to_front();tv.wait_for_function("document.querySelectorAll('.guest').length===5")
            logfile=(OUT/'capture.log').open('w')
            rec=subprocess.Popen(['ffmpeg','-hide_banner','-y','-thread_queue_size','1024','-f','x11grab','-draw_mouse','0','-framerate','30','-video_size','1280x720','-i',os.environ['DISPLAY'],'-thread_queue_size','1024','-f','pulse','-i','playtest.monitor','-c:v','libx264','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-af','alimiter=limit=0.95','-movflags','+faststart',str(OUT/'DeadlyNewYear-playtest.mp4')],stdin=subprocess.PIPE,stdout=logfile,stderr=logfile)
            start=time.monotonic();phases=[];seen=[]
            def linger_voice(turn,minimum=2.2):
                pause(minimum,tokens)
                # Wait until audible speech naturally ends, including chained nickname/response.
                for _ in range(110):
                    active=tv.evaluate(r"""() => window.__media.some(x => /(?:\/voice\/|\/question-voice\/)/.test(x.src)&&!x.a.paused&&!x.a.ended)""")
                    if not active:break
                    pause(.25,tokens)
                pause(.8,tokens)
            pause(2,tokens);post('start',ht)
            for _ in range(100):
                s=state();p=s['phase'];turn=s['turn'];phases.append({'phase':p,'turn':turn,'second':round(time.monotonic()-start,2),'room':(s.get('challenge') or {}).get('room',{}).get('id')})
                tv.wait_for_selector(f'.tv[data-phase="{p}"]')
                if p=='complete':
                    linger_voice(turn,5);break
                if p in ['questionIntro','questionResult','challengeIntro','challengeResult','finalIntro','finalResult','tieIntro','tieResult']:
                    if p=='challengeIntro':seen.append(s['challenge']['room']['id'])
                    linger_voice(turn,3.8 if p.endswith('Result') else 2.6)
                    post('next',ht);continue
                if p=='preview':
                    while state()['phase']=='preview':pause(.25,tokens)
                    continue
                if p in ['question','finalQuestion']:
                    pause(max(0,(s.get('readUntil') or s['serverNow'])-s['serverNow'])/1000+1.3,tokens)
                    for i,t in enumerate(tokens):
                        if state()['phase']!=p:break
                        if p=='question' and s['round']==1 and i==4:pause(max(0,(s['deadline']-state()['serverNow'])/1000-3.5),tokens)
                        options=s['question']['options'];correct=questions[s['question']['text']]['correct'];value=next(o['id'] for o in options if o['id']!=correct) if p=='question' and s['round']==1 else options[(i+s['round'])%len(options)]['id']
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
                    c=s['challenge'];rid=c['room']['id'];pause(max(2.5,(s.get('readUntil') or s['serverNow'])/1000-s['serverNow']/1000+1.0),tokens)
                    for i,t in enumerate(tokens):
                        now=state(t)
                        if now['phase']!=p:break
                        if p=='bluffVote':val=next(x['id'] for x in c['choices'] if x['id']!=now['challenge'].get('own'))
                        elif rid=='memory':val=c['choices'][i%len(c['choices'])]
                        elif rid=='boxes':val=c['choices'][i%len(c['choices'])]['id']
                        elif rid in ['risk','unique']:val=c['choices'][i%len(c['choices'])]
                        elif rid=='auction':val=min(i,now['challenge']['maxBid'])
                        elif rid=='order':val=c['choices']
                        elif rid=='word':val='Снег'
                        elif rid=='bluff':val=['Старинное проклятье на оливье','Человека замели снегом','Советский сорт конфет','Тайное имя консьержа','Гость, который не платит'][i]
                        elif rid in ['logic','sequence']:val=c['choices'][i%len(c['choices'])]['id']
                        elif rid=='estimate':val=min(c['max'],c['min']+i*10)
                        elif rid=='signal':val='catch'
                        else:raise RuntimeError(rid)
                        post('answer',t,turn=turn,value=val);pause(.6,tokens)
                    continue
                raise RuntimeError(p)
            else:raise RuntimeError('Game did not finish')
            assert len(seen)==4 and 'memory' in seen and 'boxes' in seen,seen
            assert len([x for x in s['result']['entries'] if x['rank']==1])==1
            media=tv.evaluate("""() => window.__media.map(x=>({src:new URL(x.src).pathname,at:x.at,seconds:x.a.duration||0,played:x.a.currentTime,ended:x.a.ended}))""")
            for category in ['/art/audio/amb-','/art/audio/sfx-','/art/voice/','/art/question-voice/q-','/art/question-voice/n-','/art/audio/sfx-tick','/art/audio/sfx-horror-']:
                assert any(x['src'].startswith(category) and x['played']>.1 for x in media),category
            (OUT/'playtest.json').write_text(json.dumps({'rooms':seen,'phases':phases,'media':media,'winner':s['result']['entries'][0]['rank']},ensure_ascii=False,indent=2))
            rec.stdin.write(b'q\n');rec.stdin.flush();assert rec.wait(timeout=45)==0
            rec=None;logfile.close();browser.close();phones.close()
            movie=OUT/'DeadlyNewYear-playtest.mp4'
            probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,duration','-of','json',str(movie)]))
            assert {x['codec_type'] for x in probe['streams']}=={'audio','video'},probe
            logs=subprocess.run(['ffmpeg','-hide_banner','-i',str(movie),'-vn','-af','volumedetect','-f','null','-'],capture_output=True,text=True,check=True).stderr
            import re
            mean=re.search(r'mean_volume: (-?[0-9.]+) dB',logs)
            assert mean and float(mean.group(1))>-45,logs[-1000:]

    finally:
        if rec is not None:
            rec.send_signal(signal.SIGINT);rec.wait(timeout=30)
        server.terminate();server.wait(timeout=10)
