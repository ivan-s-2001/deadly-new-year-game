"""Physical room fittings; real Game snapshots with the shipped TV renderer."""
from pathlib import Path
import os,json,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'output';out.mkdir(exist_ok=True)
cases=json.loads(subprocess.check_output(['node','scripts/reference-qa-fixtures.mjs'],cwd=root))
selected=['memory-active','memory-result','risk-active','risk-result','estimate-lead','signal-active-ready','dial-result','route-active','route-result','snowball-active']
selected=os.environ.get('GROUND_CASES',','.join(selected)).split(',')
cases=[x for x in cases if x['id'] in selected];assert len(cases)==len(selected)*2
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
base=f'http://127.0.0.1:{port}';p=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL)
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.12)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio']);page=b.new_page(viewport={'width':800,'height':600});state={};errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/api/state*',lambda route:route.fulfill(content_type='application/json',body=json.dumps(state)))
  for w,h in [(800,600),(1280,720),(1920,1080),(1920,1200)]:
   page.set_viewport_size({'width':w,'height':h})
   for c in cases:
    state.clear();state.update(c['state']);page.goto(base+'/tv',wait_until='domcontentloaded');page.locator('.tv[data-phase]').wait_for();page.wait_for_timeout(500)
    if c['id'].startswith('route'):
     stand=page.locator('.route-stand');stand.wait_for();data=stand.evaluate("""e=>{let b=e.getBoundingClientRect(),m=e.parentNode.querySelector('.route-board').getBoundingClientRect();return {loaded:e.complete&&e.naturalWidth>0,stand:b.toJSON(),map:m.toJSON(),z:Number(getComputedStyle(e).zIndex),mapZ:Number(getComputedStyle(e.parentNode.querySelector('.route-board')).zIndex),caption:[...document.querySelectorAll('.guest-name,.room-outcome-note')].map(e=>e.getBoundingClientRect().toJSON())}}""");a=data['stand'];m=data['map'];assert data['loaded'] and abs(a['top']-m['bottom'])<m['height']*.05 and a['bottom']<h+2 and a['bottom']>h*.87 and a['width']>=m['width']-1 and data['mapZ']>data['z'],(w,h,c['id'],data)
     assert page.locator('.room-grounding').count()==0
    elif c['id'].startswith('snowball'):
     assert page.locator('.room-grounding').count()==0
    else:
     page.locator('.room-grounding .grounding-string').first.wait_for(state='attached');data=page.locator('.room-grounding').evaluate("""e=>{const box=x=>x.getBoundingClientRect().toJSON(),draw=[...e.querySelectorAll('.grounding-string')].map(n=>({x:Number(n.getAttribute('x1')),y1:Number(n.getAttribute('y1')),y2:Number(n.getAttribute('y2'))})),actors=[...document.querySelectorAll('.cast > .guest')].slice(4).map(n=>box(n.querySelector('img[data-avatar]'))),prop=box(document.querySelector('.room-action'));return{draw,actors,prop,depth:Number(getComputedStyle(e).zIndex),actorDepth:Number(getComputedStyle(document.querySelector('.cast > .guest')).zIndex),tv:box(e.parentElement),interaction:getComputedStyle(e).pointerEvents}}""")
     assert len(data['draw'])==c['n']-4 and data['depth']<data['actorDepth'] and data['interaction']=='none',(w,h,c['id'],data)
     for line in data['draw']:
      assert line['y2']>line['y1'] and line['y1']>0 and line['x']>0 and line['x']<w and line['y2']<h,(w,h,c['id'],line)
      prop=data['prop'];tv=data['tv'];assert any(a['left']-tv['left']-2<=line['x']<=a['right']-tv['left']+2 and a['top']-tv['top']-3<=line['y2']<=a['top']-tv['top']+a['height']*.58 for a in data['actors']),(w,h,c['id'],line,data['actors']);assert not (prop['left']-tv['left']+2<line['x']<prop['right']-tv['left']-2),(w,h,c['id'],line,prop)
    if c['id'] in ['memory-active','risk-result','route-active','route-result','snowball-active']:
     page.screenshot(path=str(out/f'grounding-{c["n"]}-{c["id"]}-{w}x{h}.jpg'),type='jpeg',quality=90)
    print(c['n'],c['id'],w,h,'PASS',flush=True)
  assert not errors,errors;b.close()
finally:p.terminate();p.wait(timeout=10)
