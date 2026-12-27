import os,subprocess,pathlib,socket,urllib.request,time,json
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parent.parent
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL)
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except:time.sleep(.1)
 sample=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {Game} from './src/game.mjs';const g=new Game({seed:'qa'});let a=g.join({name:'One'});g.join({name:'Two'});g.start(a.token);g.setPhase('question',35);console.log(JSON.stringify(g.publicState()));"],cwd=root))
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  p=b.new_page(viewport={'width':1280,'height':720})
  p.goto(base+'/tv');p.wait_for_selector('.lobby-stage')
  assert p.locator('#sound-master').evaluate('e=>Number(getComputedStyle(e).opacity)')==1
  p.route('**/api/state',lambda r:r.fulfill(status=200,content_type='application/json',body=json.dumps(sample)))
  p.reload();p.wait_for_selector('.theatrical-quiz');p.mouse.move(640,350);p.wait_for_timeout(300)
  assert p.locator('#sound-master').evaluate('e=>Number(getComputedStyle(e).opacity)')==0
  p.locator('#sound-master').hover();p.wait_for_timeout(300)
  assert p.locator('#sound-master').evaluate('e=>Number(getComputedStyle(e).opacity)')==1
  p.mouse.move(640,350);p.locator('#sound-toggle').focus();p.wait_for_timeout(250)
  assert p.locator('#sound-toggle').evaluate('e=>Number(getComputedStyle(e).opacity)')==1
  p.locator('#sound-toggle').click();assert p.locator('.sound-panel').count()==1
  p.mouse.move(640,350);p.wait_for_timeout(250)
  assert p.locator('#sound-toggle').evaluate('e=>Number(getComputedStyle(e).opacity)')==1
  print('TV controls: lobby visible, gameplay hidden unless hover/focus, popup stays visible PASS')
finally:server.terminate();server.wait()
