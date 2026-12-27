"""Actual TV playback and reconnect, including range and reduced motion."""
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
try:
 for _ in range(60):
  try:api('state');break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('server failed')
 with req('/art/motion/arrival.mp4',headers={'Range':'bytes=0-31'}) as r:
  assert r.status==206 and r.headers['Content-Type']=='video/mp4' and len(r.read())==32
 p1=api('join',{'name':'Лис','avatar':1})['token'];p2=api('join',{'name':'Сова','avatar':2})['token']
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  tv=browser.new_page(viewport={'width':1280,'height':720})
  tv.goto(base+'/tv');tv.wait_for_selector('.lobby-stage')
  tv.wait_for_selector('.puppet-slot.puppet-ready .puppet-canvas',state='visible',timeout=8000)
  canvases=tv.locator('.puppet-canvas')
  assert canvases.count()==2
  first_frame=canvases.first.evaluate('c=>c.toDataURL()')
  tv.wait_for_function("first=>document.querySelector('.puppet-canvas').toDataURL()!==first",arg=first_frame,timeout=5000)
  assert tv.locator('.world-layer.visible .practical-lamp').count()>0
  assert tv.locator('.world-layer.visible .practical-window').count()>0
  tv.screenshot(path=str(root/'output'/'motion-puppets.jpg'),type='jpeg',quality=90)
  reduced=browser.new_page(viewport={'width':1280,'height':800},reduced_motion='reduce')
  reduced.goto(base+'/tv');reduced.wait_for_selector('.lobby-stage');assert reduced.locator('.puppet-canvas').count()==0
  api('start',{'token':p1})
  tv.wait_for_selector('.shot-video[data-ready=true]',state='attached',timeout=3500)
  first=tv.locator('.shot-video').evaluate('v=>({time:v.currentTime,muted:v.muted,paused:v.paused})')
  assert first['muted'] and not first['paused']
  tv.wait_for_timeout(600)
  second=tv.locator('.shot-video').evaluate('v=>v.currentTime')
  assert second>first['time']+.25,(first,second)
  reduced.wait_for_selector('.shot-video',state='attached')
  assert reduced.locator('.shot-video').evaluate("v=>v.paused && getComputedStyle(v).display==='none'")
  out=root/'output';out.mkdir(exist_ok=True)
  tv.screenshot(path=str(out/'motion-arrival.jpg'),type='jpeg',quality=90)
  tv.reload();tv.wait_for_selector('.shot-video[data-ready=true]',state='attached',timeout=2000)
  assert tv.locator('.shot-video').evaluate('v=>v.currentTime')>.55
  tv.wait_for_selector('[data-phase=questionIntro]',timeout=7000)
  assert tv.locator('.shot-video').count()==0
  # The special atlas is driven by actual correctness, never by client input.
  st=api('state')
  api('next',{'token':p1,'turn':st['turn']})
  tv.wait_for_selector('.question-stage',timeout=7000)
  st=api('state')
  quiz=json.loads(subprocess.check_output(['node','--input-type=module','-e',
      "import {quizBank} from './src/content.mjs';console.log(JSON.stringify(quizBank))"],cwd=root))
  correct=next(q['correct'] for q in quiz if q['text']==st['question']['text'])
  api('answer',{'token':p1,'turn':st['turn'],'value':correct})
  api('answer',{'token':p2,'turn':st['turn'],'value':correct})
  tv.wait_for_selector('[data-phase=questionResult]',timeout=45000)
  owl=tv.locator('.guest:has(img[data-avatar="2"]) canvas')
  owl.evaluate("c=>c.width") # real canvas is present, cookie-free local test
  tv.wait_for_function("() => document.querySelector('.guest:has(img[data-avatar=\"2\"]) canvas')?.width===360",timeout=3500)
  tv.wait_for_function("() => document.querySelector('.guest:has(img[data-avatar=\"1\"]) canvas')?.width===220",timeout=3500)
  tv.wait_for_timeout(650)
  tv.screenshot(path=str(out/'motion-owl-result.jpg'),type='jpeg',quality=90)
  tv.wait_for_function("() => document.querySelector('.guest:has(img[data-avatar=\"2\"]) canvas')?.width===180",timeout=3500)
  browser.close()
 print('PASS: range, silent decoded moving plate, continuous clock, reconnect, reduced motion')
finally:
 server.terminate();server.wait(timeout=5)
