"""Real server, real TV and all five/eight browser phones. Only the editor's
one-room test mode is configured, no intercepted state or artificial responses."""
import json,os,pathlib,socket,subprocess,time,urllib.request,itertools
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent;output=pathlib.Path('/tmp/train-live-qa');output.mkdir(exist_ok=True)
def solve(c):
 for starts in itertools.product(*(range(c['slots']-t['length']+1) for t in c['trains'])):
  spans=[set(range(s,s+t['length'])) for s,t in zip(starts,c['trains'])]
  if all(t['arrival'][0]<=s+t['length']<=t['arrival'][1] for s,t in zip(starts,c['trains'])) and not any(spans[i]&spans[j] for i in range(3) for j in range(i+1,3)):return list(starts)
 raise AssertionError('No valid visible timetable')
for n in [5,8]:
 sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
 code=f"import {{Game}} from './src/game.mjs';import {{createServer}} from './src/server.mjs';const game=new Game({{seed:'train-live-{n}',enabledRoomIds:['sequence'],cinematicTransitions:false,directingTiming:false}});await createServer({{port:{port},host:'127.0.0.1',game}});"
 server=subprocess.Popen(['node','--input-type=module','-e',code],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE);base=f'http://127.0.0.1:{port}'
 def get(path):return json.load(urllib.request.urlopen(base+path,timeout=5))
 try:
  for _ in range(60):
   try:get('/api/state');break
   except Exception:time.sleep(.1)
  with sync_playwright() as pw:
   browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox']);tv=browser.new_page(viewport={'width':1920,'height':1080},reduced_motion='reduce');tv.goto(base+'/tv');tv.wait_for_selector('.lobby-stage');errors=[];tv.on('pageerror',lambda e:errors.append(str(e)));phones=[]
   for i in range(n):
    p=browser.new_page(viewport={'width':320 if i%2 else 390,'height':568 if i%2 else 844},reduced_motion='reduce');p.on('pageerror',lambda e:errors.append(str(e)));p.goto(base+'/join');p.get_by_label('Ваше имя').fill('Длинное имя игрока '+str(i));p.locator(f'[data-choose="{i+1}"]').click();p.get_by_role('button',name='Присоединиться').click();p.wait_for_selector('.joined');phones.append(p)
   host=phones[0];host.locator('#rounds').select_option('1');host.get_by_role('button',name='Начать ночь').click();host.wait_for_selector('[data-act=next]');host.locator('[data-act=next]').click()
   for i,p in enumerate(phones):p.wait_for_selector('[data-value]');p.locator('[data-value]').nth(i%4).click()
   host.wait_for_selector('[data-act=next]');host.locator('[data-act=next]').click();tv.wait_for_selector('[data-room=sequence][data-phase=challengeIntro]');host.wait_for_selector('[data-act=next]');host.locator('[data-act=next]').click();tv.wait_for_selector('.train-display');state=get('/api/state');assert state['challenge']['kind']=='train-dispatch' and state['deadline']-state['phaseStarted']==30000;assert 'reports' not in state['challenge'] and 'solution' not in state['challenge'];solution=solve(state['challenge']);
   # Visual active sweep before private plans, same shared board irrespective of draft.
   for w,h in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    tv.set_viewport_size({'width':w,'height':h});tv.evaluate('document.fonts.ready');tv.wait_for_timeout(220);tv.wait_for_function("Array.from(document.querySelectorAll('.train-display img')).every(i=>i.complete&&i.naturalWidth>0)");d=tv.evaluate("""()=>{const r=x=>x.getBoundingClientRect(),board=r(document.querySelector('.train-timetable')),model=r(document.querySelector('.train-miniature-scene'));return {board:board.toJSON(),model:model.toJSON(),w:innerWidth,h:innerHeight,supportRatio:model.bottom/innerHeight,textOverflow:document.documentElement.scrollWidth>innerWidth+1}}""");assert not d['textOverflow'] and d['board']['bottom']<=d['model']['top']+2 and .737<=d['supportRatio']<=.799,(n,w,h,d);print(f'{n} active {w}x{h}: base bottom {d["model"]["bottom"]:.1f}px (table top depth {h*.745:.1f}–{h*.799:.1f}px)',flush=True);tv.screenshot(path=str(output/f'{n}-active-{w}x{h}.png'))
   # Actual phone edits; reconnect after a draft retains private plan on device.
   p=phones[1];p.wait_for_selector('.train-controller');p.locator('[data-train-start="0:0"]').click();p.locator('[data-train-start="1:0"]').click();assert 'Наложение' in p.locator('#train-plan-status').inner_text();p.locator('[data-train-clear="0"]').click();p.locator('[data-train-clear="1"]').click();p.locator(f'[data-train-start="0:{solution[0]}"]').click();p.reload();p.wait_for_selector('.train-controller');assert p.locator(f'[data-train-start="0:{solution[0]}"]').get_attribute('aria-pressed')=='true';assert get('/api/state')['answered']==0
   p.locator('[data-train-clear="0"]').click()
   for i,p in enumerate(phones):
    p.wait_for_selector('.train-controller');geom=p.evaluate("""()=>{const c=document.querySelector('#train-submit').getBoundingClientRect(),t=document.querySelector('.timer-line').getBoundingClientRect();return {bottom:c.bottom,top:t.top,h:innerHeight,scrollY:scrollY,body:document.documentElement.scrollHeight}}""");assert geom['bottom']<=geom['h']+1 and geom['top']>=0 and geom['body']<=geom['h']+1 and geom['scrollY']==0,(n,i,geom)
    plan=solution if i%3==0 else [solution[0],solution[1],None] if i%3==1 else [0,0,None]
    for j,start in enumerate(plan):
     if start is not None:p.locator(f'[data-train-start="{j}:{start}"]').click()
    p.screenshot(path=str(output/f'{n}-phone-{i}.png'));p.locator('#train-submit').click()
   tv.wait_for_selector('.train-reveal');result=get('/api/state');assert result['phase']=='challengeResult' and result['result']['meta']['kind']=='train-dispatch';reports=result['result']['meta']['reports'];assert [r['delivered'] for r in reports]==[[3,2,0][i%3] for i in range(n)];assert len(result['result']['entries'])==n
   for w,h in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    tv.set_viewport_size({'width':w,'height':h});tv.evaluate('document.fonts.ready');tv.wait_for_timeout(220);d=tv.evaluate("""()=>{const r=x=>x.getBoundingClientRect(),board=r(document.querySelector('.train-timetable')),model=r(document.querySelector('.train-miniature-scene'));return {board:board.toJSON(),model:model.toJSON(),status:[...document.querySelectorAll('.train-result-flag')].map(e=>r(e).toJSON()),body:document.documentElement.scrollHeight,h:innerHeight,supportRatio:model.bottom/innerHeight,notes:[...document.querySelectorAll('.room-outcome-note,.story-caption,.advance-hint')].map(e=>r(e).toJSON())}}""");assert d['board']['bottom']<=d['model']['top']+2 and .737<=d['supportRatio']<=.799 and d['body']<=h+2 and len(d['status'])==3 and all(note['bottom']<=d['board']['top']+1 for note in d['notes']),(n,w,h,d);print(f'{n} reveal {w}x{h}: base bottom {d["model"]["bottom"]:.1f}px (table top depth {h*.745:.1f}–{h*.799:.1f}px)',flush=True);tv.screenshot(path=str(output/f'{n}-reveal-{w}x{h}.png'))
   assert not errors,errors;print(f'Real {n} phones: status, draft reconnect, collision, 3/2/0 points, 4 TV aspect ratios PASS',flush=True);browser.close()
 finally:server.terminate();server.wait(timeout=10)
