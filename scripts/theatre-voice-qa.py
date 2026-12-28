"""Real server, real prerecorded narration, five joins and two browsers.
No intercepted game state; the local TV reports real Audio start/end events."""
import json, os, pathlib, shutil, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}'
js="""
import {createServer} from './src/server.mjs';
import {Game} from './src/game.mjs';
import {loadQuestionVoices} from './src/question-pack.mjs';
import {quizBank} from './src/content.mjs';
import {rybinskWinterQuiz} from './src/rybinsk-winter-questions.mjs';
import path from 'node:path';
const voices=process.env.QUIZ_SILENT==='1'?new Map():await loadQuestionVoices(path.resolve('public'),'/tmp/none');
const q=process.env.QA_LOCAL==='1'?rybinskWinterQuiz[0]:(quizBank.find(q=>q.text==='Кто снял «Иронию судьбы»?')??quizBank[0]);
const g=new Game({questions:[q],questionVoices:voices,cinematicTransitions:false,seconds:{question:6}});
await createServer({port:Number(process.env.PORT),game:g});
"""
server=subprocess.Popen(['node','--input-type=module','-e',js],cwd=root,env={**os.environ,'PORT':str(port)})
def api(path,payload=None):
 data=json.dumps(payload).encode() if payload is not None else None
 req=urllib.request.Request(base+path,data=data,headers={'Content-Type':'application/json'})
 with urllib.request.urlopen(req,timeout=5) as r:return json.load(r)
def until(fn, timeout=20):
 t=time.monotonic()+timeout
 while time.monotonic()<t:
  x=fn()
  if x:return x
  time.sleep(.07)
 raise AssertionError('condition timed out')
try:
 for i in range(80):
  try:api('/api/state');break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  exe=os.environ.get('CHROMIUM_PATH') or (None if pathlib.Path(pw.chromium.executable_path).exists() else shutil.which('chromium'))
  browser=pw.chromium.launch(headless=True,executable_path=exe,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  tv=browser.new_page(viewport={'width':1280,'height':720})
  ph=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
  events=[];ogg=[]
  def req(r):
   if r.url.endswith('/api/stage-voice'):events.append(r.post_data_json)
   if 'question-voice/' in r.url and r.url.endswith('.ogg'):ogg.append(r.url)
  tv.on('requestfinished',req)
  tv.goto(base+'/tv');silent=os.environ.get('QUIZ_SILENT')=='1'
  if not silent:tv.locator('#sound-toggle').click();tv.locator('#voice-toggle').click()
  ph.goto(base+'/join');ph.locator('#name').fill('Ведущий');ph.locator('#join-form button[type=submit]').click()
  ph.locator('[data-act=start]').wait_for()
  players=[api('/api/join',{'name':'Игрок '+str(i),'avatar':i}) for i in range(2,6)]
  ph.locator('[data-act=start]').click()
  ph.locator('[data-act=next]').wait_for();ph.locator('[data-act=next]').click()
  tv.locator('.theatrical-quiz').wait_for()
  q=api('/api/state');turn=q['turn'];assert q['phase']=='question'
  if silent:
   assert q['readUntil'] is None
   assert tv.locator('.quiz-immediate').count()==1
   assert all(x>0.95 for x in tv.locator('.question-body .tv-option').evaluate_all('es=>es.map(e=>Number(getComputedStyle(e).opacity))'))
   ph.locator('.phone-option').first.click()
   for p in players:api('/api/answer',{'token':p['token'],'turn':turn,'value':q['question']['options'][0]['id']})
   tv.locator('.theatrical-verdict').wait_for()
   assert api('/api/state')['phase']=='questionResult'
   print('Immediate QA: no read lock, all options instantly visible, real five rapid answers and verdict OK')
   browser.close();raise SystemExit(0)
  assert q['readUntil']
  assert tv.locator('.quiz-time').evaluate("e=>e.classList.contains('is-reading')")
  ph.locator('.phone-option').first.click()
  for p in players[:-1]:api('/api/answer',{'token':p['token'],'turn':turn,'value':q['question']['options'][0]['id']})
  # Audio's browser callback, not a fake server timestamp, ends reading.
  for _ in range(200):
   if any(e.get('turn')==turn and e.get('event')=='done' for e in events):break
   tv.wait_for_timeout(120)
  else:raise AssertionError(('voice never completed',events,ogg))
  assert any(e.get('turn')==turn and e.get('event')=='start' for e in events),events
  assert ogg, 'expected actual Ogg narration'
  tv.locator('.quiz-time:not(.is-reading)').wait_for()
  playing=api('/api/state');assert playing['phase']=='question' and playing['readUntil']<=playing['serverNow']<playing['deadline']
  assert playing['answered']==4
  api('/api/answer',{'token':players[-1]['token'],'turn':turn,'value':q['question']['options'][0]['id']})
  tv.locator('.theatrical-verdict').wait_for();tv.wait_for_timeout(1800)
  assert tv.locator('.verdict-answer h2').is_visible()
  assert api('/api/state')['phase']=='questionResult'
  print('Voice QA: real question Ogg request, start+done callbacks, read gate, timer, four answers, real phone + verdict OK',ogg[-1])
  browser.close()
finally:
 server.terminate();server.wait(timeout=10)
