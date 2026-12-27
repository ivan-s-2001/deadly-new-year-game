import os,json,subprocess,pathlib,socket,urllib.request,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parent.parent;out=root/'output';out.mkdir(exist_ok=True)
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
server=subprocess.Popen(['node','--input-type=module','-e',"import os from 'node:os'; os.networkInterfaces=()=>({test:[{internal:false,family:'IPv4',address:'127.0.0.1'}]}); const {createServer}=await import('./src/server.mjs');await createServer({port:Number(process.env.PORT),host:'127.0.0.1'});"],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL)
base=f'http://127.0.0.1:{port}'
def post(path,body):
 req=urllib.request.Request(base+'/api/'+path,data=json.dumps(body).encode(),headers={'Content-Type':'application/json'})
 return json.load(urllib.request.urlopen(req))
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  page=browser.new_page(bypass_csp=True,viewport={'width':1920,'height':1080})
  for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
   page.set_viewport_size({'width':width,'height':height});page.goto(base+'/');page.wait_for_timeout(650)
   page.screenshot(path=str(out/f'menu-{width}x{height}.jpg'),type='jpeg',quality=92)
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1 && document.documentElement.scrollHeight <= innerHeight+2'),(width,height)
  # Check that both layer groups actually change over time, and that the
  # accessibility preference turns both independent snow layers off.
  page.set_viewport_size({'width':1280,'height':720});page.goto(base+'/');page.wait_for_timeout(300)
  samples=[]
  for i in range(12):
   samples.append(page.locator('.window-glow,.entry-snow i').evaluate_all("(els)=>els.map(e=>{let s=getComputedStyle(e); return [s.opacity,s.backgroundPosition,s.animationName]})"))
   page.wait_for_timeout(500)
  assert len({str(x[:3]) for x in samples})>1 and len({str(x[3:]) for x in samples})>1
  page.emulate_media(reduced_motion='reduce')
  assert page.locator('.window-glow,.entry-snow i').evaluate_all("(els)=>els.every(e=>getComputedStyle(e).animationName==='none')")
  page.emulate_media(reduced_motion='no-preference')
  page.goto(base+'/tv');page.wait_for_selector('.cabinet-slots');page.wait_for_selector('#qr');page.wait_for_function('() => document.querySelector("#qr")?.naturalWidth > 0');page.wait_for_timeout(450)
  page.screenshot(path=str(out/'lobby-empty.jpg'),type='jpeg'); assert page.locator('.join-url').inner_text()==base+'/join'; assert urllib.request.urlopen(base+'/api/qr?index=0').headers.get_content_type()=='image/svg+xml'
  for i,name in enumerate(['Ваня','Наташа','Саша','Полина','Серёжа','Очень длинное имя игрока','Гость семь','Гость восемь']):
   post('join',{'name':name,'avatar':i+1})
   page.locator(".cabinet-guest").nth(i).wait_for()
   if i in (4,7):
    for w,h in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
     page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(650)
     page.screenshot(path=str(out/f'lobby-{i+1}-{w}x{h}.jpg'),type='jpeg',quality=93)
     m=page.evaluate("""()=>{const r=e=>e.getBoundingClientRect();const reg=r(document.querySelector('.lobby-registration')),cab=r(document.querySelector('.lobby-cabinet')); return {doc:document.documentElement.scrollWidth-innerWidth,registerEnd:reg.right, cabinetStart:cab.left, registerBottom:reg.bottom, cabinetBottom:Math.max(cab.bottom,r(document.querySelector('.cabinet-body')).bottom,r(document.querySelector('.cabinet-wait')).bottom), viewport:innerHeight,slots:document.querySelectorAll('.cabinet-slots>*').length,avatars:[...document.querySelectorAll('.cabinet-guest')].map(e=>{let b=r(e),a=r(e.querySelector('.avatar')),n=r(e.querySelector('.guest-name'));return {inside:a.top>=b.top-1&&a.bottom<=n.top+2&&n.bottom<=b.bottom+1,h:a.height,w:a.width,n:n.height};})};}""")
     print(i+1,w,h,m,flush=True)
     assert m['doc']<=1 and m['registerEnd']<=m['cabinetStart']+2 and max(m['registerBottom'],m['cabinetBottom'])<=m['viewport']+2 and m['slots']==8 and all(x['inside'] and x['h']>10 and x['n']>8 for x in m['avatars']),(i,w,h,m)
  phone=browser.new_page(viewport={'width':320,'height':712});phone.goto(base+'/join');phone.wait_for_selector('#join-form');assert phone.locator('#name').count()==1;browser.close()
finally: server.terminate();server.wait(timeout=10)
