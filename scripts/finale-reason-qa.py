"""Finale transition reason on actual Game state; no extra interstitial/time."""
from pathlib import Path
import json,os,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'output';out.mkdir(exist_ok=True)
js="""import {Game} from './src/game.mjs';import assert from 'node:assert/strict';const out=[];for(const n of [5,8])for(const mode of ['one','none','limit']){let now=Date.now();const g=new Game({now:()=>now,seed:n+mode,enabledRoomIds:['risk'],directingTiming:false,cinematicTransitions:false});const u=Array.from({length:n},(_,i)=>g.join({name:'Длинное имя '+i,avatar:i+1}));if(mode==='limit')g.setConfig(u[0].token,{rounds:1});g.start(u[0].token);g.players.forEach((p,i)=>{p.sparks=mode==='one'&&i===0?3:1;p.atRisk=mode!=='one'||i!==0;});g.newChallenge();g.setPhase('challengeIntro');g.startChallenge();for(const t of u)g.answer(t.token,{turn:g.turn,value:3});assert.equal(g.phase,'challengeResult');g.cinematicTransitions=true;g.next(u[0].token);const state=g.publicState();assert.equal(state.finalReason,mode);assert.equal(state.transition.kind,'finale');out.push({n,mode,state});}console.log(JSON.stringify(out));"""
cases=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=root))
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}';p=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL)
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state',timeout=1);break
  except Exception:time.sleep(.12)
 else:raise RuntimeError('server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio']);ctx=browser.new_context(viewport={'width':800,'height':600});page=ctx.new_page(); sample={}
  page.route('**/api/state*',lambda route:route.fulfill(content_type='application/json',body=json.dumps({**sample['state'],'serverNow':sample['state']['phaseStarted']+sample['elapsed']})))
  for w,h in ((800,600),(1280,720),(1920,1080),(1920,1200)):
   for c in cases:
    for reduced in ('no-preference','reduce'):
     page.set_viewport_size({'width':w,'height':h});page.emulate_media(reduced_motion=reduced);sample.update(state=c['state'],elapsed=6100);page.goto(base+'/tv',wait_until='domcontentloaded');a=page.locator('.finale-reason-caption');a.wait_for();page.wait_for_timeout(300)
     r=a.evaluate("""e=>{const box=x=>x.getBoundingClientRect().toJSON();const a=box(e),race=box(document.querySelector('.race-shot')),clock=box(document.querySelector('.entry-clock'));const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));return{reason:e.dataset.finalReason,visible:getComputedStyle(e.closest('.finale-entry-stage')).opacity,rect:a,clip:a.right>innerWidth||a.bottom>innerHeight||a.left<0||a.top<0,raceOverlap:overlap(a,race),clockOverlap:overlap(a,clock)}}""")
     assert r['reason']==c['mode'] and float(r['visible'])>.95 and not r['clip'] and not r['raceOverlap'] and not r['clockOverlap'],(w,h,c['n'],c['mode'],reduced,r)
     if w in (800,1920) and reduced=='no-preference':page.screenshot(path=str(out/f'final-reason-{c["n"]}-{c["mode"]}-{w}x{h}.jpg'),type='jpeg',quality=84)
     print(c['n'],c['mode'],w,h,reduced,'PASS',flush=True)
  browser.close()
finally:p.terminate();p.wait(timeout=5)
