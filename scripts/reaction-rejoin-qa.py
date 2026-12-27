"""Production /tv actor reveal regression from actual publicState fixtures."""
from pathlib import Path
import json,os,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'output';out.mkdir(exist_ok=True)
thaw_only=os.environ.get('REACTION_THAW_ONLY')=='1'
fixtures=json.loads(subprocess.check_output(['node',str(root/'scripts'/('reaction-thaw-fixtures.mjs' if thaw_only else 'reference-qa-fixtures.mjs'))],cwd=root))
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}';p=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL)
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state',timeout=1);break
  except Exception:time.sleep(.12)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio']);ctx=browser.new_context(viewport={'width':800,'height':600});page=ctx.new_page(); sample={}
  page.route('**/api/state*',lambda route:route.fulfill(content_type='application/json',body=json.dumps({**sample['state'],'serverNow':sample['state']['phaseStarted']+sample['elapsed']+round((time.monotonic()-sample['started'])*1000)})))
  for n in (5,8):
   for kind in ('risk','boxes'):
    case=next(c for c in fixtures if c['id']==kind+('-thaw' if thaw_only else '-result') and c['n']==n)
    guest=next(e for e in case['state']['result']['entries'] if e['sparkDelta']>0 and e['sparks']==1) if thaw_only else next(e for e in case['state']['result']['entries'] if e['sparkDelta']<0 and e['sparks']==0);sel=f'.guest[data-player="{guest["id"]}"]';
    for name,elapsed,reduced in [('fresh',0,'no-preference'),('mid',300,'no-preference'),('late',4200,'no-preference'),('reduce',0,'reduce')]:
     sample.update(state=case['state'],elapsed=elapsed,started=time.monotonic());page.emulate_media(reduced_motion=reduced);page.goto(base+'/tv',wait_until='domcontentloaded');a=page.locator(sel);a.wait_for(state='attached');
     x=a.evaluate("e=>({settled:e.dataset.reactionSettled,delay:parseFloat(e.style.getPropertyValue('--react-delay')),frozen:e.querySelector('img[data-avatar]').classList.contains('frozen'),freeze:e.dataset.freeze,thaw:e.dataset.thaw,anim:getComputedStyle(e.querySelector('img[data-avatar]')).animationName,score:[...e.querySelectorAll('[data-score-to]')].map(x=>[x.textContent,x.dataset.scoreFrom,x.dataset.scoreTo])})")
     if name=='late':
      assert x['settled']=='true' and x['frozen']==(not thaw_only) and x['freeze']=='false' and x['thaw']=='false' and x['delay']==0 and x['anim']=='none', (n,kind,name,x)
      assert all(a==b==c for a,b,c in x['score']),x
     elif name=='reduce':assert x['frozen']==(not thaw_only),(n,kind,name,x)
     else:
      assert x['settled']=='false' and x['frozen']==thaw_only and x['freeze']==('false' if thaw_only else 'true') and x['thaw']==('true' if thaw_only else 'false') and x['delay']>0,(n,kind,name,x)
      if name=='fresh':fresh=x['delay']
      else:assert fresh-x['delay']>150,(fresh,x)
      page.wait_for_function("([sel,wanted])=>document.querySelector(sel)?.querySelector('img[data-avatar]')?.classList.contains('frozen')===wanted",arg=[sel,not thaw_only],timeout=x['delay']+2000)
     page.screenshot(path=str(out/f'rejoin-{n}-{kind}-{name}{"-thaw" if thaw_only else ""}.jpg'),type='jpeg',quality=84)
     print(n,kind,name,x,flush=True)
  browser.close()
finally:p.terminate();p.wait(timeout=5)
