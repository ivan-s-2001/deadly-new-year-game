"""Actual TV playback and reconnect: authored layers, poses, fixed-hinge door.
No generated moving plate is needed. The endpoint drives every shot."""
import json, os, pathlib, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
(root/'output').mkdir(exist_ok=True)
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def req(path, data=None,headers=None):
 r=urllib.request.Request(base+path,data=None if data is None else json.dumps(data).encode(),headers={'content-type':'application/json',**(headers or {})})
 return urllib.request.urlopen(r,timeout=4)
def api(path,data=None):return json.load(req('/api/'+path,data))
def shot_offset(page):
 return page.locator('.cutscene').evaluate("e=>-parseFloat(e.style.getPropertyValue('--shot-offset'))")
def snapshot(page,name):
 page.screenshot(path=str(root/'output'/name),type='jpeg',quality=90)
try:
 for _ in range(60):
  try:api('state');break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('server failed')
 for asset in ['scene-story-exterior-new','title-new','scene-corridor-new','prop-corridor-leaf-new',*['scene-location-'+x for x in ['square','arcades','tower','station','exchange','old-bourse','theatre','volga']]]:
  with req('/art/'+asset+'.webp') as r:
   assert r.status==200 and r.headers['Content-Type']=='image/webp' and len(r.read())>1000,asset
 p1=api('join',{'name':'Лис','avatar':1})['token'];p2=api('join',{'name':'Сова','avatar':2})['token']
 api('config',{'token':p1,'rounds':1,'automatic':False})
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  tv=browser.new_page(viewport={'width':1280,'height':720})
  errors=[];tv.on('pageerror',lambda e:errors.append(str(e)))
  tv.goto(base+'/tv');tv.wait_for_selector('.lobby-stage')
  tv.wait_for_selector('.puppet-slot.puppet-ready .puppet-canvas',state='visible',timeout=8000)
  canvases=tv.locator('.cast .puppet-canvas')
  assert canvases.count()==2
  first_frame=canvases.first.evaluate('c=>c.toDataURL()')
  tv.wait_for_function("first=>document.querySelector('.cast .puppet-canvas').toDataURL()!==first",arg=first_frame,timeout=5000)
  tv.wait_for_function("()=>document.querySelector('.world-layer.visible')?.style.backgroundImage.includes('scene-lobby-new.webp')",timeout=6000)
  assert tv.locator('.lobby-stage video').count()==0
  snapshot(tv,'motion-puppets.jpg')
  reduced=browser.new_page(viewport={'width':1280,'height':800},reduced_motion='reduce')
  reduced.goto(base+'/tv');reduced.wait_for_selector('.lobby-stage');assert reduced.locator('.puppet-canvas').count()==0
  api('start',{'token':p1})
  tv.wait_for_selector('.arrival-new',timeout=3500)
  assert tv.locator('.arrival-dark').count()==1 and tv.locator('.arrival-snow i').count()==18
  assert tv.locator('.arrival-credit .arrival-title').count()==1
  assert tv.locator('.cutscene video').count()==0
  assert tv.locator('.arrival-snow i').first.evaluate("e=>getComputedStyle(e).animationName")=='arrivalFlake'
  first=tv.locator('.arrival-snow i').first.evaluate("e=>getComputedStyle(e).transform")
  tv.wait_for_timeout(740)
  second=tv.locator('.arrival-snow i').first.evaluate("e=>getComputedStyle(e).transform")
  assert first!=second,(first,second)
  reduced.wait_for_selector('.arrival-new',state='attached')
  assert reduced.locator('.arrival-credit').evaluate("e=>getComputedStyle(e).animationName==='none'&&getComputedStyle(e).opacity==='1'")
  assert reduced.locator('.cutscene video').count()==0
  snapshot(tv,'motion-arrival.jpg')
  tv.reload();tv.wait_for_selector('.arrival-new',timeout=2000)
  assert shot_offset(tv)>550
  assert tv.locator('.cutscene video').count()==0
  tv.wait_for_selector('[data-phase=questionIntro]',timeout=7000)
  assert tv.locator('.cutscene').count()==0
  st=api('state');api('next',{'token':p1,'turn':st['turn']})
  tv.wait_for_selector('.question-stage',timeout=7000)
  st=api('state')
  quiz=json.loads(subprocess.check_output(['node','--input-type=module','-e',
      "import {quizBank} from './src/content.mjs';console.log(JSON.stringify(quizBank))"],cwd=root))
  correct=next(q['correct'] for q in quiz if q['text']==st['question']['text'])
  api('answer',{'token':p1,'turn':st['turn'],'value':correct})
  api('answer',{'token':p2,'turn':st['turn'],'value':correct})
  tv.wait_for_selector('[data-phase=questionResult]',timeout=45000)
  # Current cast has three authored body cels, not an obsolete wide gesture
  # overlay. Both players' actual correct answers must end in happy cel 6.
  tv.wait_for_function("""() => [...document.querySelectorAll('.quiz-cast .guest .puppet-slot')].length===2 &&
     [...document.querySelectorAll('.quiz-cast .guest .puppet-slot')].every(e=>e.dataset.pose==='happy'&&e.dataset.cel==='6')""",timeout=6000)
  assert tv.locator('.quiz-cast .guest .puppet-canvas').evaluate_all("cs=>cs.every(c=>c.width===180&&c.height===240)")
  snapshot(tv,'motion-owl-result.jpg')
  st=api('state');api('next',{'token':p1,'turn':st['turn']})
  tv.wait_for_selector('.location-establishing',state='attached',timeout=3500)
  assert tv.locator('.hall-door-world').count()==1 and tv.locator('.hall-door-pose').count()==3
  assert tv.locator('.cutscene video').count()==0
  assert tv.locator('.hall-door-world g[clip-path="url(#hall-aperture)"]').count()==1
  assert tv.locator('.location-establishing').evaluate("e=>getComputedStyle(e).opacity")== '1'
  snapshot(tv,'motion-location.jpg')
  reduced.wait_for_selector('.hall-destination-plate',state='attached')
  assert reduced.locator('.location-establishing').evaluate("e=>getComputedStyle(e).opacity==='0'")
  assert reduced.locator('.hall-door-set').evaluate("e=>getComputedStyle(e).opacity==='0'")
  assert reduced.locator('.hall-destination-plate').evaluate("e=>getComputedStyle(e).opacity==='1'")
  tv.wait_for_function("()=>Number(getComputedStyle(document.querySelector('.hall-door-1')).opacity)===1",timeout=2700)
  snapshot(tv,'motion-door-half.jpg')
  tv.reload();tv.wait_for_selector('.hall-door-world',timeout=1500)
  assert shot_offset(tv)>1400
  assert tv.locator('.location-establishing').evaluate("e=>getComputedStyle(e).opacity")== '0'
  tv.wait_for_selector('[data-phase=challengeIntro]',timeout=6500)
  assert tv.locator('.cutscene').count()==0
  assert not errors,errors
  browser.close()
 print('PASS: authored arrival layers, three-cel reactions, live location and fixed-hinge entry, reconnect, reduced motion')
finally:
 server.terminate();server.wait(timeout=5)
