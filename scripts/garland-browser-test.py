"""Actual /join rendering + real taps, reset, undo, server payload and TV active.
Requires root app module hookups described in garland-ui.js."""
import json,os,socket,subprocess,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).parent.parent
fixture=json.loads(subprocess.check_output(['node','--input-type=module','-e', '''import {Game} from './src/game.mjs';import {GARLAND_ROOM,GARLAND_VARIANTS,createGarlandChallenge,garlandPublicData,resolveGarlandChallenge} from './src/garland-room.mjs';const g=new Game({seed:'garland-browser',cinematicTransitions:false,directingTiming:false});const u=g.join({name:'Электрик',avatar:1});for(let i=0;i<7;i++)g.join({name:'Друг '+i,avatar:i+2});g.start(u.token);const d=createGarlandChallenge(GARLAND_VARIANTS[0],g.rng);g.currentChallenge={room:GARLAND_ROOM,data:d};g.setPhase('challenge',50);const s=g.publicState(u.token),tv=g.publicState(null);Object.assign(s.challenge,garlandPublicData(d));Object.assign(tv.challenge,garlandPublicData(d));const resolved=resolveGarlandChallenge(d,new Map([[g.players[0].id,d.solution]]),g.players);g.setPhase('challengeResult');g.result={...resolved,entries:resolved.entries.map(e=>({...g.players.find(p=>p.id===e.id),...e,delta:e.points,sparks:3,reason:e.reason,delta:e.points}))};const tvresult=g.publicState(null);Object.assign(tvresult.challenge,garlandPublicData(d));tvresult.phaseStarted-=9000;console.log(JSON.stringify({state:s,tv,tvresult,token:u.token,solution:d.solution,initial:d.tiles.map(t=>t.rotation)}));'''],cwd=root))
s=socket.socket();s.bind(('127.0.0.1',0));port=s.getsockname()[1];s.close();base=f'http://127.0.0.1:{port}';server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
out=Path(os.environ.get('GARLAND_QA_OUT','/tmp/garland-phone'));out.mkdir(parents=True,exist_ok=True)
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state',timeout=1);break
  except Exception:time.sleep(.1)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
  for w,h in [(320,568),(360,640),(390,844),(430,932)]:
   ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True);page=ctx.new_page();captured=[];errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)));page.add_init_script(f"localStorage.setItem('deadly-new-year-token',{json.dumps(fixture['token'])})")
   page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(fixture['state'])))
   def submit(route):captured.append(route.request.post_data_json);route.fulfill(status=200,content_type='application/json',body='{}')
   page.route('**/api/answer',submit);page.goto(base+'/join');page.wait_for_selector('.garland-controller');page.wait_for_timeout(250)
   assert page.locator('.garland-tile').count()==16;assert page.locator('.garland-board').get_attribute('data-good')=='0';page.locator('[data-garland-tile="0"]').tap();assert int(page.locator('[data-garland-tile="0"]').get_attribute('data-rotation'))==(fixture['initial'][0]+1)%4;page.locator('.garland-undo').tap();assert int(page.locator('[data-garland-tile="0"]').get_attribute('data-rotation'))==fixture['initial'][0];page.locator('[data-garland-tile="0"]').tap();page.locator('.garland-reset').tap();assert int(page.locator('[data-garland-tile="0"]').get_attribute('data-rotation'))==fixture['initial'][0]
   page.screenshot(path=str(out/f'{w}x{h}-rest.jpg'),type='jpeg',quality=90)
   for i,(initial,solved) in enumerate(zip(fixture['initial'],fixture['solution'])):
    for _ in range((solved-initial)%4):page.locator(f'[data-garland-tile="{i}"]').tap()
   assert page.locator('.garland-board').get_attribute('data-good')=='1';assert 'загорелась' in page.locator('.garland-status').inner_text();page.screenshot(path=str(out/f'{w}x{h}-solved.jpg'),type='jpeg',quality=90)
   d=page.evaluate('''() => ({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth,board:document.querySelector('.garland-board').getBoundingClientRect().toJSON()})''');assert d['scroll']<=d['width']+1,(w,h,d)
   page.locator('.garland-send').tap();page.wait_for_timeout(400);assert captured[-1]['value']==fixture['solution'],(captured,errors);assert not errors,errors;print(w,h,'PASS 16 physical tile taps, undo/reset, real powered path, exact submit',flush=True);ctx.close()
  for w,h in [(800,600),(1280,720),(1280,800),(1920,1080)]:
   ctx=browser.new_context(viewport={'width':w,'height':h});page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));tvstate=fixture['tv'];page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(tvstate)));page.goto(base+'/tv');page.wait_for_selector('.garland-tv-shot');page.wait_for_timeout(550);page.screenshot(path=str(out/f'tv-{w}x{h}.jpg'),type='jpeg',quality=90);assert not errors,errors;tvstate=fixture['tvresult'];page.wait_for_selector('.garland-reveal');page.wait_for_timeout(600);assert page.locator('.garland-reveal .garland-board').get_attribute('data-good')=='1';page.screenshot(path=str(out/f'tv-result-{w}x{h}.jpg'),type='jpeg',quality=90);assert not errors,errors;print('TV',w,h,'PASS active/reveal actual board',flush=True);ctx.close()
  browser.close()
finally:server.terminate();server.wait(timeout=10)
