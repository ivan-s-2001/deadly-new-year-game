"""Exercise actual /join with real Game state; controlled radio timeline permits
checking early submit and repeatable touch actions without random waiting."""
import json,math,os,socket,subprocess,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).parent.parent
fixture=json.loads(subprocess.check_output(['node','--input-type=module','-e', '''import {Game} from './src/game.mjs';import {rooms,ROOM_VARIANTS} from './src/content.mjs';import {makeConfiguredChallenge} from './src/room-variants.mjs';import {radioQuestion,radioState,radioCorrect} from './src/radio-room-v2.mjs';const g=new Game({seed:'radio-browser',cinematicTransitions:false,directingTiming:false});const u=g.join({name:'Диспетчер',avatar:1});for(let i=0;i<4;i++)g.join({name:'Друг '+i,avatar:i+2});g.start(u.token);const d=makeConfiguredChallenge('signal',ROOM_VARIANTS.signal[0],g.rng,g.players);d.kind='radio-v2';d.prompt=radioQuestion(d);g.currentChallenge={room:rooms.find(r=>r.id==='signal'),data:d};g.setPhase('challenge',33);const s=g.publicState(u.token);s.challenge.signal=radioState(d,5400);s.challenge.room={...s.challenge.room,criterion:'Оба соседних знака — 220 очков.'};console.log(JSON.stringify({state:s,token:u.token,correct:radioCorrect(d),ready:radioState(d,12500)}));'''],cwd=root))
s=socket.socket();s.bind(('127.0.0.1',0));port=s.getsockname()[1];s.close();base=f'http://127.0.0.1:{port}';server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
out=Path(os.environ.get('RADIO_QA_OUT','/tmp/radio-v2-phone'));out.mkdir(parents=True,exist_ok=True)
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state',timeout=1);break
  except Exception:time.sleep(.1)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
  for w,h in [(320,568),(360,640),(390,844),(430,932)]:
   ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True);page=ctx.new_page();captured=[];errors=[];state=json.loads(json.dumps(fixture['state']))
   page.on('pageerror',lambda e:errors.append(str(e)));page.add_init_script(f"localStorage.setItem('deadly-new-year-token',{json.dumps(fixture['token'])})")
   page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(state)))
   def submit(route):captured.append(route.request.post_data_json);route.fulfill(status=200,content_type='application/json',body='{}')
   page.route('**/api/answer',submit);page.goto(base+'/join');page.wait_for_selector('.radio-pair-controller');page.wait_for_timeout(250)
   assert page.locator('.radio-pair-send').is_disabled();assert page.locator('.radio-tuner-station').count()==10
   before=fixture['correct'][0];page.locator(f'[data-radio-tuner="0"] [data-radio-value="{before}"]').tap()
   stage=page.locator('[data-radio-tuner="1"] [data-radio-wheel]');stage.scroll_into_view_if_needed();box=stage.bounding_box();cx=box['x']+box['width']/2;cy=box['y']+box['height']/2;index=['Колокол','Фонарь','Ключ','Звезда','Шар'].index(fixture['correct'][1]);a=math.radians(-140+index*70);cdp=ctx.new_cdp_session(page);point=lambda x,y:{'x':x,'y':y,'radiusX':5,'radiusY':5,'force':1,'id':1};cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point(cx,cy)]});cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[point(cx+math.cos(a)*box['width']*.36,cy+math.sin(a)*box['width']*.36)]});cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});page.wait_for_timeout(150);assert fixture['correct'][1] in page.locator('[data-radio-tuner="1"] .radio-selection').inner_text()
   assert page.locator('.radio-pair-send').is_disabled();assert not captured
   assert page.locator('[data-radio-tuner="1"] [data-radio-value="'+fixture['correct'][0]+'"]').is_disabled()
   d=page.evaluate('''() => ({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth,knobs:[...document.querySelectorAll('.radio-tuner-dial')].map(e=>e.getBoundingClientRect().toJSON())})''');assert d['scroll']<=w+1 and d['width']<=w+1,(w,h,d)
   state['challenge']['signal']=fixture['ready'];page.wait_for_timeout(900);assert page.locator('.radio-pair-send').is_enabled()
   page.screenshot(path=str(out/f'{w}x{h}-ready.jpg'),type='jpeg',quality=90,full_page=True);page.locator('.radio-pair-send').tap();
   for _ in range(30):
    if captured:break
    page.wait_for_timeout(100)
   assert len(captured)==1 and captured[-1]['value']==fixture['correct'],(w,h,captured,errors,page.locator('.radio-pair-status').inner_text());assert not errors,errors;print(w,h,'PASS early lock, 2 tuners, no duplicates, ready submit',flush=True);ctx.close()
  browser.close()
finally:server.terminate();server.wait(timeout=10)
