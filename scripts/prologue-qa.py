"""Actual-TV opening and interstitial layout, with actual Game fixtures.
No external images; snapshots outside repo. For audio see --voice."""
import json, os, pathlib, shutil, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent
out=pathlib.Path(os.environ.get('PROLOGUE_OUTPUT','/tmp/deadly-prologue-qa'));out.mkdir(parents=True,exist_ok=True)
voice_mode='--voice' in sys.argv
mute_mode='--mute' in sys.argv
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'0' if voice_mode else '1'},stdout=subprocess.DEVNULL)
def api(path,payload=None):
 req=urllib.request.Request(base+path,data=json.dumps(payload).encode() if payload is not None else None,headers={'Content-Type':'application/json'})
 with urllib.request.urlopen(req,timeout=5) as r:return json.load(r)
def run_voice(browser):
 tv=browser.new_page(viewport={'width':1280,'height':720})
 ph=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 requests=[]
 tv.on('requestfinished',lambda r:requests.append(r.url) if '/art/voice/' in r.url else None)
 tv.goto(base+'/tv');tv.locator('#sound-toggle').click();tv.locator('#voice-toggle').click();tv.locator('#sound-toggle').click()
 ph.goto(base+'/join');ph.locator('#name').fill('Ведущий');ph.locator('#join-form button[type=submit]').click();ph.locator('[data-act=start]').wait_for()
 for i in range(2,6):api('/api/join',{'name':'Игрок '+str(i),'avatar':i})
 ph.locator('[data-act=start]').click()
 tv.locator('.arrival-credit').wait_for();tv.locator('.opening-prologue[data-beat=story]').wait_for(timeout=15000)
 assert tv.locator('.opening-story').is_visible() and not tv.locator('.opening-rules').is_visible()
 assert 'prologue.ogg' in ''.join(requests)
 ph.locator('[data-act=next]').wait_for()
 assert ph.locator('[data-act=next]').is_disabled()
 tv.screenshot(path=str(out/'voice-story.jpg'),type='jpeg',quality=90)
 if mute_mode:
  tv.locator('#sound-toggle').click();tv.locator('#voice-toggle').click();tv.locator('#sound-toggle').click()
  tv.locator('.opening-prologue[data-beat=ready]').wait_for()
  assert tv.locator('.opening-rules').is_visible() and not tv.locator('.opening-story').is_visible()
  print('Opening Mute QA: stopping real story narration restores complete rule summary immediately.')
  tv.close();ph.close();return
 # A late TV reload while voice plays must not hide rules or require a new
 # action from the host. Audio is off until unlock, as on a normal reload.
 late=browser.new_page(viewport={'width':800,'height':600},reduced_motion='reduce')
 late.goto(base+'/tv');late.locator('.opening-prologue').wait_for()
 assert late.locator('.opening-rules').is_visible() and late.locator('.opening-guest').count()==5
 late.close()
 tv.locator('.opening-prologue[data-beat=rules]').wait_for(timeout=35000)
 assert tv.locator('.opening-rules').is_visible() and not tv.locator('.opening-story').is_visible()
 assert 'rule-prologue-adaptive.ogg' in ''.join(requests)
 tv.screenshot(path=str(out/'voice-rules.jpg'),type='jpeg',quality=90)
 tv.locator('.opening-prologue[data-beat=ready]').wait_for(timeout=35000)
 # Server voice callback unlocks actual host control, never a CSS timeout.
 ph.locator('[data-act=next]:enabled').wait_for(timeout=5000)
 ph.locator('[data-act=next]').click()
 tv.locator('.opening-question-corridor').wait_for();tv.locator('.theatrical-quiz').wait_for()
 assert tv.locator('.opening-guest').count()==0
 print('Opening Voice QA: real /tv + /join, 5 players, clips story→rules→ready, phone gate, silent/reduced late TV, corridor→quiz OK')
 tv.close();ph.close()
def fixtures():
 script="""
 import {Game} from './src/game.mjs';
 const a=[];
 for(const n of [5,8]){
  const g=new Game({cinematicTransitions:true,seed:'prologue-'+n});
  const p=Array.from({length:n},(_,i)=>g.join({name:'Очень длинное имя '+(i+1),avatar:i+1}));
  p.forEach((v,i)=>g.edit(v.token,{hat:[1,2,3,4,8][i%5],detail:[5,6,7][i%3]}));
  g.start(p[0].token);a.push({n,kind:'arrival',state:g.publicState()});
  g.setPhase('questionIntro');a.push({n,kind:'opening',state:g.publicState()});
  g.next(p[0].token,g.turn);a.push({n,kind:'corridor',state:g.publicState()});
  for(const [index,kind] of [[1,'question'],[2,'chapter2'],[4,'chapter3']]){
   g.index=index;g.setPhase('questionIntro');a.push({n,kind,state:g.publicState()});
  }
  g.index=0;g.retryQuestion=true;g.setPhase('questionIntro');a.push({n,kind:'retry',state:g.publicState()});
 }
 console.log(JSON.stringify(a));
 """
 return json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=root))
