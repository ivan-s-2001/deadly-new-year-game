"""Independent physical inventory reveal: real Game fixtures, actual TV DOM,
   exact scene-local cels and late reconnect/reduced motion. No secret answer
   is added to the browser state."""
from pathlib import Path
import json,os,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'output';out.mkdir(exist_ok=True)
js="""import {Game} from './src/game.mjs';import assert from 'node:assert/strict';const out=[];for(const n of [5,8])for(const kind of ['short','dense']){let found;for(let seed=0;seed<500&&!found;seed++){let now=Date.now();const g=new Game({now:()=>now,seed:'inventory-result-'+seed,enabledRoomIds:['estimate'],directingTiming:false,cinematicTransitions:false});const u=Array.from({length:n},(_,i)=>g.join({name:'Длинное имя '+i,avatar:i+1}));g.start(u[0].token);g.players.forEach((p,i)=>{p.sparks=[2,0,1,3,1,2,3,0][i];p.atRisk=p.sparks>0&&i!==0;});g.newChallenge();const d=g.currentChallenge.data;if(kind==='short'?d.target>6:d.target<12)continue;g.setPhase('challengeIntro');g.startChallenge();g.startChallenge(true);for(let i=0;i<n;i++)g.answer(u[i].token,{turn:g.turn,value:Math.min(d.max,d.target+i%4)});assert.equal(g.phase,'challengeResult');found={n,kind,state:g.publicState()};}assert(found);out.push(found);}console.log(JSON.stringify(out));"""
cases=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=root))
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}';p=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL)
metrics="""()=>{const inv=document.querySelector('.inventory-reveal'),stamp=inv.querySelector('.inventory-stamp'),ink=inv.querySelector('.inventory-ink-impression'),copy=inv.querySelector('.inventory-count-copy'),items=[...inv.querySelectorAll('.inventory-result-item')],box=e=>e.getBoundingClientRect().toJSON(),cs=e=>getComputedStyle(e),nonempty=e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0,overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));const st=box(stamp),ir=box(ink),cr=box(copy),headline=document.querySelector('.room-outcome-title'),header=box(headline),actors=[...document.querySelectorAll('.cast .guest')].map(box),bbox=box(inv),paper=box(inv.querySelector('.inventory-reveal-paper')),stage=document.querySelector('.stage');const outside=b=>b.left<-1||b.right>innerWidth+1||b.top<-1||b.bottom>innerHeight+1;return{headline:+cs(headline).opacity,stamp:+cs(stamp).opacity,stampDisplay:cs(stamp).display,ink:+cs(ink).opacity,copy:+cs(copy).opacity,stampRect:st,inkRect:ir,copyRect:cr,paper,stampLoaded:stamp.complete&&stamp.naturalWidth>0,count:items.length,rows:inv.querySelector('.inventory-counted').dataset.rows,upperShelf:getComputedStyle(inv.querySelector('.inventory-counted'),'::before').display,ownBad:items.some(e=>{const r=box(e),im=e.querySelector('img'),t=box(im);return !im.complete||im.naturalWidth<1||outside(r)||t.width>r.width+1||t.height>r.height+1}),actorOverlap:actors.some(a=>overlap(a,paper)>15||overlap(a,bbox)>15),stampActorOverlap:actors.some(a=>overlap(a,st)>15),titleOverlap:overlap(header,st)>15,copyOverlap:overlap(cr,st),clip:outside(paper)||outside(bbox)||stage.scrollHeight>stage.clientHeight+3};}"""
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state',timeout=1);break
  except Exception:time.sleep(.12)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio']);sample={}
  for w,h in ((800,600),(1280,720),(1920,1080),(1920,1200)):
   if os.environ.get('OUTCOME_VIEWPORT') and os.environ['OUTCOME_VIEWPORT']!=f'{w}x{h}':continue
   ctx=browser.new_context(viewport={'width':w,'height':h});page=ctx.new_page()
   page.route('**/api/state*',lambda route:route.fulfill(content_type='application/json',body=json.dumps({**sample['state'],'serverNow':sample['state']['phaseStarted']+sample['elapsed']})))
   for c in cases:
    for t,reduced in ((190,'no-preference'),(405,'no-preference'),(570,'no-preference'),(1800,'no-preference'),(190,'reduce')):
     page.set_viewport_size({'width':w,'height':h});page.emulate_media(reduced_motion=reduced);sample.update(state=c['state'],elapsed=t);page.goto(base+'/tv',wait_until='domcontentloaded');a=page.locator('.inventory-reveal');a.wait_for();page.evaluate("document.fonts.ready");page.wait_for_function("()=>[...document.querySelectorAll('.inventory-reveal img')].every(e=>e.complete&&e.naturalWidth>0)");
     # Reset the local animation origin while retaining negative server delay.
     # Pose selection now depends entirely on serverNow-phaseStarted.
     a.evaluate("e=>{const stage=e.closest('.stage');for(const x of stage.getAnimations({subtree:true})){if(x.effect.target===stage){x.finish();continue;}x.pause();x.currentTime=0;}}")
     r=page.evaluate(metrics);expected=c['state']['result']['meta']['count'];assert r['count']==expected and r['stampLoaded'] and not r['ownBad'] and not r['clip'] and not r['actorOverlap'] and (r['upperShelf']=='none')==(expected<=6),(c['n'],c['kind'],w,h,t,reduced,r)
     if reduced=='reduce':assert r['stampDisplay']=='none' and r['ink']>.8 and r['copy']>.99,r
     elif t<480:assert r['headline']>.99 and r['stamp']>.95 and r['ink']<.1 and r['copy']<.1 and not r['stampActorOverlap'] and not r['titleOverlap'],r
     elif t<680:assert r['stamp']>.95 and r['ink']>.8 and r['copy']>.99 and not r['stampActorOverlap'] and not r['titleOverlap'],r
     else:assert r['headline']>.99 and r['stamp']<.05 and r['ink']>.8 and r['copy']>.99,r
     if (w,h) in ((800,600),(1920,1080),(1920,1200)) and reduced=='no-preference':page.screenshot(path=str(out/f'inventory-stamp-{c["n"]}-{c["kind"]}-{w}x{h}-{t}.jpg'),type='jpeg',quality=84)
     print(c['n'],c['kind'],expected,w,h,t,reduced,'PASS',flush=True)
   ctx.close()
  browser.close()
finally:p.terminate();p.wait(timeout=5)
