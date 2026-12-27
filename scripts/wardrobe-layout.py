"""Exercise the actual phone + TV wardrobe via the local game entry points.
Screenshots are real browser frames (not the asset contact sheets).
Run with optional CHROMIUM_PATH; the main CI's playwright install also works.
"""
import os, json, socket, subprocess, time, urllib.request, pathlib, shutil, copy, tempfile
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
out=root/'output';out.mkdir(exist_ok=True)
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
base=f'http://127.0.0.1:{port}'
def req(path,data=None):
 r=urllib.request.Request(base+path,data=json.dumps(data).encode() if data is not None else None,headers={'content-type':'application/json'});return json.load(urllib.request.urlopen(r,timeout=4))
def state(token=None):return req('/api/state'+('?token='+token if token else ''))
def post(path,token,**data):return req('/api/'+path,{'token':token,**data})
def await_state(phase,seconds=12):
 deadline=time.monotonic()+seconds
 while time.monotonic()<deadline:
  s=state()
  if s['phase']==phase:return s
  time.sleep(.15)
 raise AssertionError(('phase',phase,state()['phase']))
def join(page,name,id):
 page.goto(base+'/join');page.get_by_label('Ваше имя').fill(name);page.locator(f'[data-choose="{id}"]').click();page.get_by_role('button',name='Присоединиться').click();page.wait_for_selector('.phone-hero-preview');return page.evaluate("localStorage.getItem('deadly-new-year-token')")
def equip(page,slot,id):
 target=page.locator(f'button[data-{slot}="{id}"]');target.scroll_into_view_if_needed();shelf=target.locator('xpath=..');before=shelf.evaluate('e=>e.scrollLeft');target.click();page.wait_for_function(f'()=>document.querySelector(\'button[data-{slot}="{id}"]\')?.getAttribute("aria-pressed")==="true"');after=shelf.evaluate('e=>e.scrollLeft');assert abs(after-before)<4,(slot,before,after)
def no_horizontal(page):
 assert page.evaluate('()=>document.documentElement.scrollWidth <= innerWidth+1')
def snapshot(page,name):
 no_horizontal(page);page.screenshot(path=str(out/name),type='jpeg',quality=93)
