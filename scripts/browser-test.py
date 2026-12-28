import json,os,subprocess,time,socket,urllib.request,pathlib,shutil,tempfile
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent
out=root/'output';out.mkdir(exist_ok=True)
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
# Use public assets as a synthetic optional pack; never include private portraits in CI.
pack_tmp=tempfile.TemporaryDirectory()
pack=pathlib.Path(pack_tmp.name)
(pack/'manifest.json').write_text(json.dumps({'version':1,'characters':[{'id':i,'label':'Доп. герой '+str(i)} for i in range(9,14)]}),encoding='utf-8')
for i in range(9,14):
 for mood in ['calm','thinking','answered','happy','sad']:
  shutil.copyfile(root/'public/art'/f'avatar-{i-8:02}-{mood}.webp',pack/f'avatar-{i:02}-{mood}.webp')
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_AVATAR_DIR':str(pack),'DEADLY_FAST_TEST':'1'},stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
base=f'http://127.0.0.1:{port}'
def req(path,data=None):
 r=urllib.request.Request(base+path,data=json.dumps(data).encode() if data is not None else None,headers={'content-type':'application/json'});return json.load(urllib.request.urlopen(r,timeout=4))
def state(token=None):return req('/api/state'+('?token='+token if token else ''))
def post(path,token,**data):return req('/api/'+path,{'token':token,**data})
def solve_route(c):
 cells={v['id']:v for v in c['cells']}; queue=[[c['start']]]
 while queue:
  p=queue.pop(0)
  if p[-1]==c['goal']:return p
  if len(p)>c['maxSteps']:continue
  a=cells[p[-1]]
  queue += [p+[b['id']] for b in cells.values() if b['type']!='blocked' and b['id'] not in p and abs(a['row']-b['row'])+abs(a['col']-b['col'])==1]
 raise AssertionError('No valid route')
def solve_receipt(c):
 from itertools import combinations
 for n in range(1,len(c['items'])+1):
  for items in combinations(c['items'],n):
   if sum(v['value'] for v in items)==c['target']:return [v['id'] for v in items]
 raise AssertionError('No valid receipt')
def solve_kitchen(c):
 return [x['id'] for x in c['items'] if (lambda n:n>=1 if c['mode']=='either' else n==1 if c['mode']=='one' else n==2)(sum(t in x['tags'] for t in c['rules']))]
def solve_garland(c):
 masks={'straight':5,'elbow':3,'tee':7,'cross':15};dirs=[(-1,0,1,4),(0,1,2,8),(1,0,4,1),(0,-1,8,2)]
 def orientation(i,incoming,outgoing):
  m=masks[c['tiles'][i]['type']]
  return next((r for r in range(4) if (((m<<r)|(m>>(4-r)))&15)&(incoming|outgoing)==incoming|outgoing),None)
 def visit(i,incoming,used,rot):
  if i==c['goal']:
   r=orientation(i,incoming,2)
   if r is not None:return {**rot,i:r}
  for dr,dc,p,q in dirs:
   row,col=divmod(i,4);a,b=row+dr,col+dc
   if not (0<=a<4 and 0<=b<4):continue
   j=a*4+b
   if j in used:continue
   r=orientation(i,incoming,p)
   if r is not None:
    found=visit(j,q,used|{j},{**rot,i:r})
    if found is not None:return found
  return None
 rot=visit(c['source'],8,{c['source']},{})
 assert rot is not None,c
 return [rot.get(i,t['rotation']) for i,t in enumerate(c['tiles'])]
def solve_keylock(c):
 def walk(i,path):
  if i==4:return path
  for k in c['keys']:
   if k['id'] not in path and all(k['shape'][f]==v for f,v in c['locks'][i]['rules']):
    out=walk(i+1,path+[k['id']])
    if out:return out
  return None
 result=walk(0,[]);assert result;return result
def solve_train(c):
 from itertools import product
 for starts in product(*(range(c['slots']-t['length']+1) for t in c['trains'])):
  spans=[set(range(s,s+t['length'])) for s,t in zip(starts,c['trains'])]
  if all(t['arrival'][0]<=s+t['length']<=t['arrival'][1] for s,t in zip(starts,c['trains'])) and not any(spans[i]&spans[j] for i in range(3) for j in range(i+1,3)):return list(starts)
 raise AssertionError('No valid toy timetable')
