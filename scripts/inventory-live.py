"""Actual local TV + one real phone watch the inventory stream. No private answers."""
import os,pathlib,subprocess,time,socket,urllib.request,json
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent;PLAYERS=int(os.environ.get('INVENTORY_PLAYERS','5'));assert PLAYERS in (5,8);OUT=ROOT/'output'/(f'inventory-{PLAYERS}' if PLAYERS!=5 else '');OUT.mkdir(parents=True,exist_ok=True)
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
BASE=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','--input-type=module','-e',"import {createServer} from './src/server.mjs';import {Game} from './src/game.mjs';const game=new Game({seed:'inventory-live',enabledRoomIds:['estimate'],directingTiming:false});await createServer({port:Number(process.env.PORT),game});"],cwd=ROOT,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL)
def api(path,payload=None):
 req=urllib.request.Request(BASE+'/api/'+path,data=json.dumps(payload).encode() if payload is not None else None,headers={'content-type':'application/json'})
 return json.load(urllib.request.urlopen(req,timeout=5))
try:
 for _ in range(50):
  try:api('state');break
  except:time.sleep(.1)
 else:raise RuntimeError('No server')
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  tv=b.new_page(viewport={'width':1280,'height':720})
  ph=b.new_page(viewport={'width':320,'height':640},is_mobile=True,has_touch=True)
  tv.goto(BASE+'/tv')
  ph.goto(BASE+'/join');ph.locator('#name').fill('Ведущий');ph.locator('#join-form button[type=submit]').click();ph.locator('[data-act=start]').wait_for()
  host=ph.evaluate("localStorage.getItem('deadly-new-year-token')")
  others=[api('join',{'name':'Игрок '+str(x)})['token'] for x in range(2,PLAYERS+1)]
  api('config',{'token':host,'rounds':1});api('start',{'token':host});api('next',{'token':host})
  s=api('state')
  for t in [host]+others:api('answer',{'token':t,'turn':s['turn'],'value':s['question']['options'][0]['id']})
  api('next',{'token':host});api('next',{'token':host})
  tv.wait_for_selector('.inventory-open');ph.wait_for_selector('#inventory-plus')
  seen=set();count=0;last=0;lead_seen=False
  while True:
   s=api('state')
   if s['phase']!='preview':break
   c=s['challenge'];batch=c['batch']
   if batch is None:
    assert c['lead'] and not api('state?token='+host)['challenge'].get('batch')
    if not lead_seen:
     tv.set_viewport_size({'width':800,'height':600});tv.wait_for_selector('[data-inventory-progress]:has-text("сейчас начнётся")');tv.screenshot(path=str(OUT/'inventory-lead-800.jpg'))
     assert tv.locator('.inventory-item').count()==0;lead_seen=True
     ph.screenshot(path=str(OUT/'inventory-lead-phone.jpg'));tv.set_viewport_size({'width':1280,'height':720})
    tv.wait_for_timeout(120);continue
   if batch['index'] not in seen:
    seen.add(batch['index']);n=sum(x['name']==c['targetItem']['name'] for x in batch['items']);count+=n
    for _ in range(n):ph.locator('#inventory-plus').click()
    if not last and count>0:
     ph.locator('#inventory-minus').click();ph.locator('#inventory-plus').click()
     ph.reload();ph.wait_for_selector('#inventory-plus');assert int(ph.locator('#inventory-number').input_value())==count
     last=1
    if batch['index']==1:tv.screenshot(path=str(OUT/'inventory-preview-720.jpg'))
    if batch['index']==3:
     tv.set_viewport_size({'width':800,'height':600});tv.screenshot(path=str(OUT/'inventory-preview-800.jpg'))
   tv.wait_for_timeout(120)
  assert lead_seen and len(seen)==batch['total'],(lead_seen,seen,batch)
  assert not api('state?token='+host)['challenge'].get('batch')
  ph.wait_for_selector('#inventory-send');assert int(ph.locator('#inventory-number').input_value())==count
  ph.screenshot(path=str(OUT/'inventory-phone-320.jpg'));ph.set_viewport_size({'width':390,'height':844});ph.screenshot(path=str(OUT/'inventory-phone-390.jpg'))
  tv.set_viewport_size({'width':1920,'height':1080});tv.wait_for_selector('.inventory-closed');tv.screenshot(path=str(OUT/'inventory-closed-fhd.jpg'))
  ph.locator('#inventory-send').click();ph.wait_for_selector('.waiting')
  s=api('state')
  for i,t in enumerate(others):api('answer',{'token':t,'turn':s['turn'],'value':min(count+i+1,s['challenge']['max'])})
  tv.wait_for_selector('.inventory-reveal')
  # A fresh TV must actually observe one visible press cel before it settles.
  tv.wait_for_function("()=>{const x=document.querySelector('.inventory-stamp');return x&&+getComputedStyle(x).opacity>.8}",timeout=1200)
  tv.wait_for_function("()=>{const x=document.querySelector('.inventory-reveal');return x&&+getComputedStyle(x.querySelector('.inventory-ink-impression')).opacity>.8&&+getComputedStyle(x.querySelector('.inventory-count-copy')).opacity>.99&&+getComputedStyle(x.querySelector('.inventory-stamp')).opacity<.05}")
  assert int(tv.locator('.inventory-count-copy strong').text_content())==count
  for w,h in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
   tv.set_viewport_size({'width':w,'height':h});tv.wait_for_timeout(500);tv.screenshot(path=str(OUT/f'inventory-result-{w}x{h}.jpg'))
   d=tv.locator('.stage').evaluate("e=>({scroll:e.scrollHeight,client:e.clientHeight,bottom:e.getBoundingClientRect().bottom,H:innerHeight})")
   assert d['scroll']<=d['client']+3 and d['bottom']<=d['H']+2,d
  s=api('state');assert s['result']['meta']['count']==count and s['result']['entries'][0]['delta']==250
  print('Inventory live: counted',count,'targets across',len(seen),'actual TV batches; phone undo/reload/submit and 4 result formats PASS')
  b.close()
finally:server.terminate();server.wait(timeout=10)