try:
 for _ in range(50):
  try: state();break
  except Exception:time.sleep(.12)
 else: raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  exe=os.environ.get('CHROMIUM_PATH') or (None if pathlib.Path(pw.chromium.executable_path).exists() else shutil.which('chromium'))
  browser=pw.chromium.launch(headless=True,executable_path=exe,args=['--no-sandbox'] if exe else [])
  tv_ctx=browser.new_context(viewport={'width':1920,'height':1080},bypass_csp=True);tv=tv_ctx.new_page();tv.goto(base+'/tv');tv.wait_for_selector('.lobby-stage')
  host_ctx=browser.new_context(viewport={'width':390,'height':844},bypass_csp=True);host=host_ctx.new_page();ht=join(host,'Иван',1);pid=state(ht)['me']['id']
  phone_ctx=browser.new_context(viewport={'width':320,'height':640},bypass_csp=True);phone=phone_ctx.new_page();pt=join(phone,'Наташа',2);pid2=state(pt)['me']['id']
  assert host.evaluate("()=>[...document.styleSheets].some(x=>x.href?.includes('puppets-new.css'))"), 'include puppets-new.css in index.html'
  equip(host,'hat',8);equip(host,'detail',7);equip(phone,'hat',2);equip(phone,'detail',6)
  assert state(ht)['players'][0]['hat']==8 and state(ht)['players'][0]['detail']==7
  # Reopened phone remembers the actual server-side selection and live previews.
  host.reload();host.wait_for_selector('.phone-hero-preview');assert host.locator('[data-hat="8"]').get_attribute('aria-pressed')=='true';assert host.locator('[data-detail="7"]').get_attribute('aria-pressed')=='true'
  host.wait_for_function("()=>document.querySelector('.phone-hero-preview .puppet-slot')?.classList.contains('puppet-ready')")
  for p,name in [(host,'390'),(phone,'320')]:
   p.evaluate('window.scrollTo(0,0)');snapshot(p,f'wardrobe-phone-{name}.jpg');p.locator('[data-shelf="detail"]').scroll_into_view_if_needed();snapshot(p,f'wardrobe-phone-{name}-shelves.jpg')
  tv.wait_for_function(f"()=>document.querySelector('[data-player=\"{pid}\"] .avatar-layered')?.dataset.wearHat==='8'")
  assert tv.locator(f'[data-player="{pid}"] .wearable-back image').count()==1
  assert tv.locator(f'[data-player="{pid}"] .wearable-front image').count()==5
  tokens=[ht,pt]
  for id in range(3,9):
   a=req('/api/join',{'name':'Игрок '+str(id),'avatar':id});tokens.append(a['token']);post('edit',a['token'],hat=[1,2,3,4,8][id%5],detail=[5,6,7][id%3])
   if id==5:
    tv.wait_for_function("()=>document.querySelectorAll('.cast .guest').length===5")
    tv.wait_for_timeout(950);snapshot(tv,'wardrobe-tv-five.jpg')
  tv.wait_for_function("()=>document.querySelectorAll('.cast .guest').length===8")
  tv.wait_for_function("()=>[...document.querySelectorAll('.cast .guest .puppet-slot')].length===8&&[...document.querySelectorAll('.cast .guest .puppet-slot')].every(e=>e.classList.contains('puppet-ready'))")
  for width,height in [(1920,1080),(1280,720),(800,600)]:
   tv.set_viewport_size({'width':width,'height':height});tv.wait_for_timeout(350);snapshot(tv,f'wardrobe-tv-eight-{width}x{height}.jpg')
   assert tv.evaluate("()=>[...document.querySelectorAll('.cast .guest')].every(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1})"),f'cast overflow at {width}x{height}'
  tv.set_viewport_size({'width':1920,'height':1080})
  # Inspect the frozen state renderer with the *real* server snapshot, changing
  # only one player's sparks in a separate fixture page; this is a visual test,
  # not a claim that the fixture played the round that froze the player.
  frozen=copy.deepcopy(state());frozen['players'][0]['sparks']=0
  fixture_ctx=browser.new_context(viewport={'width':1280,'height':720},bypass_csp=True);fixture=fixture_ctx.new_page();fixture.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(frozen,ensure_ascii=False)));fixture.goto(base+'/tv');fixture.wait_for_selector(f'[data-player="{pid}"] img.frozen');fixture.wait_for_timeout(900);assert fixture.locator(f'[data-player="{pid}"] .avatar-layered').evaluate("e=>getComputedStyle(e.querySelector('.puppet-ice-back')).opacity==='1'&&getComputedStyle(e.querySelector('.puppet-ice-front')).backgroundImage.includes('puppet-ice-front.webp')");snapshot(fixture,'wardrobe-tv-frozen-fixture.jpg');fixture_ctx.close()
  # Actual game round: response state moves thinking → answered with no costume detach.
  post('start',ht);await_state('questionIntro');post('next',ht);q=await_state('question')
  tv.wait_for_function(f"()=>document.querySelector('[data-player=\"{pid}\"] img[data-avatar]')?.dataset.art?.endsWith('-thinking')")
  host.wait_for_selector('[data-value]');host.locator('[data-value]').first.click();host.wait_for_selector('.waiting')
  tv.wait_for_function(f"()=>document.querySelector('[data-player=\"{pid}\"] img[data-avatar]')?.dataset.art?.endsWith('-answered')")
  tv.wait_for_timeout(600);assert tv.locator(f'[data-player="{pid}"] .avatar-layered').get_attribute('data-wear-hat')=='8';snapshot(tv,'wardrobe-tv-answer-locked.jpg')
  for token in tokens[1:]:post('answer',token,turn=q['turn'],value=q['question']['options'][1]['id'])
  await_state('questionResult');tv.wait_for_function("()=>document.querySelector('[data-phase=\"questionResult\"]')!==null");tv.wait_for_timeout(1800)
  assert tv.locator(f'[data-player="{pid}"] .avatar-layered').count()>=1
  assert tv.locator(f'[data-player="{pid}"] .avatar-layered').first.get_attribute('data-wear-hat')=='8'
  snapshot(tv,'wardrobe-tv-result.jpg')
  assert host.locator('.phone-result .avatar-layered').get_attribute('data-wear-hat')=='8'
  snapshot(host,'wardrobe-phone-result.jpg')
  print('Verified actual phone selection/reload, TV 5+8 on 3 sizes, thinking/answered/result; frozen renderer via fixture.')
  browser.close()
finally:
 server.terminate()
 try:server.wait(timeout=5)
 except subprocess.TimeoutExpired:server.kill()