def check(page,phase,file=None):
 page.wait_for_function("() => document.body.innerText.length>10")
 page.wait_for_timeout(800)
 if file:page.screenshot(path=str(out/pathlib.Path(file).with_suffix('.jpg')),full_page=False,type='jpeg',quality=92)
 metrics=page.evaluate('''() => {let e=document.querySelector('.tv');let st=document.querySelector('.stage');let cast=document.querySelector('.cast');let de=document.documentElement;return {x:de.scrollWidth,client:de.clientWidth,stage:st?st.getBoundingClientRect().toJSON():null,cast:cast&&getComputedStyle(cast).display!=='none'?cast.getBoundingClientRect().toJSON():null,stageScroll:st?st.scrollHeight:0,stageClient:st?st.clientHeight:0,body:de.scrollHeight,height:de.clientHeight};}''')
 assert metrics['x']<=metrics['client']+1,(phase,metrics)
 if page.locator('.question-stage .q-header h2').count():
  overlap=page.evaluate("() => {const a=document.querySelector('.question-stage .q-header h2').getBoundingClientRect(),b=document.querySelector('.question-stage .question-body').getBoundingClientRect();return Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1?Math.min(a.right,b.right)-Math.max(a.left,b.left):0}")
  assert overlap<=1,(phase,'question text overlaps options',overlap)

 if page.locator('.route-board').count():
  grid=page.locator('.route-board').evaluate("e=>({cols:getComputedStyle(e).gridTemplateColumns.split(' ').length,rows:getComputedStyle(e).gridTemplateRows.split(' ').length,cells:e.querySelectorAll('.route-cell').length})")
  assert grid=={'cols':4,'rows':4,'cells':16},(phase,'route grid dimensions',grid)
 if metrics['stage']:
  numeric=page.locator('.tv-option .label').evaluate_all('''ls=>ls.filter(e=>/^[-+]?\\d+$/.test(e.textContent.trim())).map(e=>({label:e.textContent,height:e.offsetHeight,line:parseFloat(getComputedStyle(e).lineHeight),width:e.clientWidth,scroll:e.scrollWidth}))''')
  assert all(x['height']<=x['line']*1.25 and x['scroll']<=x['width']+2 for x in numeric),(phase,'numeric option wraps',numeric)
 if metrics['stage']:
  assert metrics['stageScroll']<=metrics['stageClient']+3,(phase,'stage overflow',metrics)
  assert metrics['stage']['bottom']<=metrics['height']+2,(phase,'stage bottom',metrics)
 if metrics['stage'] and metrics['cast']:
  assert metrics['stage']['bottom']<=metrics['cast']['top']+2 or metrics['cast']['bottom']<=metrics['stage']['top']+2 or metrics['stage']['right']<=metrics['cast']['left']+2 or metrics['cast']['right']<=metrics['stage']['left']+2,(phase,metrics)
  assert metrics['cast']['bottom']<=metrics['height']+2,(phase,'cast overflow',metrics)
 return metrics
