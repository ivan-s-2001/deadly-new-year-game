"""Real /join DOM and pointer events; Game.publicState supplies a deterministic
live scenario, while the submit endpoint records the exact authoritative string.
The root application must bind bindRotaryController and load rotary-dial.css."""
import json, math, os, socket, subprocess, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).parent.parent
fixture=json.loads(subprocess.check_output(['node','--input-type=module','-e', '''import {Game} from './src/game.mjs';import {rooms,ROOM_VARIANTS} from './src/content.mjs';import {createExtraChallenge} from './src/extra-rooms.mjs';const g=new Game({seed:'rotary-browser',cinematicTransitions:false,directingTiming:false});const u=g.join({name:'Диск',avatar:1});for(let i=0;i<4;i++)g.join({name:'Друг '+i,avatar:i+2});g.start(u.token);g.currentChallenge={room:rooms.find(r=>r.id==='dial'),data:createExtraChallenge('dial',ROOM_VARIANTS.dial[0],g.rng,g.players)};g.setPhase('challenge',35);console.log(JSON.stringify({state:g.publicState(u.token),token:u.token,code:g.currentChallenge.data.correct}));'''],cwd=root))
assert fixture['code']=='0739'
s=socket.socket();s.bind(('127.0.0.1',0));port=s.getsockname()[1];s.close();base=f'http://127.0.0.1:{port}';server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
out=Path(os.environ.get('ROTARY_QA_OUT','/tmp/rotary-phone-qa'));out.mkdir(parents=True,exist_ok=True)
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state',timeout=1);break
  except Exception:time.sleep(.1)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
  for w,h in [(320,568),(360,640),(390,844),(430,932)]:
   ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True,reduced_motion='no-preference');page=ctx.new_page();captured=[];errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.add_init_script(f"localStorage.setItem('deadly-new-year-token',{json.dumps(fixture['token'])})")
   page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(fixture['state'])))
   def submit(route):captured.append(route.request.post_data_json);route.fulfill(status=200,content_type='application/json',body='{}')
   page.route('**/api/answer',submit);page.goto(base+'/join');page.wait_for_selector('.rotary-controller');page.wait_for_timeout(250)
   assert page.locator('[data-rotary-digit]').count()==10
   d=page.evaluate('''() => ({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth,stage:document.querySelector('.rotary-stage').getBoundingClientRect().toJSON()})''');assert d['scroll']<=d['width']+1,(w,h,d)
   assert d['stage']['width']>=215,(w,h,d)
   page.screenshot(path=str(out/f'{w}x{h}-rest.jpg'),type='jpeg',quality=90)
   # Use real CDP touch movement rather than synthesizing a click/drag callback.
   cdp=ctx.new_cdp_session(page)
   def drag(digit,travel):
    page.locator('.rotary-stage').scroll_into_view_if_needed();box=page.locator('.rotary-stage').bounding_box();cx=box['x']+box['width']/2;cy=box['y']+box['height']/2;r=box['width']*103/300
    a=(5-((digit+9)%10)*30)*math.pi/180
    pt=lambda angle:{'x':round(cx+r*math.cos(angle),2),'y':round(cy+r*math.sin(angle),2),'radiusX':5,'radiusY':5,'force':1,'id':1}
    hit=page.evaluate('p=>document.elementFromPoint(p.x,p.y)?.outerHTML',pt(a));assert f'data-rotary-digit="{digit}"' in (hit or ''),(w,h,pt(a),hit,box)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pt(a)]})
    steps=max(3,math.ceil(travel/14))
    for i in range(1,steps+1):
     cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[pt(a+travel*i/steps*math.pi/180)]});page.wait_for_timeout(12)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});page.wait_for_timeout(700)
   # 0 needs the full 320-degree sweep. A half sweep must not append a digit.
   drag(0,320);assert page.locator('#entry').input_value()=='0',(w,h,page.locator('#entry').input_value(),page.locator('.rotary-status').inner_text())
   drag(7,40);assert page.locator('#entry').input_value()=='0'
   assert 'упора' in page.locator('.rotary-status').inner_text()
   for digit in [7,3,9]:
    page.locator(f'[data-rotary-digit="{digit}"]').tap();page.wait_for_timeout(750)
   assert page.locator('#entry').input_value()=='0739';assert page.locator('.rotary-submit').is_enabled()
   page.locator('.rotary-back').tap();assert page.locator('#entry').input_value()=='073';assert page.locator('.rotary-submit').is_disabled()
   page.locator('#entry').fill('0739');assert page.locator('.rotary-submit').is_enabled();page.screenshot(path=str(out/f'{w}x{h}-ready.jpg'),type='jpeg',quality=90)
   page.locator('.rotary-submit').tap();page.wait_for_timeout(400);assert captured and captured[-1]['value']=='0739',(captured,errors)
   assert not errors,errors;print(w,h,'PASS drag/tap/backspace/keyboard/submit',flush=True);ctx.close()
  # Reduced motion and keyboard-only activation: no drag required.
  ctx=browser.new_context(viewport={'width':390,'height':844},reduced_motion='reduce');page=ctx.new_page();page.add_init_script(f"localStorage.setItem('deadly-new-year-token',{json.dumps(fixture['token'])})");page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(fixture['state'])))
  page.goto(base+'/join');page.wait_for_selector('.rotary-controller');page.locator('[data-rotary-digit="0"]').focus();page.keyboard.press('Enter');page.wait_for_timeout(100);assert page.locator('#entry').input_value()=='0';print('reduced motion keyboard PASS',flush=True);ctx.close();browser.close()
finally:server.terminate();server.wait(timeout=10)