def metric(page,kind,n,elapsed,reduced):
 return page.evaluate("""({kind,n,elapsed,reduced})=>{
 const box=e=>e&&e.getBoundingClientRect().toJSON();
 const v=e=>e&&getComputedStyle(e).visibility!=='hidden'&&Number(getComputedStyle(e).opacity)>.08;
 const overlaps=(a,b)=>a&&b&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>3&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3;
 const fail=[],actors=[...document.querySelectorAll('.opening-guest')],stage=document.querySelector('.stage');
 const within=e=>{const b=box(e);if(b.left<-.5||b.right>innerWidth+.5||b.top<-.5||b.bottom>innerHeight+.5)fail.push('outside '+e.className+JSON.stringify(b))};
 if(kind==='opening'){
  if(actors.length!==n)fail.push('missing cast');
  const groups=Math.ceil(n/3),g=reduced||elapsed>=6600?-1:Math.floor(elapsed/(6600/groups));
  const visibleActors=actors.filter(e=>getComputedStyle(e).display!=='none');
  const expected=g<0?n:Math.min(3,n-g*3);
  if(visibleActors.length!==expected||visibleActors.some(e=>g>=0&&e.dataset.openingGroup!=='g'+g))fail.push('wrong spotlight group'+JSON.stringify([g,expected,visibleActors.length]));
  for(const a of visibleActors){const sprite=a.querySelector('.avatar-layered'),r=box(sprite),name=a.querySelector('.opening-name');if(!sprite||!name||r.height<(g<0?35:100))fail.push('undersized spotlight body/name');else{const svg=sprite.querySelector('.wearable-overlay'),t=svg?.getScreenCTM(),ps=getComputedStyle(sprite,'::before');const x=r.left+parseFloat(ps.left)*(r.width/sprite.offsetWidth),y=r.top+(parseFloat(ps.top)+parseFloat(ps.height))*(r.height/sprite.offsetHeight);if(!t||Math.abs(x-(t.e+Number(sprite.dataset.pinX)*t.a))>2||Math.abs(y-(t.f+Number(sprite.dataset.pinY)*t.d))>2)fail.push('wardrobe or rope misalignment');}}
  const h=box(document.querySelector('.opening-heading')),bottom=box(document.querySelector('.opening-bottom'));
  for(let i=0;i<visibleActors.length;i++){within(visibleActors[i]);if(overlaps(box(visibleActors[i]),h)||overlaps(box(visibleActors[i]),bottom))fail.push('guest overlaps heading/rules');for(let j=i+1;j<visibleActors.length;j++)if(overlaps(box(visibleActors[i]),box(visibleActors[j])))fail.push('guests overlap');}
  const rules=document.querySelector('.opening-rules');within(rules);
  if(!v(rules))fail.push('muted rules missing');
 }
 if(kind==='arrival'){const title=document.querySelector('.arrival-credit');within(title);if(!document.querySelector('.arrival-title').naturalWidth)fail.push('title asset missing')}
 if(kind.startsWith('chapter')){within(document.querySelector('.chapter-text'));within(document.querySelector('.chapter-object'));if(overlaps(box(document.querySelector('.chapter-text')),box(document.querySelector('.chapter-object'))))fail.push('prop overlaps text');}
 if(kind==='question'||kind==='retry')within(document.querySelector('.brief-text'));
 if(kind!=='arrival'&&kind!=='corridor'&&document.querySelector('.door-strip'))fail.push('generic dashboard remains');
 if(document.querySelector('.q-header,.tv-option'))fail.push('quiz leaked into intro');
 if(stage&&stage.scrollHeight-stage.clientHeight>2)fail.push('stage overflow '+(stage.scrollHeight-stage.clientHeight));
 return fail;
 }""",{'kind':kind,'n':n,'elapsed':elapsed,'reduced':reduced})
try:
 for _ in range(80):
  try:api('/api/state');break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  exe=os.environ.get('CHROMIUM_PATH') or (None if pathlib.Path(pw.chromium.executable_path).exists() else shutil.which('chromium'))
  browser=pw.chromium.launch(headless=True,executable_path=exe,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  if voice_mode:run_voice(browser)
  else:
   states=fixtures()
   if os.environ.get('PROLOGUE_ONLY'):states=[s for s in states if s['kind']==os.environ['PROLOGUE_ONLY']]
   for reduced in [False,True]:
    page=browser.new_page(viewport={'width':1920,'height':1080},reduced_motion='reduce' if reduced else 'no-preference')
    sample={}
    def route(r):
     s=dict(sample['state']);now=int(time.time()*1000);elapsed=sample['elapsed']
     duration=(s['deadline'] or s['phaseStarted'])-s['phaseStarted']
     s['phaseStarted']=now-elapsed;s['serverNow']=now
     if s['deadline'] is not None:s['deadline']=s['phaseStarted']+duration
     r.fulfill(status=200,content_type='application/json',body=json.dumps(s))
    page.route('**/api/state',route)
    for f in states:
     for w,h in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
      page.set_viewport_size({'width':w,'height':h})
      beats=[400,2100,3900] if f['kind']=='arrival' else [600,1200] if f['kind']=='corridor' else [700,3500,5600,7200] if f['kind']=='opening' else [2000]
      if reduced:beats=[min(beats),max(beats)] if f['kind']=='opening' else [max(beats)]
      for elapsed in beats:
       sample.update(state=f['state'],elapsed=elapsed)
       page.goto(base+'/tv',wait_until='domcontentloaded');page.locator('.tv').wait_for();page.evaluate('document.fonts.ready');page.wait_for_timeout(160)
       fail=metric(page,f['kind'],f['n'],elapsed,reduced)
       if fail:page.screenshot(path=str(out/'FAILED.jpg'),type='jpeg',quality=90)
       assert not fail,(f['n'],f['kind'],w,h,elapsed,reduced,fail)
       if (w,h) in [(1920,1080),(800,600)] and (not reduced or (w,h)==(800,600)):
        page.screenshot(path=str(out/f"{f['n']}-{f['kind']}-{w}x{h}-{elapsed}-{'reduce' if reduced else 'normal'}.jpg"),type='jpeg',quality=90)
    page.close()
   print('Opening Layout QA: 5/8 long names, 4 formats, arrival 3 beats, muted late reload, chapters, retry, clean corridor, reduced motion; no overlaps or quiz leakage.')
  browser.close()
finally:
 server.terminate();server.wait(timeout=10)
