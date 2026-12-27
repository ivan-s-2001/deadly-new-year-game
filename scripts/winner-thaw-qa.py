"""Actual game-owned winner snapshots through shipped /tv and /join renderers."""
import json, os, pathlib, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'output';OUT.mkdir(exist_ok=True)
samples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {Game} from './src/game.mjs';
let fixtures=[];
for(const n of [5,8]){
 const g=new Game({seed:'ice-winner-qa',cinematicTransitions:false,directingTiming:false});
 const users=Array.from({length:n},(_,i)=>g.join({name:'Длинное имя игрока '+(i+1),avatar:i+1}));
 users.forEach((p,i)=>g.edit(p.token,{hat:[0,1,2,3,4,8][i%6],detail:[0,5,6,7][i%4]}));
 g.start(users[0].token);g.prepareFinal();g.setPhase('finalResult');
 g.players.forEach((p,i)=>{p.sparks=i===1||i%2===0?0:3;p.score=100+i*100;p.race=i===1?10:4+i%3;p.correct=2});
 g.complete();const s=g.publicState();if(s.winner!==g.players[1].id||s.result.entries[0].sparks!==0)throw Error('wrong fixture winner');
 fixtures.push({n,s,phone:g.publicState(users[1].token),loser:g.publicState(users[0].token),token:users[1].token,loserToken:users[0].token});
}
console.log(JSON.stringify(fixtures));
"""],cwd=ROOT))
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','src/server.mjs'],cwd=ROOT,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL)
errors=[]
try:
 for _ in range(60):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
  for item in samples:
   n=item['n']
   for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    page=browser.new_page(viewport={'width':width,'height':height})
    page.on('pageerror',lambda e:errors.append(str(e)))
    frame={'state':None}
    page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(frame['state'])))
    for elapsed,stage in [(100,'front'),(600,'crack'),(1080,'thaw'),(1700,'free'),(6000,'late'),(100,'reduced')]:
     frame['state']={**item['s'],'serverNow':item['s']['phaseStarted']+elapsed}
     page.emulate_media(reduced_motion='reduce' if stage=='reduced' else 'no-preference')
     page.goto(base+'/tv');page.wait_for_selector('.winner-doll-stage')
     page.evaluate('document.fonts.ready')
     # Sample authored state at the exact server elapsed offset, without
     # waiting for exact wall-clock browser loading or atlas warm-up.
     page.evaluate("""() => {for(const a of document.getAnimations()){if(/^(winnerPoseOne|winnerPoseTwo|winnerIceFront|winnerIceBack|finalCreditIn)$/.test(a.animationName)){a.pause();a.currentTime=0;}}}""")
     page.wait_for_function("""() => [...document.querySelectorAll('.winner-closeup img,.finale-credits-paper img')].every(x=>x.complete&&x.naturalWidth>0)""")
     data=page.evaluate("""() => {const a=document.querySelector('.winner-pose-one'),b=document.querySelector('.winner-pose-two'),front=a.querySelector('.puppet-ice-front'),bn=b.querySelector('img[data-avatar]'),name=document.querySelector('.winner-name'),nr=name.getBoundingClientRect(),ar=document.querySelector('.winner-doll-stage').getBoundingClientRect();return {first:Number(getComputedStyle(a).opacity),second:Number(getComputedStyle(b).opacity),art:getComputedStyle(front).backgroundImage,ice:Number(getComputedStyle(front).opacity),free:!bn.classList.contains('frozen')&&Number(getComputedStyle(b.querySelector('.puppet-ice-front')).opacity)===0,rankStillFrozen:document.querySelector('.credit-winner img[data-avatar]').classList.contains('frozen'),rows:document.querySelectorAll('.finale-cast-credits li').length,creditOK:[...document.querySelectorAll('.finale-cast-credits li')].every(li=>{const r=li.getBoundingClientRect(),p=li.closest('.finale-credits-paper').getBoundingClientRect();return r.top>=p.top&&r.bottom<=p.bottom&&r.left>=p.left&&r.right<=p.right&&[...li.querySelectorAll('.avatar-layered,img.credit-avatar,.wearable-overlay')].every(e=>{const b=e.getBoundingClientRect();return b.top>=r.top-1&&b.bottom<=r.bottom+1})}),nameOK:ar.bottom<=nr.top+1&&nr.bottom<=innerHeight&&[...name.children].every(c=>{const r=c.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.winner-name')===name}),width:document.documentElement.scrollWidth}}""")
     assert data['free'] and data['rankStillFrozen'] and data['rows']==n and data['creditOK'] and data['nameOK'] and data['width']==width,(n,width,height,stage,data)
     if stage in ['front','crack','thaw']:assert data['first']==1 and data['second']==0 and 'puppet-ice-'+stage+'.webp' in data['art'] and data['ice']>0,(n,width,height,stage,data)
     else:assert data['first']==0 and data['second']==1,(n,width,height,stage,data)
     page.screenshot(path=str(OUT/f'winner-thaw-{n}-{width}x{height}-{stage}.jpg'),type='jpeg',quality=92)
    page.close();print(n,width,height,'PASS three authored ice states, free, late reload, reduced motion',flush=True)
   for label,key,token in [('winner','phone','token'),('loser','loser','loserToken')]:
    page=browser.new_page(viewport={'width':390,'height':844});page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(f"localStorage.setItem('deadly-new-year-token',{json.dumps(item[token])})")
    page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(item[key])))
    page.goto(base+'/join');page.wait_for_selector('.phone-stage .waiting img[data-avatar]')
    assert page.locator('.phone-stage .waiting img[data-avatar]').evaluate("e => e.classList.contains('frozen')")== (label=='loser')
    page.screenshot(path=str(OUT/f'winner-thaw-{n}-phone-{label}.jpg'),type='jpeg',quality=92)
    page.close()
  assert not errors,errors
  browser.close()
finally:server.terminate();server.wait(timeout=10)