try:
 for n in range(50):
  try: state();break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  exe=os.environ.get('CHROMIUM_PATH') or (None if pathlib.Path(pw.chromium.executable_path).exists() else (shutil.which('chromium') or shutil.which('chromium-browser')));browser=pw.chromium.launch(headless=True,executable_path=exe,args=['--no-sandbox'] if exe else [])
  tv=browser.new_page(viewport={'width':1920,'height':1080});tv.goto(base+'/');tv.wait_for_selector('.entry-play');tv.wait_for_timeout(900);tv.screenshot(path=str(out/'00-main-menu.jpg'),type='jpeg',quality=92);tv.set_viewport_size({'width':1920,'height':1200});tv.wait_for_timeout(200);assert tv.evaluate('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight+2'),tv.evaluate('({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,entry:document.querySelector(".entry").getBoundingClientRect().toJSON()})');tv.screenshot(path=str(out/'00-main-menu-16x10.jpg'),type='jpeg',quality=92);tv.set_viewport_size({'width':1280,'height':720});tv.wait_for_timeout(200);assert tv.evaluate('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight+2'),tv.evaluate('({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,entry:document.querySelector(".entry").getBoundingClientRect().toJSON()})');tv.screenshot(path=str(out/'00-main-menu-720p.jpg'),type='jpeg',quality=92);tv.set_viewport_size({'width':1920,'height':1080});tv.locator('.entry-play').click();tv.wait_for_selector('.lobby-stage');tv.wait_for_selector('#cinema-world .world-layer.visible',state='attached');editor=browser.new_page(viewport={'width':1280,'height':800});editor.goto(base+'/editor');editor.wait_for_selector('.q-list-item');assert editor.locator('.q-list-item').count()>=12;editor.locator('#final-tab').click();assert editor.locator('.q-list-item').count()>=5;editor.screenshot(path=str(out/'00-editor.jpg'),type='jpeg',quality=90);editor.locator('#generate-question').scroll_into_view_if_needed();editor.screenshot(path=str(out/'00-editor-voice.jpg'),type='jpeg',quality=90);editor.close()
  host=browser.new_page(viewport={'width':390,'height':844});host.goto(base+'/join');host.get_by_label('Ваше имя').fill('Игрок 1');assert host.locator('[data-choose]').count()==13;host.locator('[data-choose="9"]').click();host.get_by_role('button',name='Присоединиться').click();host.wait_for_selector('[data-act="start"]');ht=host.evaluate("() => localStorage.getItem('deadly-new-year-token')")
  phone=browser.new_page(viewport={'width':320,'height':640});phone.goto(base+'/join');phone.get_by_label('Ваше имя').fill('Игрок 2');phone.locator('[data-choose="10"]').click();phone.get_by_role('button',name='Присоединиться').click();phone.wait_for_selector('.joined');pt=phone.evaluate("() => localStorage.getItem('deadly-new-year-token')")
  tokens=[ht,pt]+[req('/api/join',{'name':name,'avatar':i})['token'] for i,name in enumerate(['Игрок 3','Игрок 4','Игрок 5'],11)]
  tv.wait_for_function("() => document.querySelectorAll('.guest').length===5");assert [p['avatar'] for p in state()['players']]==[9,10,11,12,13];check(tv,'lobby','01-lobby-1920x1080.png');check(phone,'phone-lobby','02-phone-320.png')
  host.locator('#rounds').select_option('17');host.wait_for_timeout(800);host.get_by_role('button',name='Начать ночь').click();host.wait_for_selector('[data-act="next"]');host.get_by_role('button',name='Далее').click();host.wait_for_selector('[data-value]');tv.wait_for_selector('.question-stage');check(tv,'question','03-question-1920x1080.png');check(host,'phone-question','04-phone-390.png');check(phone,'phone-question-320','05-question-320.png')
  tv.set_viewport_size({'width':1920,'height':1200});check(tv,'question 16:10','06-question-1920x1200.png');tv.set_viewport_size({'width':1280,'height':720});check(tv,'question 720p','07-question-1280x720.png');tv.set_viewport_size({'width':800,'height':600});check(tv,'question 800x600','08-question-800x600.png');tv.set_viewport_size({'width':1920,'height':1080})
  first=state();host.locator('[data-value]').first.click();host.wait_for_selector('.waiting');phone.locator('[data-value]').nth(1).click();phone.wait_for_selector('.waiting');phone.reload();phone.wait_for_selector('.waiting');assert state(pt)['me']['submitted']
  for p in tokens[2:]:post('answer',p,turn=first['turn'],value=first['question']['options'][0]['id'])
  tv.wait_for_selector('.result-content');check(tv,'question-result','09-result.png');check(phone,'phone-result','10-phone-result.png')
  assert tv.locator('.quiz-verdict .scene-actor').count()==5 and tv.locator('.cast').count()==0
  for e in state()['result']['entries']:
   group='ghost' if e['sparks']==0 else 'risk' if e['atRisk'] else 'safe'
   assert tv.locator('[data-verdict="'+group+'"] [data-player="'+e['id']+'"]').count()==1
  seen=[];guard=0;dial_code=None;inventory_count=None;radio_answer=None
  while True:
   s=state();phase=s['phase'];guard+=1;assert guard<290,(phase,seen)
   if phase=='complete':break
   if phase=='transition':
    kind=s['transition']['kind'];assert s['question'] is None and s['challenge'] is None
    tv.wait_for_selector('.tv[data-phase="transition"]',timeout=8000)
    if kind not in ['ready','blackout']:tv.screenshot(path=str(out/('11-shot-'+kind+'.jpg')),type='jpeg',quality=90)
    while state()['phase']=='transition':time.sleep(.12)
    continue
   if phase in ['questionIntro','questionResult','challengeIntro','challengeResult','finalIntro','finalResult','tieIntro','tieResult']:
    if phase=='challengeIntro':
     rid=s['challenge']['room']['id'];seen.append(rid);print('Room',len(seen),rid,flush=True);tv.wait_for_selector('[data-phase="challengeIntro"]');check(tv,phase,'11-intro-'+rid+'.png')
     if rid=='snowball':
      assert tv.locator('.snowball-intro .snowbank').count()==len(s['challenge']['banks']) and tv.locator('.snowball-actor').count()==5
     elif rid=='logic':
      tv.wait_for_selector('.keylock-stage[data-phase="challengeIntro"]')
      assert tv.locator('.keylock-slot').count()==4 and tv.locator('.keylock-tray-key').count()==5 and tv.locator('.keylock-actor').count()==5
      assert tv.locator('.keylock-heading p').inner_text().strip()
     else:assert tv.locator('.intro-visual .intro-object').count()>=1
     if rid=='word':
      assert tv.locator('.envelope-opening').evaluate("e=>getComputedStyle(e).backgroundImage.includes('envelope-opening.webp')")
      tv.wait_for_timeout(1200);tv.screenshot(path=str(out/'11-intro-word-open.jpg'),type='jpeg',quality=92)
      assert tv.locator('.envelope-opening').evaluate("e=>getComputedStyle(e).backgroundPositionX==='100%'")
     tv.wait_for_function("() => [...document.querySelectorAll('.intro-object,.snowball-stage img,.keylock-stage img')].every(e=>e.complete&&e.naturalWidth>0)")
     for width,height in [(1920,1200),(1280,720),(800,600)]:
      tv.set_viewport_size({'width':width,'height':height});check(tv,rid+' briefing '+str(width)+'x'+str(height),'11-intro-'+rid+'-'+str(width)+'x'+str(height)+'.png')
      if rid=='snowball':
       geometry=tv.locator('.snowball-stage').evaluate("e=>{const h=e.querySelector('.snowball-heading').getBoundingClientRect(),f=e.querySelector('.snowball-field').getBoundingClientRect(),a=e.querySelector('.snowball-actors').getBoundingClientRect();return {separated:h.bottom<=f.top+2&&f.bottom<=a.top+2,fit:e.scrollWidth<=e.clientWidth+2,title:h.height,rule:f.height}}")
      elif rid=='logic':
       geometry=tv.locator('.keylock-stage').evaluate("e=>{const h=e.querySelector('.keylock-heading').getBoundingClientRect(),b=e.querySelector('.keylock-cabinet').getBoundingClientRect(),a=e.querySelector('.keylock-actors').getBoundingClientRect(),t=e.querySelector('h2').getBoundingClientRect(),p=e.querySelector('.keylock-heading p').getBoundingClientRect();return {separated:h.bottom<=b.top+2&&b.bottom<=a.top+2,fit:e.scrollWidth<=e.clientWidth+2&&e.scrollHeight<=e.clientHeight+3&&p.height>12,title:t.height,rule:b.height}}")
      else:geometry=tv.locator('.intro-composition').evaluate("""e=>{const a=e.querySelector('.intro-visual').getBoundingClientRect(),b=e.querySelector('.intro-copy').getBoundingClientRect(),h=e.querySelector('h1').getBoundingClientRect(),p=e.querySelector('.intro-rule-paper').getBoundingClientRect();return {separated:a.right<=b.left+1||b.right<=a.left+1,title:h.height,rule:p.height,fit:e.scrollWidth<=e.clientWidth+2}}""")
      assert geometry['separated'] and geometry['fit'] and geometry['title']>20 and geometry['rule']>25,geometry
     tv.set_viewport_size({'width':1920,'height':1080})
    if phase in ['finalIntro','finalResult']:
     tv.wait_for_selector('.road-wide');check(tv,phase,'24-final-'+phase+'-5.jpg')
     assert tv.locator('.road-lane').count()==5
    if phase=='challengeResult':
     rid=s['challenge']['room']['id'];tv.wait_for_selector('[data-phase="challengeResult"]');check(tv,phase,'13-result-'+rid+'.png')
     if rid=='unique':
      assert tv.locator('.door-result.open img.door-art:not(.door-closed)').count()>0
      assert tv.locator('.door-result.open .door-closed').count()==tv.locator('.door-result.open').count()
      tv.wait_for_function("() => [...document.querySelectorAll('.door-result .door-art')].every(e=>e.complete&&e.naturalWidth===360)")
     if rid=='auction':
      assert tv.locator('.gavel-strike').count()==1
      assert 'gavel-strike.webp' in tv.locator('.gavel-strike').evaluate('e=>getComputedStyle(e).backgroundImage')
     if rid in ['word','signal','order','dial','garland','estimate','logic','sequence']:
      assert next(e for e in s['result']['entries'] if e['id']==state(pt)['me']['id'])['good']
     if rid=='logic':
      assert tv.locator('.keylock-slot').count()==4 and tv.locator('.keylock-tray-key').count()==5
      assert s['result']['meta']['witness']['matched']==4
     if rid=='route':
      assert next(e for e in s['result']['entries'] if e['id']==state(pt)['me']['id'])['good']
      assert tv.locator('.route-line polyline').count()==1
     if rid=='receipt':
      assert next(e for e in s['result']['entries'] if e['id']==state(pt)['me']['id'])['good']
      assert tv.locator('.receipt-stamp.good').count()==1
     if rid=='boxes':
      assert tv.locator('.cast').count()==0
      assert tv.locator('.scene-actor').count()==5
      for e in s['result']['entries']:
       assert tv.locator('.scene-actors[data-choice="'+str(e['answer'] or '')+'"] [data-player="'+e['id']+'"]').count()==1
      tv.wait_for_timeout(1600)
      assert tv.locator('.gift-contents').count()==3
      # The lid and base share a transparent registration canvas; a DOM
      # bounding box overlaps the coin even when no painted pixel does.
      # Render both registered sprites with computed transforms and assert
      # that their visible alpha masks don't occlude one another.
      geometry=tv.locator('.gift-layer').evaluate_all((root/'scripts/gift-alpha-geometry.js').read_text())
      assert all(x['coinPixels']>10 and x['overlap']==0 and float(x['content'])>.99 and x['closed']=='hidden' for x in geometry),geometry
      tv.screenshot(path=str(out/'13-result-boxes-open.png'))
     for width,height in [(1920,1200),(1280,720)]:
      tv.set_viewport_size({'width':width,'height':height});check(tv,rid+' '+phase+' '+str(width)+'x'+str(height),'13-result-'+rid+'-'+str(width)+'x'+str(height)+'.png')
     tv.set_viewport_size({'width':1920,'height':1080})
    post('next',ht);continue
   if phase=='preview':
    rid=s['challenge']['room']['id'];tv.wait_for_selector('[data-phase="preview"]')
    if rid=='dial':dial_code=''.join(s['challenge']['preview'])
    if rid=='estimate':
     batches={};phone.wait_for_selector('#inventory-plus')
     while True:
      q=state()
      if q['phase']!='preview':break
      c=q['challenge'];batch=c['batch']
      if batch is None:
       assert c['lead'];time.sleep(.1);continue
      if batch['index'] not in batches:
       n=sum(x['name']==c['targetItem']['name'] for x in batch['items']);batches[batch['index']]=n
       for _ in range(n):phone.locator('#inventory-plus').click()
      time.sleep(.1)
     assert len(batches)==batch['total'],batches
     inventory_count=sum(batches.values());assert not (state(pt).get('challenge') or {}).get('batch')
    else:
     check(tv,'preview','12-preview-'+rid+'.png')
     while state()['phase']=='preview':time.sleep(.12)
    continue
   if phase=='tieQuestion':
    for i,p in enumerate(tokens):
     if state(p)['me'].get('canTie'):post('answer',p,turn=s['turn'],value=min(s['tie']['max'],s['tie']['min']+i))
    continue
   if phase in ['question','finalQuestion']:
    if phase=='finalQuestion' and s['finalRound']==1:
     tv.wait_for_selector('.road-compact');check(tv,phase,'24-final-question-5.jpg')
     assert tv.locator('.road-lane').count()==5
    for p in tokens:
     if state()['phase']==phase and not state(p)['me']['submitted']:post('answer',p,turn=s['turn'],value=s['question']['options'][0]['id'])
    if state()['phase']==phase:time.sleep(max(0,(s.get('readUntil') or 0)-state()['serverNow'])/1000+.25)
    continue
   if phase in ['challenge','bluffVote']:
    c=s['challenge'];rid=c['room']['id'];tv.wait_for_selector('[data-phase="'+phase+'"]');check(tv,phase,'12-'+rid+'-'+phase+'.png');phone.wait_for_timeout(400);check(phone,'phone-'+rid,'14-phone-'+rid+'-'+phase+'.png')
    if rid!='signal':
     for width,height in [(1920,1200),(1280,720)]:
      tv.set_viewport_size({'width':width,'height':height});check(tv,rid+' '+phase+' '+str(width)+'x'+str(height),'12-'+rid+'-'+phase+'-'+str(width)+'x'+str(height)+'.png')
     tv.set_viewport_size({'width':1920,'height':1080})
    if rid=='signal':
     phone.wait_for_selector('.radio-pair-controller');observed={c['signal']['step']:c['signal']['current']} if c['signal']['active'] else {};target=c['signal']['target'];target_captured=False;assert phone.locator('.radio-pair-send').is_disabled()
     for _ in range(220):
      current=state();assert current['phase']=='challenge','Radio ended before response'
      signal=current['challenge']['signal']
      if signal['active']:
       observed[signal['step']]=signal['current']
       if signal['current']==target and not target_captured:
        target_captured=True
        tv.wait_for_function("t=>document.querySelector('#signal-display strong')?.textContent===t",arg=target,timeout=1600)
        assert tv.locator('.radio-body').evaluate("e=>e.complete&&e.naturalWidth===591&&e.src.endsWith('prop-room-radio.webp')")
        geometry=tv.locator('.radio-board').evaluate("""e=>{const b=e.getBoundingClientRect(),s=e.querySelector('.radio-screen').getBoundingClientRect(),t=e.querySelector('.radio-target'),r=t.getBoundingClientRect();return {glass:(s.left-b.left)/b.width>=.06&&(b.right-s.right)/b.width>=.14&&(s.top-b.top)/b.height>=.16&&s.bottom<=b.top+.59*b.height,dial:r.left>=b.left-2&&r.right<=b.right+2&&r.bottom<=b.top+2&&t.scrollWidth<=t.clientWidth+3}}""")
        assert geometry['glass'] and geometry['dial'],geometry
        tv.screenshot(path=str(out/'12-signal-target.jpg'),type='jpeg',quality=92)
      if signal['ready']:break
      time.sleep(.09)
     # All five observations, taken from the actual broadcast, not the variant bank.
     assert len(observed)==5 and target_captured,observed
     target_index=next(i for i,v in observed.items() if v==target);radio_answer=[observed[target_index-1],observed[target_index+1]]
     for i,value in enumerate(radio_answer):phone.locator(f'[data-radio-tuner="{i}"] [data-radio-value="{value}"]').click()
     phone.locator('.radio-pair-send').click();phone.wait_for_selector('.waiting')
    if rid=='order':
     selection=solve_kitchen(c);assert 4<=len(selection)<=6
     phone.locator('[data-kitchen-item="'+selection[0]+'"]').click();phone.locator('[data-kitchen-item="'+selection[0]+'"]').click()
     for i in selection:phone.locator('[data-kitchen-item="'+i+'"]').click()
     phone.locator('#kitchen-send').click();phone.wait_for_selector('.waiting')
    if rid=='estimate':
     assert inventory_count is not None;phone.wait_for_selector('#inventory-send');assert int(phone.locator('#inventory-number').input_value())==inventory_count
     phone.locator('#inventory-send').click();phone.wait_for_selector('.waiting')
    if rid=='dial':
     assert dial_code and len(dial_code)==c['digits'];phone.wait_for_selector('.rotary-controller');phone.locator('#entry').fill(dial_code)
     phone.locator('.rotary-submit').click();phone.wait_for_selector('.waiting')
    if rid=='garland':
     solution=solve_garland(c);phone.wait_for_selector('.garland-controller')
     for i,(tile,target_rotation) in enumerate(zip(c['tiles'],solution)):
      for _ in range((target_rotation-tile['rotation'])%4):phone.locator(f'[data-garland-tile="{i}"]').click()
     assert phone.locator('.garland-board').get_attribute('data-good')=='1';phone.locator('.garland-send').click();phone.wait_for_selector('.waiting')
    if rid=='snowball':
     pstate=state(pt)['challenge'];role=pstate['role'];phone.wait_for_selector('.snowball-phone');phone.locator('[data-snowbank=b0]').click()
     if role=='hide':phone.locator('[data-snow-cover=true]').click()
     phone.locator('#snowball-send').click();phone.wait_for_selector('.waiting')
    if rid=='unique':
     assert len(set(tv.locator('.door-visual').evaluate_all('ls=>ls.map(e=>e.src)')))==3
     assert len(set(phone.locator('.room-controls-unique .control-prop').evaluate_all('ls=>ls.map(e=>e.src)')))==3
    if rid=='auction':
     cap=state(pt)['challenge']['maxBid']; assert phone.locator('.room-controls-auction button:disabled').count()==5-cap
    if rid=='word':
     assert tv.locator('.telegram-envelope').evaluate("e=>e.complete&&e.naturalWidth===440")
     assert tv.locator('.telegram-desk').count()==1
     cases=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {words} from './src/content.mjs';console.log(JSON.stringify(words));"],cwd=root))
     correct=next(x['answer'] for x in cases if x['clue']==c['prompt']).lower()
     pool=phone.locator('[data-letter]');assert pool.count()>=4
     pool.first.click();assert phone.locator('#word-input').input_value()
     phone.locator('#word-back').click();assert phone.locator('#word-input').input_value()==''
     pool.first.click();phone.locator('#word-clear').click();assert phone.locator('#word-send').is_disabled()
     phone.locator('#word-input').fill(correct[:1]);assert phone.locator('[data-letter]:disabled').count()==1
     phone.locator('#word-clear').click()
     for char in correct.upper():
      phone.locator('[data-symbol="'+char+'"]:not(:disabled)').first.click()
     assert phone.locator('#word-input').input_value()==correct
     phone.locator('#word-send').click();phone.wait_for_selector('.waiting')
    if rid=='logic':
     for j,key in enumerate(solve_keylock(c)):
      phone.locator(f'[data-keylock-key="{key}"]').click();phone.locator(f'[data-keylock-lock="{j}"]').click()
     phone.locator('#keylock-send').click();phone.wait_for_selector('.waiting')
    if rid=='sequence':
     sel=solve_train(c);phone.wait_for_selector('.train-controller')
     phone.locator('[data-train-start="0:0"]').click();phone.locator('[data-train-start="1:0"]').click();assert 'Наложение' in phone.locator('#train-plan-status').inner_text()
     phone.locator('[data-train-clear="0"]').click();phone.locator('[data-train-clear="1"]').click()
     for j,start in enumerate(sel):phone.locator(f'[data-train-start="{j}:{start}"]').click()
     assert 'Все три' in phone.locator('#train-plan-status').inner_text()
     phone.locator('#train-submit').click();phone.wait_for_selector('.waiting')
    if rid=='route':
     path=solve_route(c)
     assert len(path)>2
     assert 'route-tile' in tv.locator('.route-cell.open').first.evaluate('e=>getComputedStyle(e).backgroundImage')
     def tap(cell):phone.locator('[data-route-cell="'+cell+'"]').click()
     tap(path[1]); phone.locator('#route-back').click(); assert phone.locator('#route-send').is_disabled()
     tap(path[1]); phone.locator('#route-clear').click(); assert phone.locator('#route-send').is_disabled()
     for cell in path[1:]:tap(cell)
     assert 'У ворот' in phone.locator('#route-count').inner_text()
     phone.locator('#route-send').click();phone.wait_for_selector('.waiting')
    if rid=='receipt':
     sel=solve_receipt(c)
     def tap_item(item):phone.locator('[data-receipt-item="'+item+'"]').click()
     tap_item(sel[0]);tap_item(sel[0]);assert phone.locator('#receipt-send').is_disabled()
     for item in sel:tap_item(item)
     assert phone.locator('#receipt-total').inner_text()==str(c['target'])+' / '+str(c['target'])+' ₽'
     phone.locator('#receipt-send').click();phone.wait_for_selector('.waiting')
    for i,p in enumerate(tokens):
     if phase=='bluffVote':own=state(p)['challenge'].get('own');value=next(x['id'] for x in c['choices'] if x['id']!=own)
     elif rid=='memory':value=c['choices'][0]
     elif rid=='boxes':value=c['choices'][i%len(c['choices'])]['id']
     elif rid in ['risk','unique']:value=c['choices'][i%len(c['choices'])]
     elif rid=='auction':value=min(i%6,state(p)['challenge']['maxBid'])
     elif rid=='order':value=solve_kitchen(c)
     elif rid=='signal':value=radio_answer
     elif rid=='word':value='Снег'
     elif rid=='bluff':value='Праздничная вещь '+str(i)
     elif rid=='logic':value=solve_keylock(c)
     elif rid=='sequence':value=solve_train(c)
     elif rid=='estimate':value=min(c['max'],inventory_count+i)
     elif rid=='dial':value='0'*c['digits']
     elif rid=='garland':value=solve_garland(c)
     elif rid=='snowball':
      role=state(p)['challenge']['role'];value={'type':role,'bank':'b'+str(i%len(c['banks']))}
      if role=='hide':value['cover']=True
     elif rid=='route':value=[c['start']]
     elif rid=='receipt':value=[c['items'][i%len(c['items'])]['id']]
     else:raise AssertionError(rid)
     if state()['phase']==phase and not state(p)['me']['submitted']:post('answer',p,turn=s['turn'],value=value)
    if phase in ['bluffVote','challenge'] and state()['phase']==phase:time.sleep(max(0,(s.get('readUntil') or 0)-state()['serverNow'])/1000+.25)
    continue
   raise AssertionError(phase)
  assert len(seen)==17 and len(set(seen))==17,seen
  assert len(s['result']['entries'])==5 and len([p for p in s['result']['entries'] if p['rank']==1])==1
  tv.wait_for_selector('.winner-scene');tv.wait_for_function("() => document.querySelector('#cinema-world')?.dataset.mood==='release'");check(tv,'winner','15-winner.png');check(host,'phone winner','16-phone-winner.png')
  post('reset',ht);[req('/api/join',{'name':x}) for x in ['Александр-Длинное-Имя','Гость семь','Гость восемь']];tv.wait_for_function("() => document.querySelectorAll('.guest').length===8");check(tv,'eight lobby','17-lobby-eight.png');post('start',ht);
  while state()['phase']=='transition':time.sleep(.12)
  post('next',ht);tv.wait_for_selector('.question-stage');check(tv,'eight question','18-question-eight.png');tv.set_viewport_size({'width':1280,'height':720});check(tv,'eight question 720p','19-question-eight-720p.png')
  # Live tabs retain decoded art and timers; release them before heavy fixture sweep.
  tv.close();host.close();phone.close()
  # Exhaust every authored logic prompt with the real TV renderer, including
  # the longest prompt that a randomized session did not always select.
  fixtures=json.loads(subprocess.check_output(['node','--input-type=module','-e','''import {Game} from './src/game.mjs';import {KEYLOCK_ROOM,KEYLOCK_VARIANTS,createKeyLock} from './src/keylock-room.mjs';
let cases=[];for(const item of KEYLOCK_VARIANTS){const g=new Game({seed:'layout'});const guests=Array.from({length:8},(_,i)=>g.join({name:'Длинное имя игрока '+i}));g.start(guests[0].token);g.currentChallenge={room:KEYLOCK_ROOM,data:createKeyLock(item,g.rng)};g.setPhase('challenge',35);cases.push(g.publicState());}console.log(JSON.stringify(cases));'''],cwd=root))
  def fixture_page(sample):
   page=browser.new_page(viewport={'width':1920,'height':1080})
   page.route('**/api/state',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(sample)))
   page.goto(base+'/tv');return page
  for i,sample in enumerate(fixtures):
   fixture=fixture_page(sample);fixture.wait_for_selector('.keylock-stage[data-room="logic"]')
   for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    fixture.set_viewport_size({'width':width,'height':height});check(fixture,f'logic variant {i+1} {width}x{height}',f'20-logic-worst-{width}x{height}.png' if i==0 else None)
   fixture.close()
  # Eight-player memory: verify all ornament labels remain separate and the
  # preview fits the stage at all supported aspect ratios, not just 1080p.
  more=json.loads(subprocess.check_output(['node','--input-type=module','-e', '''import {Game} from './src/game.mjs';import {rooms,words,ROOM_VARIANTS,makeConfiguredChallenge} from './src/content.mjs';
let cases=[];for(const item of ROOM_VARIANTS.memory){const g=new Game({seed:'layout'});const guests=Array.from({length:8},(_,i)=>g.join({name:'Длинное имя игрока '+i}));g.start(guests[0].token);g.currentChallenge={room:rooms.find(r=>r.id==='memory'),data:makeConfiguredChallenge('memory',item,g.rng,g.players)};g.setPhase('preview',35);cases.push(g.publicState());}
for(const item of words){const g=new Game({seed:'layout'});const guests=Array.from({length:8},(_,i)=>g.join({name:'Длинное имя игрока '+i}));g.start(guests[0].token);g.currentChallenge={room:rooms.find(r=>r.id==='word'),data:{prompt:item.clue,accept:item.accept,correct:item.answer}};g.setPhase('challenge',35);cases.push(g.publicState());}console.log(JSON.stringify(cases));'''],cwd=root))
  for i,sample in enumerate(more):
   fixture=fixture_page(sample);room=sample['challenge']['room']['id'];fixture.wait_for_selector('[data-room="'+room+'"][data-phase="'+sample['phase']+'"]')
   for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    fixture.set_viewport_size({'width':width,'height':height});check(fixture,f'{room} variant {i+1} {width}x{height}',f'21-{room}-8guests-{i+1}-{width}x{height}.png' if i in (0,15,17,18) else None)
    if room=='memory':
     boxes=fixture.locator('.tree-ornament span').evaluate_all('ls=>ls.map(e=>e.getBoundingClientRect().toJSON())');assert len(boxes)==6
     for a_idx,a in enumerate(boxes):
      for b in boxes[a_idx+1:]:assert min(a['right'],b['right'])-max(a['left'],b['left'])<=2 or min(a['bottom'],b['bottom'])-max(a['top'],b['top'])<=2,(room,i,width,height,boxes)
    else:
     tiles=fixture.locator('.telegram-tile');assert tiles.count()>=4
   fixture.close()
  # An eight-person gift reveal is a real grouped ensemble scene, including
  # the extreme where all choose one box and where nobody sends a choice.
  gifts=json.loads(subprocess.check_output(['node','--input-type=module','-e', """import {Game} from './src/game.mjs';import {rooms,ROOM_VARIANTS,makeConfiguredChallenge} from './src/content.mjs';
let cases=[];for(const values of [['a','a','a','a','a','a','a','a'],['a','b','c','a','b','c','a','b'],['a','a',null,'b','b','c',null,'c'],[null,null,null,null,null,null,null,null]]){const g=new Game({seed:'gift-stage'});const guests=Array.from({length:8},(_,i)=>g.join({name:'Длинное имя игрока '+i}));g.start(guests[0].token);g.currentChallenge={room:rooms.find(r=>r.id==='boxes'),data:makeConfiguredChallenge('boxes',ROOM_VARIANTS.boxes[0],g.rng,g.players)};g.setPhase('challenge',35);for(let i=0;i<8;i++){if(values[i]!=null)g.answer(guests[i].token,{turn:g.turn,value:values[i]});}if(g.phase==='challenge')g.resolveChallenge();cases.push(g.publicState());}console.log(JSON.stringify(cases));"""],cwd=root))
  for i,sample in enumerate(gifts):
   fixture=fixture_page(sample);fixture.wait_for_selector('.gift-scene')
   assert fixture.locator('.scene-actor').count()==8 and fixture.locator('.cast').count()==0
   for e in sample['result']['entries']:
    assert fixture.locator('.scene-actors[data-choice="'+str(e['answer'] or '')+'"] [data-player="'+e['id']+'"]').count()==1
   for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    fixture.set_viewport_size({'width':width,'height':height});check(fixture,f'gift ensemble {i+1} {width}x{height}',f'22-gift-8guests-{i+1}-{width}x{height}.png')
    actors=fixture.locator('.scene-actor').evaluate_all('ls=>ls.map(e=>e.getBoundingClientRect().toJSON())')
    for a_idx,a in enumerate(actors):
     for b in actors[a_idx+1:]: assert min(a['right'],b['right'])-max(a['left'],b['left'])<=2 or min(a['bottom'],b['bottom'])-max(a['top'],b['top'])<=2,(i,width,height,actors)
   fixture.close()
  verdicts=json.loads(subprocess.check_output(['node','--input-type=module','-e', """import {Game} from './src/game.mjs';
let cases=[];for(const mode of ['safe','risk','mixed']){const g=new Game({seed:'verdict-stage'});const guests=Array.from({length:8},(_,i)=>g.join({name:'Длинное имя игрока '+i}));g.start(guests[0].token);g.setPhase('question',35);const q=g.quizPlan[0];if(mode==='mixed'){g.players[0].sparks=0;g.players[1].sparks=0;}for(let i=0;i<8;i++){const value=mode==='safe'||mode==='mixed'&&i%2===0?q.correct:q.options.find(x=>x.id!==q.correct).id;g.answer(guests[i].token,{turn:g.turn,value});}cases.push(g.publicState());}console.log(JSON.stringify(cases));"""],cwd=root))
  for i,sample in enumerate(verdicts):
   fixture=fixture_page(sample);fixture.wait_for_selector('.quiz-verdict')
   assert fixture.locator('.scene-actor').count()==8 and fixture.locator('.cast').count()==0
   for e in sample['result']['entries']:
    group='ghost' if e['sparks']==0 else 'risk' if e['atRisk'] else 'safe'
    assert fixture.locator('[data-verdict="'+group+'"] [data-player="'+e['id']+'"]').count()==1
   for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    fixture.set_viewport_size({'width':width,'height':height});check(fixture,f'quiz verdict {i+1} {width}x{height}',f'23-verdict-8guests-{i+1}-{width}x{height}.png')
    actors=fixture.locator('.scene-actor').evaluate_all('ls=>ls.map(e=>e.getBoundingClientRect().toJSON())')
    for a_idx,a in enumerate(actors):
     for b in actors[a_idx+1:]: assert min(a['right'],b['right'])-max(a['left'],b['left'])<=2 or min(a['bottom'],b['bottom'])-max(a['top'],b['top'])<=2,(i,width,height,actors)
   fixture.close()
  browser.close()
  print('Browser: 17 комнат, 5/8 участников, переподключение, 320/390 px и 4 TV viewport; OK')
finally:
 server.terminate();server.wait(timeout=10);pack_tmp.cleanup()
