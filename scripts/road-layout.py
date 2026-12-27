"""Independent finale layout preflight, actual Chromium DOM and endpoint.

Tests use snapshots built by the authoritative Game engine, never fake winner
selection or client answer computation. Synthetic edge positions exercise all
players on an identical step and overflow beyond the finish.
"""
import os,json,subprocess,pathlib,socket,urllib.request,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent
out=root/'output';out.mkdir(exist_ok=True)
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL)
base=f'http://127.0.0.1:{port}'
SIZES=[(1920,1080),(1920,1200),(1280,720),(800,600)]
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.12)
 else:raise RuntimeError('server did not start')
 samples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
 import {Game} from './src/game.mjs';
 import {finals} from './src/content.mjs';
 import {shotMeta} from './public/cutscene.js';
 let examples=[],clock=Date.now();
 for(const n of [5,8]){
   let g=new Game({seed:'physical-final-test',now:()=>clock});
   const guests=Array.from({length:n},(_,i)=>g.join({name:'Длинное имя игрока '+i}));
   const host=guests[0].token;
   guests.forEach((p,i)=>g.edit(p.token,{hat:[0,1,2,3,4,8][i%6],detail:[0,5,6,7][i%4]}));
   g.start(host);g.prepareFinal();
   g.players.forEach((p,i)=>{p.race=[0,1,2,3,5,7,9,10][i];p.sparks=i%3===0?0:3;p.score=330+i*100});
   const byLength=[...finals].sort((a,b)=>b.text.length-a.text.length);
   g.finalPlan[0]=g.shuffledQuestion(byLength[0]);
   const add=(name,patch={})=>{const s=g.publicState();s.serverNow=s.phaseStarted+1600;examples.push({name,n,s:{...s,...patch}});};
   g.setPhase('finalIntro');add('intro');
   g.setPhase('finalQuestion',25);
   add('question');
   for(let i=0;i<n;i++){const q=g.finalPlan[0];g.answer(guests[i].token,{turn:g.turn,value:i%2===0?q.correct:q.options.find(x=>x.id!==q.correct).id});}
   add('result');
   let result=g.publicState();
   for(const at of [100,800,1250])examples.push({name:'move-'+at,n,s:{...result,serverNow:result.phaseStarted+at}});
   // Save transition frames with no private result answers. 3 discrete gate states.
   for(const at of [100,1200,2400]){
    const t=shotMeta('verdict','complete');
    examples.push({name:'verdict-'+at,n,s:{...result,phase:'transition',transition:t,serverNow:result.phaseStarted+at,question:null,result:null}});
   }
   for(const k of ['finale','pursuit']){
    const t=shotMeta(k,k==='finale'?'finalIntro':'finalQuestion');
    examples.push({name:'shot-'+k,n,s:{...result,phase:'transition',transition:t,serverNow:result.phaseStarted+(k==='finale'?5300:500),question:null,result:null}});
   }
   g.complete();add('winner',{serverNow:g.publicState().phaseStarted+4200});
   // Both physical boundary extremes, same x must not overlap any avatar or label.
   for(const at of [0,g.raceGoal]){
    const s={...result,phase:'finalQuestion',players:result.players.map(p=>({...p,race:at,last:null})),result:null,serverNow:result.phaseStarted+1200};
    examples.push({name:'same-step-'+at,n,s});
   }
   // The editor permits 260 characters, 6×100-character options and 260-char explanation.
   const word='Длинный вопрос, в котором нужно внимательно вспомнить новогодние события, историю и особенности разных городов. ';
   const label='Очень длинный вариант ответа, который проверяет переносы текста в редакторе и на экране телевизора';
   const dense={...result,phase:'finalQuestion',question:{text:(word.repeat(4)).slice(0,260),options:Array.from({length:6},(_,i)=>({id:i,label:(label+' '+i).slice(0,100)}))},players:result.players.map(p=>({...p,last:null})),result:null,serverNow:result.phaseStarted+1600};
   examples.push({name:'dense-question',n,s:dense});
   examples.push({name:'dense-result',n,s:{...result,result:{...result.result,text:dense.question.text,correct:dense.question.options[0].label,note:(word.repeat(3)).slice(0,260)},serverNow:result.phaseStarted+1800}});
   // Actual tie resolution only in complete; no locally guessed winner.
   g.players.forEach(p=>{p.race=10;p.score=300;p.correct=2});
   g.setPhase('finalResult');g.complete();add('tie-intro');
   g.next(host,g.turn);add('tie-question');
   const tie=g.tieData;
   for(let i=0;i<n;i++)g.answer(guests[i].token,{turn:g.turn,value:Math.max(tie.min,Math.min(tie.max,tie.target+i))});
   add('tie-result');
 }
 console.log(JSON.stringify(examples));"""],cwd=root))
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  errors=[]
  for item in samples:
   sample=item['s'];name=item['name'];n=item['n']
   if os.environ.get('ROAD_CASE') and os.environ['ROAD_CASE'] not in name:continue
   if os.environ.get('ROAD_PLAYERS') and int(os.environ['ROAD_PLAYERS'])!=n:continue
   # Separate context per sample releases atlas/image memory between shots.
   page=browser.new_page(viewport={'width':1920,'height':1080})
   page.route('**/api/state',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(sample)))
   page.on('pageerror',lambda error:errors.append(str(error)))
   for width,height in SIZES:
    page.set_viewport_size({'width':width,'height':height})
    page.goto(base+'/tv')
    page.wait_for_selector('.tv')
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(380)
    # Check actual image load, including the 3 separate pose state layers.
    page.wait_for_function("""() => [...document.querySelectorAll('.shared-race img,.finale-paper img,.finale-credits-paper img,.winner-closeup img,.final-verdict-gate img')].every(i=>i.complete&&i.naturalWidth>0)""",timeout=5000)
    page.evaluate("""() => {for(const a of document.getAnimations()){if(/^(gateShutState|gateHalfState|gateOpenState|gateSpill|gateCityReveal|finalRaceStep|finalBodyHop|finalPoseIn|finalPoseOut|finalPoseMovingBefore|finalPoseMovingStep|finalPoseMovingAfter|finalPrintVisible|finalPlus|winnerPoseOne|winnerPoseTwo|finalCreditIn)$/.test(a.animationName)){a.pause();a.currentTime=0;}}}""")
    page.screenshot(path=str(out/f'24-road-{n}guests-{name}-{width}x{height}.jpg'),type='jpeg',quality=92)
    data=page.evaluate("""() => {
      const st=document.querySelector('.stage'),c=document.querySelector('.cast'),paper=document.querySelector('.finale-paper,.finale-credits-paper'),pb=paper?.getBoundingClientRect();
      let overflow=0,overlap=0,paperErrors=[];
      if(paper){const content=paper.querySelector('.finale-paper-content,.finale-credits-text');overflow=Math.max(0,content.scrollHeight-content.clientHeight);for(const el of content.querySelectorAll('h1,h2,p,li,.finale-paper-foot,.credits-kicker,.finale-move-summary')){const r=el.getBoundingClientRect();if(r.top<pb.top-1||r.bottom>pb.bottom+1||r.left<pb.left-1||r.right>pb.right+1||el.scrollWidth>el.clientWidth+2)paperErrors.push([el.className,el.textContent?.slice(0,60),r.toJSON(),el.scrollWidth,el.clientWidth]);}}
      const field=document.querySelector('.road-field'),fb=field?.getBoundingClientRect();if(fb&&pb)overlap=Math.max(0,Math.min(fb.right,pb.right)-Math.max(fb.left,pb.left));
      const names=field?[...field.querySelectorAll('.road-name')].map(e=>({text:e.textContent,clipped:e.scrollWidth>e.clientWidth+1})):[];
      const markers=field?[...field.querySelectorAll('.road-marker')].map(e=>{const a=e.getBoundingClientRect();return {id:e.dataset.player,x:a.x+a.width/2,y:a.y+a.height,rect:a.toJSON(),inField:a.left>=fb.left-2&&a.right<=fb.right+2&&a.top>=fb.top-2&&a.bottom<=fb.bottom+2,body:e.querySelector('.race-body').getBoundingClientRect().toJSON()}}):[];
      const actorErrors=[];for(const marker of field?.querySelectorAll('.road-marker')??[]){const body=marker.querySelector('.race-body').getBoundingClientRect();for(const sprite of marker.querySelectorAll('.race-pose .avatar-layered,.race-pose img.race-avatar,.race-pose .wearable-overlay,.race-pose canvas')){const b=sprite.getBoundingClientRect();if(b.left<body.left-1||b.right>body.right+1||b.top<body.top-5||b.bottom>body.bottom+2)actorErrors.push([marker.dataset.player,sprite.className?.baseVal??sprite.className,b.toJSON(),body.toJSON()]);}}
      const collision=[];for(let i=0;i<markers.length;i++)for(let j=i+1;j<markers.length;j++){let a=markers[i].rect,b=markers[j].rect;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)collision.push([markers[i].id,markers[j].id]);}
      return {viewport:document.documentElement.scrollWidth-innerWidth,stageOverflow:st?st.scrollHeight-st.clientHeight:0,castVisible:c?getComputedStyle(c).display!=='none':false,paperOverflow:overflow,paperErrors,overlap,markers,names,collision,actorErrors,field:fb?.toJSON()??null}
    }""")
    assert data['viewport']<=1 and data['stageOverflow']<=4 and not data['castVisible'],(n,name,width,height,'viewport',data)
    assert data['paperOverflow']<=2 and not data['paperErrors'] and data['overlap']<=2,(n,name,width,height,'paper',data)
    if data['field']:
     assert len({x['text'] for x in data['names']})==n and not any(x['clipped'] for x in data['names']),(n,name,width,height,'labels',data['names'])
     assert len(data['markers'])==n and all(v['inField'] for v in data['markers']) and not data['collision'] and not data['actorErrors'],(n,name,width,height,'field',data)
     assert page.locator('.road-lane').evaluate_all('ls=>ls.map(e=>e.dataset.player)')==[p['id'] for p in sample['players']]
     for p,m in zip(sample['players'],data['markers']):
      lane=page.locator('.road-lane[data-player="'+p['id']+'"]')
      actual=min(p['race'],sample['raceGoal'])
      assert lane.locator('.road-marker').get_attribute('data-position')==str(actual)
      assert lane.locator('.road-marker').get_attribute('data-actual-position')==str(p['race'])
      assert lane.locator('.road-footprint').count()==actual
      shown=actual
      if name.startswith('move-'):
       elapsed=int(name.split('-')[1])
       entry=next(e for e in sample['result']['entries'] if e['id']==p['id'])
       before=min(max(0,p['race']-(2 if entry['good'] else 0)),sample['raceGoal'])
       if elapsed<710:shown=before
       elif elapsed<1190:shown=min(actual,before+1)
      expected=data['field']['left']+data['field']['width']*(.12+.65*shown/sample['raceGoal'])
      # Static and settled result positions. The pursuit shot uses same coordinate.
      assert abs(expected-m['x'])<=2.1,(name,p['id'],m['x'],expected)
     if name.startswith('same-step'):
      assert max(v['x'] for v in data['markers'])-min(v['x'] for v in data['markers'])<=1
    if name.startswith('verdict-'):
     frames=page.locator('.final-verdict-gate .gate-frame').evaluate_all('ls=>ls.map(e=>Number(getComputedStyle(e).opacity))')
     expected={'verdict-100':[1,0,0],'verdict-1200':[0,1,0],'verdict-2400':[0,0,1]}[name]
     assert frames==expected,(n,name,width,height,frames,expected)
    if name=='winner':
     assert page.locator('.winner-name').evaluate("""el => { const r=el.getBoundingClientRect(),a=document.querySelector('.winner-doll-stage').getBoundingClientRect();return a.bottom<=r.top+1&&r.bottom<=innerHeight&&[...el.children].every(c=>{const b=c.getBoundingClientRect();return document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)?.closest('.winner-name')===el}) }"""),(n,width,height,'winner name occluded')
     assert page.locator('.finale-cast-credits li').count()==n
     assert page.locator('.credit-winner').count()==1
     assert page.locator('.finale-cast-credits li').evaluate_all("""ls=>ls.every(li=>{const r=li.getBoundingClientRect();return [...li.querySelectorAll('.avatar-layered,img.credit-avatar,.wearable-overlay')].every(e=>{const b=e.getBoundingClientRect();return b.top>=r.top-1&&b.bottom<=r.bottom+1})})"""),(n,width,height,'credit avatar spill')
     winner=next(p for p in sample['result']['entries'] if p['id']==sample['winner'])
     assert page.locator('.winner-name>strong').text_content()==winner['name']
     assert page.locator('.finale-cast-credits li').evaluate_all('ls=>ls.map(e=>Number(e.dataset.rank))')==[p['rank'] for p in sample['result']['entries']]
   page.close()
   print(f'{n} guests {name}: 4 sizes OK',flush=True)
  assert not errors,errors
  browser.close()
finally:server.terminate();server.wait(timeout=10)
