"""Live radio/inventory/train HTTP + TV + mobile. No intercepted game state or voice events."""
import os,json,pathlib,socket,subprocess,time,urllib.request,urllib.error
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
JS="""
import {createServer} from './src/server.mjs';import {Game} from './src/game.mjs';
import {loadQuestionVoices} from './src/question-pack.mjs';import {quizBank} from './src/content.mjs';import path from 'node:path';
const voices=await loadQuestionVoices(path.resolve('public'),process.cwd());
const q=quizBank.find(q=>q.text==='Кто снял «Иронию судьбы»?')??quizBank[0];
const g=new Game({seed:'voice-live-real',questions:[q],questionVoices:voices,storyVoices:new Map(),enabledRoomIds:[process.env.QA_ROOM],cinematicTransitions:false,seconds:{question:18,challenge:12}});
await createServer({port:Number(process.env.PORT),game:g});
"""
def run(browser,room):
 with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
 base=f'http://127.0.0.1:{port}';server=subprocess.Popen(['node','--input-type=module','-e',JS],cwd=ROOT,env={**os.environ,'PORT':str(port),'QA_ROOM':room},stdout=subprocess.DEVNULL)
 def api(path,payload=None):
  req=urllib.request.Request(base+'/api/'+path,data=json.dumps(payload).encode() if payload is not None else None,headers={'Content-Type':'application/json'})
  with urllib.request.urlopen(req,timeout=5) as r:return json.load(r)
 def attempt(token,turn,value):
  try:return api('answer',{'token':token,'turn':turn,'value':value})
  except urllib.error.HTTPError as e:return {'error':e.code,'body':json.load(e)}
 def wait(predicate,timeout=90):
  deadline=time.monotonic()+timeout
  while time.monotonic()<deadline:
   s=api('state')
   if predicate(s):return s
   tv.wait_for_timeout(120)
  raise AssertionError(('timeout',room,s.get('phase'),events))
 try:
  for _ in range(90):
   try:api('state');break
   except Exception:time.sleep(.1)
  else:raise AssertionError('Server startup failed')
  tv=browser.new_page(viewport={'width':1280,'height':720});ph=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True);events=[];errors=[];ogg=[]
  tv.on('pageerror',lambda e:errors.append(str(e)));ph.on('pageerror',lambda e:errors.append(str(e)))
  def response(res):
   if res.url.endswith('/api/stage-voice'):events.append({**res.request.post_data_json,'at':time.monotonic(),'response':res.json()})
   if '/question-voice/' in res.url and res.url.endswith('.ogg'):ogg.append((res.url,res.status))
  tv.on('response',response)
  tv.add_init_script("""(()=>{window.qaAudio=[];const Original=window.Audio;window.Audio=function(...args){const a=new Original(...args);if(/(?:question-voice|\\/art\\/voice\\/|sfx-room-train-stop)/.test(args[0]??'')){let clip=args[0];for(const k of ['playing','ended','error','pause'])a.addEventListener(k,()=>qaAudio.push({clip,event:k,t:performance.now(),duration:a.duration,current:a.currentTime}));}return a;};window.Audio.prototype=Original.prototype;})();""")
  tv.goto(base+'/tv'); tv.locator('#sound-toggle').click(); ph.goto(base+'/join');ph.locator('#name').fill('Диспетчер');ph.locator('#join-form button[type=submit]').click();ph.locator('[data-act=start]').wait_for()
  host=ph.evaluate("localStorage.getItem('deadly-new-year-token')");others=[api('join',{'name':'Игрок '+str(x)})['token'] for x in range(2,6)]
  api('config',{'token':host,'rounds':1});api('start',{'token':host})
  # Preparation uses the normal game API. Keep audio off until active radio or
  # inventory preview; the constructor omits story-duration metadata for fast
  # preparation, but active recorded prompt timing and callbacks are untouched.
  def advance():
   s=wait(lambda s:s.get('advanceAfter') is None or s['serverNow']>=s['advanceAfter']);api('next',{'token':host,'turn':s['turn']})
  advance();q=wait(lambda s:s['phase']=='question');wrong=next((x['id'] for x in q['question']['options'] if 'Рязанов' not in x['label']),q['question']['options'][0]['id'])
  for t in [host]+others:assert attempt(t,q['turn'],wrong).get('accepted')
  wait(lambda s:s['phase']=='questionResult');advance();wait(lambda s:s['phase']=='challengeIntro');advance()
  if room=='signal':
   s=wait(lambda s:s['phase']=='challenge');turn=s['turn'];assert s['challenge']['voice'] and s['readUntil']>s['serverNow']
   tv.locator('#voice-toggle').click();ph.locator('.radio-pair-controller').wait_for();tv.locator('#signal-display').wait_for()
   seen={};read=[];first=None;ended=None;target=s['challenge']['signal']['target'];pair=[v for v in s['challenge']['signal']['choices'] if v!=target][:2]
   for i,x in enumerate(pair):ph.locator(f'[data-radio-tuner="{i}"] [data-radio-value="{x}"]').tap()
   assert ph.locator('.radio-pair-send').is_disabled();assert tv.locator('#signal-display img').count()==0;assert attempt(host,turn,pair)['error']==409
   while True:
    s=api('state');assert s['phase']=='challenge';sig=s['challenge']['signal'];now=s['serverNow'];reading=now<s['readUntil']
    if reading:assert sig['current'] is None and not sig['ready'];read.append(now)
    if sig['active']:
     if first is None:first=now-s['readUntil'];assert first>=1100
     seen[sig['step']]=sig['current']
    if sig['ready']:ended=now-s['readUntil'];break
    assert ph.locator('.radio-pair-send').is_disabled();tv.wait_for_timeout(120)
   assert len(seen)==5 and read and ended>=12200,(seen,read,ended)
   idx=list(seen.values()).index(target);observed=[seen[idx-1],seen[idx+1]]
   if observed[0]==pair[1]:
    ph.locator(f'[data-radio-tuner="1"] [data-radio-value="{next(x for x in sig["choices"] if x not in [target, pair[0],pair[1],observed[0]])}"]').tap()
   ph.locator(f'[data-radio-tuner="0"] [data-radio-value="{observed[0]}"]').tap();ph.locator(f'[data-radio-tuner="1"] [data-radio-value="{observed[1]}"]').tap()
   ph.locator('.radio-pair-send').click();wait(lambda s:s['answered']==1)
   for t in others:assert attempt(t,turn,observed).get('accepted')
   res=wait(lambda s:s['phase']=='challengeResult');assert all(e['good'] and e['delta']==220 for e in res['result']['entries'])
   print('RADIO:',len(read),'read lock polls; first symbol offset',first,'ms; ready offset',ended,'ms; five observed TV signs; correct five accepted',flush=True)
  elif room=='sequence':
   from itertools import product
   s=wait(lambda s:s['phase']=='challenge');turn=s['turn'];c=s['challenge'];assert c['kind']=='train-dispatch' and c['voice'].endswith('q-aa00c7d1bcfa16c56e89.ogg') and s['deadline']-s['readUntil']==30000
   tv.locator('#voice-toggle').click();ph.locator('.train-controller').wait_for();tv.locator('.train-display').wait_for()
   wait(lambda s:any(e['turn']==turn and e['event']=='start' and e['response'].get('ok') for e in events))
   solution=None
   for starts in product(*(range(c['slots']-t['length']+1) for t in c['trains'])):
    spans=[set(range(a,a+t['length'])) for a,t in zip(starts,c['trains'])]
    if all(t['arrival'][0]<=a+t['length']<=t['arrival'][1] for a,t in zip(starts,c['trains'])) and not any(spans[i]&spans[j] for i in range(3) for j in range(i+1,3)):solution=list(starts);break
   assert solution is not None
   if tv.locator('#sfx-toggle').get_attribute('aria-pressed')!='true':tv.locator('#sfx-toggle').click()
   for i,x in enumerate(solution):ph.locator(f'[data-train-start="{i}:{x}"]').tap()
   assert 'Все три' in ph.locator('#train-plan-status').inner_text();ph.locator('#train-submit').tap();wait(lambda s:s['answered']==1)
   for token in others:assert attempt(token,turn,solution).get('accepted')
   s=api('state');assert s['phase']=='challenge' and s['answered']==5 and s['serverNow']<s['readUntil'] and s['deadline']-s['readUntil']==30000,s
   res=wait(lambda s:s['phase']=='challengeResult');assert all(e['good'] and e['delta']==250 for e in res['result']['entries']) and all(r['delivered']==3 for r in res['result']['meta']['reports'])
   tv.locator('.train-reveal').wait_for()
   deadline=time.monotonic()+12
   while time.monotonic()<deadline and not tv.evaluate("qaAudio.some(a=>a.clip.endsWith('train-stop.ogg')&&a.event==='ended')"):tv.wait_for_timeout(120)
   cue=tv.evaluate("qaAudio.filter(a=>a.clip.endsWith('train-stop.ogg'))");assert len([a for a in cue if a['event']=='playing'])==1 and len([a for a in cue if a['event']=='ended'])==1,cue
   assert abs(cue[-1]['duration']-.29)<.02,cue
   # Compare actual public flag animation timeline to audio onset (allow
   # Chromium scheduling and lag, not an earlier unrelated SFX).
   delta=tv.evaluate("()=>{const f=document.querySelector('.train-result-flag'),a=f.getAnimations()[0],p=qaAudio.find(a=>a.clip.endsWith('train-stop.ogg')&&a.event==='playing');return p.t-(a.startTime+a.effect.getTiming().delay)}")
   assert -150<=delta<=350,delta
   print('TRAIN: five valid phone answers accepted but held until spoken prompt completes; 30s preserved; clockwork effect vs visible flag',round(delta),'ms, one real decode',flush=True)
  elif room=='logic':
   s=wait(lambda s:s['phase']=='challenge');turn=s['turn'];c=s['challenge'];assert c['kind']=='keylock' and c['voice'].endswith('q-936bdd1113df0eaf35d6.ogg') and s['deadline']-s['readUntil']==12000
   tv.locator('#voice-toggle').click();ph.locator('.keylock-phone').wait_for();tv.locator('.keylock-stage').wait_for()
   wait(lambda s:any(e['turn']==turn and e['event']=='start' and e['response'].get('ok') for e in events))
   def solve(i,path):
    if i==4:return path
    for key in c['keys']:
     if key['id'] not in path and all(key['shape'][f]==v for f,v in c['locks'][i]['rules']):
      result=solve(i+1,path+[key['id']])
      if result:return result
    return None
   solution=solve(0,[]);assert solution and len(set(solution))==4
   for i,key in enumerate(solution):ph.locator(f'[data-keylock-key="{key}"]').tap();ph.locator(f'[data-keylock-lock="{i}"]').tap()
   ph.locator('#keylock-send').tap();wait(lambda s:s['answered']==1)
   for token in others:assert attempt(token,turn,solution).get('accepted')
   pending=api('state')
   if pending['phase']=='challenge':assert pending['answered']==5 and pending['deadline']-pending['readUntil']==12000
   res=wait(lambda s:s['phase']=='challengeResult');assert all(e['good'] and e['delta']==240 for e in res['result']['entries']) and res['result']['meta']['witness']['matched']==4
   print('KEYLOCK: actual four-key assignment through phone, five accepted, full input time after spoken prompt, authoritative 240 points each',flush=True)
  else:
   s=wait(lambda s:s['phase']=='preview');turn=s['turn'];tv.locator('#voice-toggle').click();ph.locator('#inventory-plus').wait_for();tv.locator('.inventory-open').wait_for()
   assert tv.locator('.inventory-item').count()==0;assert tv.locator('[data-inventory-progress]').inner_text()=='Опись сейчас начнётся'
   seen={};count=0;lead=[];first=None
   while True:
    s=api('state')
    if s['phase']!='preview':break
    c=s['challenge'];ps=api('state?token='+host)['challenge'];assert not ps.get('batch') and not ps.get('batches') and not ps.get('target')
    elapsed=s['serverNow']-s['phaseStarted']
    if c['lead']:
     assert elapsed<2000 and c['batch'] is None;lead.append(elapsed)
     assert ph.locator('#inventory-send').count()==0
    elif c['batch']['index'] not in seen:
     if first is None:first=elapsed
     b=c['batch'];seen[b['index']]=b['total'];n=sum(x['name']==c['targetItem']['name'] for x in b['items']);count+=n
     for _ in range(n):ph.locator('#inventory-plus').tap()
    tv.wait_for_timeout(120)
   assert lead and first>=2000 and len(seen)==next(iter(seen.values())),(lead,first,seen)
   s=wait(lambda s:s['phase']=='challenge');turn=s['turn'];assert s['challenge']['voice'] and s['readUntil']
   wait(lambda s:any(e['turn']==turn and e['event']=='start' and e['response'].get('ok') for e in events))
   ph.locator('#inventory-send').wait_for();assert int(ph.locator('#inventory-number').input_value())==count
   ph.locator('#inventory-send').tap();wait(lambda s:s['answered']==1)
   for t in others:assert attempt(t,turn,count).get('accepted')
   s=api('state');assert s['phase']=='challenge' and s['answered']==5 and s['serverNow']<s['readUntil'],s
   res=wait(lambda s:s['phase']=='challengeResult');assert res['result']['meta']['count']==count and all(e['good'] and e['delta']==250 for e in res['result']['entries'])
   print('INVENTORY:',first,'ms first batch; counted',count,'targets across',len(seen),'observed batches; 5 rapid answers held until active voice done',flush=True)
  active=[e for e in events if e['turn']==turn and e['kind']=='primary'];start=next(e for e in active if e['event']=='start');done=next(e for e in active if e['event']=='done');assert start['response'].get('ok') and done['response'].get('ok'),active
  audio=tv.evaluate('qaAudio');assert ogg and all(status==200 or status==206 for url,status in ogg),ogg
  activeClip={'sequence':'q-aa00c7d1bcfa16c56e89.ogg','logic':'q-936bdd1113df0eaf35d6.ogg'}.get(room,'question-voice')
  played=[a for a in audio if a['event']=='playing' and activeClip in a['clip']];finished=[a for a in audio if a['event']=='ended' and activeClip in a['clip']];assert played and finished and not any(a['event']=='error' for a in audio),audio
  assert 0<finished[0]['duration'] and abs(finished[0]['current']-finished[0]['duration'])<.2,audio
  active_clips=set()
  for a in audio:
   if a['event']=='playing':assert not active_clips,(a,active_clips);active_clips.add(a['clip'])
   elif a['event'] in ['pause','ended','error']:active_clips.discard(a['clip'])
  assert not errors,errors
  print(room,'actual audio decoded duration',round(finished[0]['duration'],3),'s; callbacks',round(done['at']-start['at'],3),'s; no overlapping narrator clips',flush=True)
 finally:
  try:tv.close();ph.close()
  except:pass
  server.terminate();server.wait(timeout=10)
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 for room in os.environ.get('MECHANICS_VOICE_IDS','signal,estimate,sequence,logic').split(','):run(browser,room)
 browser.close()
