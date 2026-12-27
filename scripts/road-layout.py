"""Fast independent visual preflight of the finale, before the full playthrough."""
import os,json,subprocess,pathlib,socket,urllib.request,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent
out=root/'output';out.mkdir(exist_ok=True)
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL)
base=f'http://127.0.0.1:{port}'
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('server did not start')
 samples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""import {Game} from './src/game.mjs';import {finals} from './src/content.mjs';let examples=[];for(const n of [5,8]){const g=new Game({seed:'physical-final-test'});const guests=Array.from({length:n},(_,i)=>g.join({name:'Длинное имя игрока '+i}));g.start(guests[0].token);g.prepareFinal();g.players.forEach((p,i)=>p.race=[0,1,2,3,5,7,9,10][i]);const byLength=[...finals].sort((a,b)=>b.text.length-a.text.length);g.finalPlan[0]=g.shuffledQuestion(byLength[0]);g.setPhase('finalIntro');examples.push(g.publicState());g.setPhase('finalQuestion',25);examples.push(g.publicState());const q=g.finalPlan[0];for(let i=0;i<n;i++){g.answer(guests[i].token,{turn:g.turn,value:i%2===0?q.correct:q.options.find(x=>x.id!==q.correct).id});}examples.push(g.publicState());}console.log(JSON.stringify(examples));"""],cwd=root))
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1920,'height':1080})
  current={'sample':samples[0]};page.route('**/api/state',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(current['sample'])))
  for i,sample in enumerate(samples):
   current['sample']=sample;page.goto(base+'/tv');page.wait_for_selector('.road-race')
   assert page.locator('.road-lane').evaluate_all('ls=>ls.map(e=>e.dataset.player)')==[p['id'] for p in sample['players']]
   for p in sample['players']:
    lane=page.locator('.road-lane[data-player="'+p['id']+'"]');actual=min(p['race'],sample['raceGoal']);assert lane.locator('.road-marker').get_attribute('data-position')==str(actual);assert lane.locator('.road-footprint').count()==actual
   for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    page.set_viewport_size({'width':width,'height':height});page.evaluate('document.fonts.ready');page.wait_for_timeout(800)
    page.screenshot(path=str(out/f'24-road-{len(sample["players"])}guests-{sample["phase"]}-{width}x{height}.jpg'),type='jpeg',quality=92)
    data=page.evaluate("""() => {let st=document.querySelector('.stage'),c=document.querySelector('.cast'),h=document.querySelector('.q-header h2'),b=document.querySelector('.question-body'); return {overflow:st.scrollHeight-st.clientHeight,width:document.documentElement.scrollWidth-innerWidth,castOverlap:c&&getComputedStyle(c).display!=='none'?st.getBoundingClientRect().bottom-c.getBoundingClientRect().top:0,textOverlap:h&&b?h.getBoundingClientRect().bottom-b.getBoundingClientRect().top:0}}""")
    assert data['overflow']<=3 and data['width']<=1 and data['castOverlap']<=2 and data['textOverlap']<=1,(i,width,height,data)
    metrics=page.locator('.road-field').evaluate("""e=>{const box=e.getBoundingClientRect(),g=e.querySelector('.road-finish').getBoundingClientRect();return [...e.querySelectorAll('.road-lane')].map(l=>{const a=l.querySelector('.road-marker').getBoundingClientRect(),t=l.querySelector('.road-track').getBoundingClientRect();return {x:a.left>=t.left-3&&a.right<=t.right+3,gate:a.right<=g.left+2,y:a.top>=box.top-2&&a.bottom<=box.bottom+2,marker:a.toJSON(),track:t.toJSON()}})}""")
    assert all(v['x'] and v['gate'] and v['y'] for v in metrics),(i,width,height,metrics)
   print(f'{len(sample["players"])} guests {sample["phase"]}: 4 sizes OK',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
