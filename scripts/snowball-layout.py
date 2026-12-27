"""Standalone QA on temporarily wired real TV/controller, using module snapshots."""
import json,os,pathlib,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1];out=root/'output';out.mkdir(exist_ok=True)
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
base=f'http://127.0.0.1:{port}';server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.12)
 samples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
 import {Game} from './src/game.mjs';import {SNOWBALL_ROOM,SNOWBALL_VARIANTS,createSnowballChallenge,snowballPublicData,resolveSnowballChallenge} from './src/snowball-room.mjs';
 const examples=[];for(const n of [5,8]){
  const g=new Game({seed:'snow-fixture'});const guests=Array.from({length:n},(_,i)=>g.join({name:process.env.SNOW_LONG_NAMES?'Длинное одинаковое имя '+i:['Александр-Длинное-Имя','Наталья Морозова','Серёжа','Полина','Ваня','Дедушка','Гость 7','Гость 8'][i]}));guests.forEach((p,i)=>g.edit(p.token,{hat:[0,1,2,3,4,8][i%6],detail:[0,5,6,7][i%4]}));
  const raw=g.publicState();let players=raw.players.map((p,i)=>({...p,sparks:i%3===0?0:3,atRisk:i%3===1}));
  for(const [variant,allHide] of [[SNOWBALL_VARIANTS[0],false],[SNOWBALL_VARIANTS[3],true]]){
   const ps=allHide?players.map(p=>({...p,atRisk:true})):players;
   const d=createSnowballChallenge(variant,()=>.42,ps),A=new Map();
   ps.forEach((p,i)=>A.set(p.id,d.roles[p.id]==='hide'?{type:'hide',bank:'b0',cover:i%2===0}:{type:'throw',bank:'b0'}));
   const r=resolveSnowballChallenge(d,A,ps),res={...r,entries:r.entries.map(x=>({...ps.find(q=>q.id===x.id),...x,delta:x.points}))};
   const st={...raw,players:ps,phase:'challenge',transition:null,challenge:{room:SNOWBALL_ROOM,...snowballPublicData(d,'challenge')},deadline:32000,phaseStarted:2000,serverNow:3500,turn:25,required:n,answered:2};
   for(const [phase,elapsed] of [['challengeIntro',700],['challenge',1500],['challengeResult',100],['challengeResult',900],['challengeResult',2200]]){
    examples.push({name:phase+'-'+elapsed+'-'+d.banks.length,n,s:{...st,phase,serverNow:2000+elapsed,result:phase==='challengeResult'?res:null}});
   }
   for(const role of allHide?['hide']:['hide','throw']){const p=ps.find(x=>d.roles[x.id]===role);examples.push({name:'phone-'+role+'-'+d.banks.length,n,s:{...st,me:{id:p.id,submitted:false,host:false,sparks:p.sparks,atRisk:p.atRisk,score:p.score},challenge:{room:SNOWBALL_ROOM,...snowballPublicData(d,'challenge',p)}}})}
  }
 }console.log(JSON.stringify(examples));
 """],cwd=root))
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  for item in samples:
   name=item['name'];n=item['n'];s=item['s']
   if os.environ.get('SNOW_CASE') and os.environ['SNOW_CASE'] not in name:continue
   phone=name.startswith('phone-')
   for width,height in ([(320,568),(390,844)] if phone else [(1920,1080),(1920,1200),(1280,720),(800,600)]):
    page=browser.new_page(viewport={'width':width,'height':height})
    errors=[];sent=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(s)))
    page.route('**/api/answer',lambda route:(sent.append(route.request.post_data_json),route.fulfill(status=200,content_type='application/json',body='{"accepted":true}')))
    if phone:page.add_init_script("localStorage.setItem('deadly-new-year-token','fixture');")
    page.goto(base+('/join' if phone else '/tv'))
    page.wait_for_selector('.snowball-phone' if phone else '.snowball-stage')
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(300)
    # Freeze deterministic CSS offset at exact server sample for visual QA.
    page.evaluate("""() => {for(const a of document.getAnimations()){if(a.animationName?.startsWith('snow')){a.pause();a.currentTime=0;}}}""")
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),(name,width,height,'horizontal overflow')
    if phone:
     send=page.locator('#snowball-send')
     assert send.is_disabled()
     if name.startswith('phone-hide'):
      page.locator('[data-snowbank=b0]').click()
      assert send.is_disabled()
      page.locator('[data-snow-cover=true]').click();assert send.is_enabled()
      page.locator('[data-snowbank=b1]').click()
      assert not sent
     else:
      ball=page.locator('#snowball-drag').bounding_box();target=page.locator('[data-snowbank=b1]').bounding_box()
      page.mouse.move(ball['x']+ball['width']/2,ball['y']+ball['height']/2);page.mouse.down()
      page.mouse.move(target['x']+target['width']/2,target['y']+target['height']/2,steps=6);page.mouse.up()
      assert send.is_enabled(),(name,width,height,'drag selection')
      assert not sent
     page.screenshot(path=str(out/f'snowball-{n}-{name}-{width}x{height}.jpg'),quality=92,full_page=True)
     send.click();page.wait_for_timeout(100)
     expected={'type':'hide','bank':'b1','cover':True} if name.startswith('phone-hide') else {'type':'throw','bank':'b1'}
     assert len(sent)==1 and sent[0]['value']==expected,sent
    else:
     page.wait_for_function("""()=>[...document.querySelectorAll('.snowball-stage img')].every(i=>i.complete&&i.naturalWidth>0)""",timeout=5000)
     metrics=page.evaluate("""()=>{const stage=document.querySelector('.snowball-stage'),r=stage.getBoundingClientRect();const actors=[...stage.querySelectorAll('.snowball-actor')].map(e=>{const b=e.getBoundingClientRect();return b.toJSON()});const props=[...stage.querySelectorAll('.snowbank')].map(e=>e.getBoundingClientRect().toJSON());const h=stage.querySelector('.snowball-heading').getBoundingClientRect();const field=stage.querySelector('.snowball-field').getBoundingClientRect();const actorBand=stage.querySelector('.snowball-actors').getBoundingClientRect();const modelHeights=[...stage.querySelectorAll('.snow-actor-model')].map(e=>e.getBoundingClientRect().height);const spills=[...stage.querySelectorAll('.snow-actor-model,.snowbank-occupant')].flatMap(e=>{const a=e.getBoundingClientRect();return [...e.querySelectorAll('.avatar-layered,img[data-avatar],.wearable-overlay')].filter(k=>{const b=k.getBoundingClientRect();return b.left<a.left-2||b.right>a.right+2||b.top<a.top-2||b.bottom>a.bottom+2}).map(k=>k.className?.baseVal??k.className)});return {h:h.toJSON(),field:field.toJSON(),actorBand:actorBand.toJSON(),overflow:stage.scrollHeight-stage.clientHeight,stage:r.toJSON(),actors,props,spills,modelHeights}}""")
     assert metrics['overflow']<=3 and not metrics['spills'] and min(metrics['modelHeights'])>=30,(n,name,width,height,metrics)
     assert metrics['h']['bottom']<=metrics['field']['top']+2 and metrics['field']['bottom']<=metrics['actorBand']['top']+2,(n,name,width,height,metrics)
     assert len(metrics['actors'])==n and all(a['top']>=0 and a['bottom']<=height+1 for a in metrics['actors'])
     nicks=page.locator('.snowball-actor>strong').evaluate_all("es=>es.map(e=>({text:e.textContent,scroll:e.scrollWidth,client:e.clientWidth,height:e.getBoundingClientRect().height,line:parseFloat(getComputedStyle(e).lineHeight)}))")
     assert len({x['text'] for x in nicks})==n and all(x['scroll']<=x['client']+1 and x['height']<=x['line']*2+2 for x in nicks),(n,name,width,height,nicks)
     if name.startswith('challenge-'):assert page.locator('.snowbank-occupant').count()==0
     if name.startswith('challengeResult'):assert page.locator('.snowbank-occupant').count()==s['challenge']['hideCount']
     page.screenshot(path=str(out/f'snowball-{n}-{name}-{width}x{height}.jpg'),quality=92)
    assert not errors,errors
    page.close()
   print(n,name,'PASS',flush=True)
  # A reconnect in reduced motion skips staged visual delays, never hides the outcome.
  sample=next(x['s'] for x in samples if x['name']=='challengeResult-100-4')
  page=browser.new_page(viewport={'width':800,'height':600},reduced_motion='reduce')
  page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(sample)))
  page.goto(base+'/tv');page.wait_for_selector('.snowball-result')
  assert page.locator('.snowball-portrait-after').first.evaluate("e=>getComputedStyle(e).opacity")=='1'
  assert page.locator('.snowball-summary-after').evaluate("e=>getComputedStyle(e).opacity")=='1'
  assert page.locator('.snowburst').first.evaluate("e=>getComputedStyle(e).display")=='none'
  page.close();browser.close();print('Reduced motion PASS',flush=True)
finally:server.terminate();server.wait(timeout=10)
