"""Visual geometry regression for the real ice cube on every gameplay kind.
Routes production publicState fixtures to the actual /tv renderer; verifies
newly frozen and thawed actors after reveal, not a human playtest.
"""
from pathlib import Path
import os, json, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'output';out.mkdir(exist_ok=True)
cases=json.loads(subprocess.check_output(['node',str(root/'scripts/reference-qa-fixtures.mjs')],cwd=root))
selected={'lobby','quiz-question','quiz-result','room-score','risk-result','boxes-result','final-question-ties','final-reveal','complete'}
cases=[c for c in cases if c['id'] in selected]
# Reset normally clears frost in lobby. Test the renderer's explicit cold
# fixture rather than pretending a real lobby permits frozen choices.
for c in cases:
 if c['id']=='lobby':c['state']['players'][0]['sparks']=0
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.PIPE,stderr=subprocess.STDOUT);base=f'http://127.0.0.1:{port}'
JS="""()=>{const visible=e=>{if(!e)return false;for(let p=e;p&&p.nodeType===1;p=p.parentElement){let s=getComputedStyle(p);if(s.visibility==='hidden'||s.display==='none'||+s.opacity<.08)return false;}let r=e.getBoundingClientRect();return r.width>1&&r.height>1&&r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight};let rows=[];for(const e of document.querySelectorAll('.avatar-layered')){if(!visible(e))continue;let im=e.querySelector('img[data-avatar]'),b=e.querySelector('.puppet-ice-back'),f=e.querySelector('.puppet-ice-front');if(!im||!b||!f)continue;let box=e.getBoundingClientRect(),rb=b.getBoundingClientRect(),rf=f.getBoundingClientRect(),bs=getComputedStyle(b),fs=getComputedStyle(f),cold=im.classList.contains('frozen'),actor=e.closest('[data-player]');let match=[rb,rf].every(r=>['left','right','top','bottom'].every(k=>Math.abs(r[k]-box[k])<1.5));rows.push({id:actor?.dataset.player||im.dataset.avatar,cold,back:+bs.opacity,front:+fs.opacity,frontFile:fs.backgroundImage,backFile:bs.backgroundImage,match,layerOrder:+bs.zIndex<1&&+fs.zIndex>2,box:[box.x,box.y,box.width,box.height]});}return rows;}"""
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state',timeout=1);break
  except Exception:time.sleep(.12)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio']);ctx=browser.new_context(viewport={'width':800,'height':600});page=ctx.new_page();sample={}
  page.route('**/api/state*',lambda route:route.fulfill(content_type='application/json',body=json.dumps({**sample['state'],'serverNow':sample['state']['serverNow']+round((time.monotonic()-sample['started'])*1000)})))
  count=0
  for width,height in ((800,600),(1280,720),(1920,1080),(1920,1200)):
   page.set_viewport_size({'width':width,'height':height})
   for c in cases:
    sample.update(state=c['state'],started=time.monotonic());page.goto(base+'/tv',wait_until='domcontentloaded');page.locator('.tv[data-phase]').wait_for();page.wait_for_timeout(3200)
    rows=page.evaluate(JS);cold=[r for r in rows if r['cold']];assert rows,(c['id'],width,height)
    for r in rows:
     assert r['match'] and r['layerOrder'],(c['id'],width,height,r)
     if r['cold']:assert r['back']>.99 and r['front']>.99 and 'puppet-ice-front.webp' in r['frontFile'] and 'puppet-ice-back.webp' in r['backFile'],(c['id'],width,height,r)
     else:assert r['back']<.01 and r['front']<.01,(c['id'],width,height,r)
    assert cold or c['id']=='complete',(c['id'],width,height,'no visible frozen actor')
    page.screenshot(path=str(out/f'ice-{c["n"]}-{c["id"]}-{width}x{height}.jpg'),type='jpeg',quality=84);count+=1
    print(c['n'],c['id'],width,height,len(cold),'frozen PASS',flush=True)
  print(count,'rendered ice states passed')
  browser.close()
finally:
 server.terminate();server.wait(timeout=5)
