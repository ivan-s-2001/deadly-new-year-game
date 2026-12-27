"""Standalone room fixture exercising the same exported renderers and theatre CSS.
Set CHROMIUM_PATH to an installed Chromium; output only to /tmp."""
import json, os, pathlib, subprocess, threading, functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent
out=pathlib.Path('/tmp/kitchen-sort-qa');out.mkdir(exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
http=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(root/'public')))
threading.Thread(target=http.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{http.server_port}'
variants=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""import {createKitchenSort,kitchenSortPublic,resolveKitchenSort,KITCHEN_SORT_VARIANTS} from './src/kitchen-sort-room.mjs';const players=Array.from({length:8},(_,i)=>({id:'p'+i,name:'Длинное имя игрока '+i}));console.log(JSON.stringify(KITCHEN_SORT_VARIANTS.map(v=>{const d=createKitchenSort(v,()=>.46);return {c:kitchenSortPublic(d),r:resolveKitchenSort(d,new Map(players.map(p=>[p.id,d.correct])),players),players}})));"""],cwd=root))
style=''.join(f'<link rel="stylesheet" href="{base}/{f}">' for f in ['style.css','secondary-font.css','puppets-new.css','lobby-new.css','theatre-quiz-v2.css','finale-new.css','prologue-new.css','room-door-transition.css','rooms-new.css','kitchen-sort.css'])
html=f'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><base href="{base}/">{style}<main id="app"></main>'
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox']);page=browser.new_page(reduced_motion='reduce')
 page.route('**/fixture',lambda route:route.fulfill(status=200,content_type='text/html',body=html));page.goto(base+'/fixture')
 page.evaluate("""async()=>{window.k=await import('/kitchen-sort-ui.js');window.t=await import('/room-theatre.js');}""")
 for w,h in [(1920,1080),(1920,1200),(1280,720),(800,600),(320,568),(390,844)]:
  page.set_viewport_size({'width':w,'height':h})
  for idx,v in enumerate(variants):
   for mode in (['phone'] if w<500 else ['tv','reveal']):
    page.evaluate("""([v,mode])=>{let s={phase:'challenge',challenge:{room:{id:'order'}},players:v.players};const art=(n,c)=>`<img class="${c}" src="/art/${n}.webp">`;const cast=`<section class="cast" style="--players:8;height:110px"></section>`;const scene=`background:url('/art/scene-order.webp') center/cover`;if(mode==='phone'){document.querySelector('#app').innerHTML=`<div class="phone"><header class="phone-header"><span>Смертельный Новый год</span><small>Испытание</small></header><div class="status-group"><span>Длинное имя игрока 0 · Тепло 3/3</span><span class="score">250 оч.</span></div><section class="phone-stage"><span class="eyebrow">Кухонный переполох</span><div class="timer-line"><strong data-time>27</strong><div class="timer-bar"><span data-progress style="width:100%"></span></div><span data-reading>сек.</span></div>${k.kitchenSortPhone(v.c)}</section><div class="host-controls"><div class="label">Ведущий · следующий шаг откроется после результата</div></div><p class="bottom-note">Локальная игра · Интернет не требуется</p></div>`;}else{const body=mode==='tv'?t.roomSetup(s,k.kitchenSortTV(v.c),v.c.prompt,'<div class="clock">20</div>','<div class="answer-status">0/8</div>',art):t.roomOutcome({...s,result:v.r},'Проверка продуктов',k.kitchenSortReveal(s,v.r),'<p class="story-caption">Проверяем каждую отметку.</p>','',art);document.querySelector('#app').innerHTML=`<div class="tv" data-phase="${mode==='reveal'?'challengeResult':'challenge'}" style="${scene};grid-template-rows:minmax(0,1fr) auto">${body}${cast}</div>`;}}""",[v,mode])
    page.evaluate("document.fonts.ready");page.wait_for_function("Array.from(document.querySelectorAll('.kitchen-object img')).every(i=>i.complete&&i.naturalWidth>0)")
    rect=page.evaluate("""()=>{const cards=[...document.querySelectorAll('.kitchen-stock')],r=e=>e.getBoundingClientRect();return {count:cards.length,minW:Math.min(...cards.map(e=>r(e).width)),minH:Math.min(...cards.map(e=>r(e).height)),minPic:Math.min(...cards.map(e=>r(e.querySelector('img')).height)),overflow:document.documentElement.scrollWidth-window.innerWidth,out:cards.filter(e=>r(e).left<0||r(e).right>innerWidth+1||(innerWidth>500&&(r(e).top<0||r(e).bottom>innerHeight+1))).length,overlap:cards.some((a,i)=>cards.slice(i+1).some(b=>Math.min(r(a).right,r(b).right)-Math.max(r(a).left,r(b).left)>2&&Math.min(r(a).bottom,r(b).bottom)-Math.max(r(a).top,r(b).top)>2)),ticketOverlap:cards.some(a=>r(a.querySelector('img')).bottom>r(a.querySelector('.kitchen-ticket')).top+3)};}""")
    assert rect['count']==10 and rect['minW']>50 and rect['minH']>55 and rect['minPic']>24 and rect['overflow']<=1 and not rect['out'] and not rect['overlap'] and (mode=='phone' or not rect['ticketOverlap']),(w,h,mode,idx,rect)
    if idx==0:page.screenshot(path=str(out/f'{mode}-{w}x{h}.png'),full_page=False)
    if mode=='phone':
     page.evaluate("""([c,id])=>k.updateKitchenSort(c,[id])""",[v['c'],v['c']['items'][0]['id']]);assert page.locator('[aria-pressed=true][data-kitchen-item]').count()==1
     data=page.evaluate("""()=>{const r=x=>x.getBoundingClientRect(),g=document.querySelector('.kitchen-stock-grid'),cta=document.querySelector('#kitchen-send'),time=document.querySelector('.timer-line');return {windowHeight:innerHeight,bodyHeight:document.documentElement.scrollHeight,scroll:g.scrollHeight-g.clientHeight,cardOverflow:[...g.querySelectorAll('.kitchen-ticket')].some(x=>x.scrollHeight>x.clientHeight+1||x.scrollWidth>x.clientWidth+1),ctaBottom:r(cta).bottom,timerTop:r(time).top,gridBottom:r(g).bottom,ctaTop:r(cta).top}}""")
     assert data['bodyHeight']<=h+1 and data['scroll']<=100 and not data['cardOverflow'] and data['ctaBottom']<=h and data['timerTop']>=0 and data['gridBottom']<data['ctaTop'],(w,h,idx,data)
  print(w,h,'PASS',flush=True)
 browser.close()
http.shutdown()
