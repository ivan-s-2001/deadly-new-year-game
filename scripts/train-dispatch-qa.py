import json,os,pathlib,subprocess,threading,functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent;out=pathlib.Path('/tmp/train-dispatch-qa');out.mkdir(exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
http=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(root/'public')));threading.Thread(target=http.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{http.server_port}'
variants=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""import {createTrainDispatch,trainDispatchPublic,resolveTrainDispatch,evaluateTrainDispatch,TRAIN_DISPATCH_VARIANTS,TRAIN_DISPATCH_ROOM} from './src/train-dispatch-room.mjs';const players=Array.from({length:8},(_,i)=>({id:'p'+i,name:'Длинное имя игрока '+i}));console.log(JSON.stringify(TRAIN_DISPATCH_VARIANTS.map(v=>{const d=createTrainDispatch(v);let solution;for(let a=0;a<8-d.trains[0].length;a++)for(let b=0;b<8-d.trains[1].length;b++)for(let c=0;c<8-d.trains[2].length;c++)if(evaluateTrainDispatch(d,[a,b,c]).delivered===3)solution=[a,b,c];return {c:{room:TRAIN_DISPATCH_ROOM,...trainDispatchPublic(d)},r:resolveTrainDispatch(d,new Map(players.map(p=>[p.id,solution])),players),players,solution}})));"""],cwd=root))
style=''.join(f'<link rel="stylesheet" href="{base}/{f}">' for f in ['style.css','secondary-font.css','puppets-new.css','lobby-new.css','theatre-quiz-v2.css','finale-new.css','prologue-new.css','room-door-transition.css','rooms-new.css','train-dispatch.css'])
html=f'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><base href="{base}/">{style}<main id="app"></main>'
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox']);page=browser.new_page(reduced_motion='reduce')
 page.route('**/fixture',lambda route:route.fulfill(status=200,content_type='text/html',body=html));page.goto(base+'/fixture');page.evaluate("""async()=>{window.k=await import('/train-dispatch-ui.js');window.t=await import('/room-theatre.js');}""")
 for w,h in [(1920,1080),(1920,1200),(1280,720),(800,600),(320,568),(390,844)]:
  page.set_viewport_size({'width':w,'height':h})
  for idx,v in enumerate(variants):
   for mode in (['phone'] if w<500 else ['tv','reveal']):
    page.evaluate("""([v,mode])=>{let s={phase:'challenge',challenge:v.c,players:v.players};const art=(n,c)=>`<img class="${c}" src="/art/${n}.webp">`;const cast=`<section class="cast" style="--players:8;height:110px"></section>`;const scene=`background:url('/art/scene-train-station-hall.webp') center/cover`;if(mode==='phone'){document.querySelector('#app').innerHTML=`<div class="phone"><header class="phone-header"><span>Смертельный Новый год</span><small>Испытание</small></header><div class="status-group"><span>Длинное имя игрока · Тепло 3/3</span><span class="score">250 оч.</span></div><section class="phone-stage"><span class="eyebrow">Последний игрушечный рейс</span><div class="timer-line"><strong data-time>30</strong><div class="timer-bar"></div><span>сек.</span></div>${k.trainDispatchPhone(v.c)}</section><div class="host-controls"><div class="label">Ведущий · следующий шаг откроется после результата</div></div></div>`;window.draft=[null,null,null];window.sent=null;k.bindTrainDispatch(v.c,draft,v=>window.draft=v,async v=>{window.sent=v},document)}else{const body=mode==='tv'?t.roomSetup(s,k.trainDispatchTV(v.c),v.c.prompt,'<div class="clock">30</div>','<div class="answer-status">0/8</div>',art):t.roomOutcome({...s,result:v.r},'Поезда прибыли',k.trainDispatchReveal(s,v.r),'<p class="story-caption">Проверяем макет.</p>','',art);document.querySelector('#app').innerHTML=`<div class="tv" data-phase="${mode==='reveal'?'challengeResult':'challenge'}" style="${scene};grid-template-rows:minmax(0,1fr) auto">${body}${cast}</div>`;}}""",[v,mode])
    page.evaluate('document.fonts.ready');page.wait_for_function("Array.from(document.querySelectorAll('.train-display img,.train-controller img')).every(i=>i.complete&&i.naturalWidth>0)")
    data=page.evaluate("""()=>{const r=e=>e.getBoundingClientRect(),cells=[...document.querySelectorAll('.train-cell')],board=document.querySelector('.train-timetable');return {count:cells.length,minW:Math.min(...cells.map(e=>r(e).width)),minH:Math.min(...cells.map(e=>r(e).height)),overflow:document.documentElement.scrollWidth-innerWidth,board:r(board).toJSON(),overlap:cells.some((a,i)=>cells.slice(i+1).some(b=>Math.min(r(a).right,r(b).right)-Math.max(r(a).left,r(b).left)>2&&Math.min(r(a).bottom,r(b).bottom)-Math.max(r(a).top,r(b).top)>2))}}""")
    assert data['count']==21 and data['minW']>=25 and data['minH']>=23 and data['overflow']<=1 and not data['overlap'],(w,h,mode,idx,data)
    if mode=='phone':
     page.locator('[data-train-start="0:0"]').click();page.locator('[data-train-start="1:0"]').click();assert 'Наложение' in page.locator('#train-plan-status').inner_text();page.locator('[data-train-clear="0"]').click();page.locator('[data-train-clear="1"]').click();assert page.evaluate('draft')==[None,None,None]
     for i,j in enumerate(v['solution']):page.locator(f'[data-train-start="{i}:{j}"]').click()
     assert page.evaluate('draft')==v['solution'];assert 'Все три' in page.locator('#train-plan-status').inner_text();page.locator('#train-submit').click();assert page.evaluate('sent')==v['solution']
     assert page.locator('#train-submit').bounding_box()['y']+page.locator('#train-submit').bounding_box()['height']<=h+1
     assert page.evaluate('document.documentElement.scrollHeight<=innerHeight+1 && scrollY===0')
     assert page.locator('.phone-header').bounding_box()['y']>=0
    else:assert data['board']['bottom']<=h+1
    if idx==0:page.screenshot(path=str(out/f'{mode}-{w}x{h}.png'))
  print(w,h,'PASS',flush=True)
 # Actual motion in a reveal: all three layers finish at different parked
 # positions. Reduced motion was used for the geometry sweep above.
 page.set_viewport_size({'width':1280,'height':720});page.emulate_media(reduced_motion='no-preference')
 page.evaluate("""v=>{const s={players:v.players};document.querySelector('#app').innerHTML=`<div class="tv" style="grid-template-rows:minmax(0,1fr)"><div style="height:100%">${k.trainDispatchReveal(s,v.r)}</div></div>`}""",variants[0]);page.wait_for_timeout(200)
 names=page.locator('.train-miniature.moving').evaluate_all('(xs)=>xs.map(x=>getComputedStyle(x).animationName)');assert names==['train-roll-park']*3,names
 page.wait_for_timeout(5200)
 assert page.locator('.train-miniature.moving').evaluate_all('''xs=>{let r=xs.map(x=>x.getBoundingClientRect());return r.every((a,i)=>r.slice(i+1).every(b=>a.right<=b.left+1||b.right<=a.left+1))}''')
 page.screenshot(path=str(out/'reveal-motion-finished.png'));print('normal motion: distinct final parked positions PASS',flush=True)
 browser.close()
http.shutdown()
