"""Live phone/TV prologue: verify every puppet's actual painted viewport,
SVG equipment and suspension thread use the same coordinate system.
Run: CHROMIUM_PATH=/path/to/chrome-headless-shell python scripts/check-prologue-wardrobe.py
"""
from pathlib import Path
import json, os, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
output=root/'output';output.mkdir(exist_ok=True)
JS="""()=>[...document.querySelectorAll('.opening-cast .avatar-layered')].map(e=>{
 const canvas=e.querySelector('.puppet-canvas'),im=e.querySelector('img[data-avatar]'),body=canvas&&getComputedStyle(canvas).visibility==='visible'?canvas:im;
 const svg=e.querySelector('.wearable-overlay'),r=body.getBoundingClientRect(),w=e.getBoundingClientRect(),t=svg.getScreenCTM(),s=Math.min(r.width/360,r.height/480),left=r.left+(r.width-360*s)/2,top=r.bottom-480*s,ps=getComputedStyle(e,'::before');
 const ropeX=w.left+parseFloat(ps.left)*(w.width/e.offsetWidth),ropeY=w.top+(parseFloat(ps.top)+parseFloat(ps.height))*(w.height/e.offsetHeight);
 return {id:im.dataset.avatar,animated:body===canvas,body:[r.width,r.height],svg:[t.e,t.f,t.a,t.d],dx:Math.abs(t.e-left),dy:Math.abs(t.f-top),ds:Math.max(Math.abs(t.a-s),Math.abs(t.d-s)),rope:Math.max(Math.abs(ropeX-(t.e+Number(e.dataset.pinX)*t.a)),Math.abs(ropeY-(t.f+Number(e.dataset.pinY)*t.d)))};
})"""

def run(n,pw):
 sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
 server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
 base=f'http://127.0.0.1:{port}'
 def req(path,data=None):
  r=urllib.request.Request(base+path,data=json.dumps(data).encode() if data is not None else None,headers={'content-type':'application/json'});return json.load(urllib.request.urlopen(r,timeout=4))
 try:
  for _ in range(50):
   try:req('/api/state');break
   except Exception:time.sleep(.12)
  else:raise RuntimeError('server did not start')
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
  phone=browser.new_context(viewport={'width':320,'height':640}).new_page();phone.goto(base+'/join');phone.get_by_label('Ваше имя').fill('Наталья Морозова');phone.locator('[data-choose="1"]').click();phone.get_by_role('button',name='Присоединиться').click();phone.wait_for_selector('.phone-hero-preview');token=phone.evaluate("localStorage.getItem('deadly-new-year-token')")
  for i in range(1,n+1):
   t=token if i==1 else req('/api/join',{'name':'Игрок '+str(i),'avatar':i})['token'];req('/api/edit',{'token':t,'hat':(1,2,3,4,8)[(i-1)%5],'detail':(5,6,7)[(i-1)%3]})
  req('/api/start',{'token':token});deadline=time.monotonic()+15
  while req('/api/state')['phase']!='questionIntro':
   if time.monotonic()>deadline:raise AssertionError(req('/api/state')['phase'])
   time.sleep(.15)
  for motion in ('no-preference','reduce'):
   tv=browser.new_context(viewport={'width':800,'height':600},reduced_motion=motion,bypass_csp=True).new_page();tv.goto(base+'/tv');tv.wait_for_selector('.opening-puppet')
   if motion=='no-preference':
    for i in range((n+2)//3):
     tv.locator(f'.opening-prologue[data-intro-shot=g{i}]').wait_for(timeout=15000)
     assert tv.locator('.opening-guest:visible').count()==min(3,n-i*3)
   tv.locator('.opening-prologue[data-intro-shot=all]').wait_for(timeout=15000)
   if motion=='no-preference':tv.wait_for_function(f"()=>document.querySelectorAll('.opening-cast .puppet-ready').length==={n}")
   for width,height in ((800,600),(1920,1080)):
    tv.set_viewport_size({'width':width,'height':height});tv.wait_for_timeout(3000)
    results=tv.evaluate(JS);assert len(results)==n,results
    for el in results:
     assert el['animated']==(motion=='no-preference'),el
     assert max(el['dx'],el['dy'],el['rope'])<2 and el['ds']<.015,el
    tv.screenshot(path=str(output/f'prologue-wardrobe-{n}-{width}x{height}-{motion}.jpg'),type='jpeg',quality=90)
    print(n,width,height,motion,'PASS',flush=True)
   tv.context.close()
  browser.close()
 finally:
  server.terminate();server.wait(timeout=5)

with sync_playwright() as pw:
 for n in (5,8):run(n,pw)
