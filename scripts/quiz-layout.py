import os,json,subprocess,pathlib,socket,urllib.request,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL)
base=f'http://127.0.0.1:{port}'
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.1)
 samples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""import {Game} from './src/game.mjs';import {quizBank} from './src/content.mjs';let cases=[];const g=new Game({seed:'full-cast-layout'});const guests=Array.from({length:8},(_,i)=>g.join({name:'Длинное имя игрока '+i}));g.start(guests[0].token);g.setPhase('question',35);for(const q of quizBank){g.quizPlan[g.index]=g.shuffledQuestion(q);cases.push(g.publicState())}const short=new Game({seed:'five-layout'});const five=Array.from({length:5},(_,i)=>short.join({name:'Игрок '+(i+1)}));short.start(five[0].token);short.setPhase('question',35);for(const q of quizBank.filter(q=>q.text.includes('В столовой три лампы'))){short.quizPlan[short.index]=short.shuffledQuestion(q);cases.push(short.publicState())}console.log(JSON.stringify(cases));"""],cwd=root))
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1920,'height':1080})
  current={'sample':samples[0]};page.route('**/api/state',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(current['sample'])))
  for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
   page.set_viewport_size({'width':width,'height':height})
   for i,sample in enumerate(samples):
    current['sample']=sample;page.goto(base+'/tv',wait_until='domcontentloaded');page.wait_for_selector('.question-stage');page.evaluate('document.fonts.ready')
    data=page.evaluate("""() => {let st=document.querySelector('.stage'),c=document.querySelector('.cast'),h=document.querySelector('.q-header h2'),b=document.querySelector('.question-body'); return {overflow:st.scrollHeight-st.clientHeight,castOverlap:Math.min(st.getBoundingClientRect().bottom,c.getBoundingClientRect().bottom)-Math.max(st.getBoundingClientRect().top,c.getBoundingClientRect().top),textOverlap:Math.min(h.getBoundingClientRect().bottom,b.getBoundingClientRect().bottom)-Math.max(h.getBoundingClientRect().top,b.getBoundingClientRect().top)>1?Math.min(h.getBoundingClientRect().right,b.getBoundingClientRect().right)-Math.max(h.getBoundingClientRect().left,b.getBoundingClientRect().left):0}}""")
    assert data['overflow']<=3 and data['castOverlap']<=2 and data['textOverlap']<=1,(width,height,i,sample['question']['text'],data)
   print(f'{len(samples)} questions: {width}x{height} OK',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
