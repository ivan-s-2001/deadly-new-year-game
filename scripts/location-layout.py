"""Thirteen authored Rybinsk establishing views from actual Game snapshots.
Runs all four TV ratios, checks loaded real assets and fallback, saves screenshots.
"""
import os,json,subprocess,pathlib,socket,urllib.request,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1];out=root/'output';out.mkdir(exist_ok=True)
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL)
base=f'http://127.0.0.1:{port}'
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.12)
 samples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
 import {Game} from './src/game.mjs';import {rooms} from './src/content.mjs';import {shotMeta} from './public/cutscene.js';import {locationForRoom} from './public/locations.js';
 let g=new Game({seed:'street-test'});g.join({name:'Тест'});g.join({name:'Гость'});let s=g.publicState(),seen=new Set(),x=[];
 for(const room of rooms){const location=locationForRoom(room);if(seen.has(location.id))continue;seen.add(location.id);x.push({location,s:{...s,phase:'transition',transition:shotMeta('corridor','challengeIntro',{room}),serverNow:s.phaseStarted+550}})}console.log(JSON.stringify(x));
 """],cwd=root))
 assert len(samples)==13,(len(samples),[x['location']['id'] for x in samples])
 # Optional scoped repeat of the two new shots, all four ratios.
 selection=os.environ.get('LOCATION_QA_IDS','').split(',') if os.environ.get('LOCATION_QA_IDS') else None
 if selection:
  samples=[x for x in samples if x['location']['id'] in selection]
  assert len(samples)==len(selection), selection
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  page=browser.new_page();current={'sample':samples[0]['s']}
  page.route('**/api/state',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(current['sample'])))
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  for item in samples:
   loc=item['location'];current['sample']=item['s']
   for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    page.set_viewport_size({'width':width,'height':height})
    page.goto(base+'/tv');page.wait_for_selector('.location-establishing')
    page.evaluate("()=>document.fonts.ready")
    page.evaluate("""() => {for(const a of document.getAnimations()){if(/^(hall|located|location)/.test(a.animationName??'')){a.pause();a.currentTime=0;}}}""")
    # Verify actual artwork decoded and caption not clipped.
    assert page.evaluate("""async asset=>{let i=new Image();i.src='/art/'+asset+'.webp';await i.decode();return i.naturalWidth>1000&&i.naturalHeight>500}""",loc['asset'])
    assert page.locator('.location-caption strong').inner_text()==loc['name']
    r=page.locator('.location-caption').evaluate("""e=>{let a=e.getBoundingClientRect();return {bounds:a.toJSON(),width:innerWidth,height:innerHeight,client:[e.clientWidth,e.clientHeight],scroll:[e.scrollWidth,e.scrollHeight]}}""")
    assert r['bounds']['left']>=-1 and r['bounds']['right']<=width+1 and r['bounds']['top']>=-1 and r['bounds']['bottom']<=height+1 and r['scroll'][0]<=r['client'][0]+2 and r['scroll'][1]<=r['client'][1]+2,(loc['id'],width,height,r)
    assert page.locator('.location-establishing').evaluate("e=>getComputedStyle(e).opacity")== '1'
    if loc['id'] in ('rink','fair','sailboat','krestovaya','red-square'):
     glow=page.locator('.seasonal-location-glow')
     assert glow.count()==1,loc['id']
     g=glow.evaluate("""async e=>{const base=document.querySelector('.location-establishing-art'),c=document.querySelector('.location-caption'),box=n=>{let r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]},read=async n=>{let s=getComputedStyle(n),src=s.backgroundImage.slice(5,-2),i=new Image();i.src=src;await i.decode();return [i.naturalWidth,i.naturalHeight,s.backgroundSize,s.backgroundPosition]};return {base:await read(base),glow:await read(e),bbox:box(base),gbox:box(e),mix:getComputedStyle(e).mixBlendMode,interaction:getComputedStyle(e).pointerEvents,captionDepth:Number(getComputedStyle(c).zIndex),glowDepth:Number(getComputedStyle(e).zIndex),overflow:getComputedStyle(e.parentElement).overflow}}""")
     assert g['base']==g['glow'] and g['bbox']==g['gbox'] and g['mix']=='screen' and g['interaction']=='none' and g['captionDepth']>g['glowDepth'] and g['overflow']=='hidden',(loc['id'],width,height,g)
    page.screenshot(path=str(out/f"location-{loc['id']}-{width}x{height}.jpg"),quality=92)
   print(loc['id'],'4 sizes OK',flush=True)
  # Missing artwork: no missing-image icon, only neutral matte with text.
  current['sample']=samples[0]['s']
  page.route('**/art/'+samples[0]['location']['asset']+'.webp',lambda route:route.abort())
  page.goto(base+'/tv');page.wait_for_selector('.location-establishing')
  assert page.locator('.location-establishing img').count()==0
  assert page.locator('.location-establishing').evaluate("e=>getComputedStyle(e).backgroundImage.startsWith('radial-gradient')")
  page.screenshot(path=str(out/'location-fallback-800x600.jpg'),quality=92)
  print('missing asset fallback OK',flush=True)
  assert not errors,errors
  browser.close()
finally:server.terminate();server.wait(timeout=10)
