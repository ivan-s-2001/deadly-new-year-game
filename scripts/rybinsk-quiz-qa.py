"""Real /tv renderer; all new local question/result scenes in four TV ratios.
Every fixture has eight long-name players; no mocked HTML or private portraits.
Run from the content-only clone, no modification of content.mjs required."""
import json,os,subprocess,pathlib,socket,urllib.request,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent.parent;out=pathlib.Path(os.environ.get('RYBINSK_QUIZ_QA_OUT','/tmp/rybinsk-quiz-qa'));out.mkdir(exist_ok=True,parents=True)
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
server=subprocess.Popen(['node','src/server.mjs'],cwd=root,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
base=f'http://127.0.0.1:{port}'
try:
 for _ in range(50):
  try:urllib.request.urlopen(base+'/api/state').close();break
  except Exception:time.sleep(.12)
 else:raise RuntimeError('No local server')
 samples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""import {Game} from './src/game.mjs';import {rybinskWinterQuiz as quiz,rybinskWinterFinals as finals} from './src/rybinsk-winter-questions.mjs';const cases=[];for(const [group,list] of [['quiz',quiz],['final',finals]])for(let i=0;i<list.length;i++){const q=list[i],g=new Game({seed:`local-${group}-${i}`,directingTiming:false});const guests=Array.from({length:8},(_,j)=>g.join({name:'Длинное имя игрока '+j}));g.start(guests[0].token);const final=group==='final';const authored=g.shuffledQuestion(q);if(final)g.finalPlan[0]=authored;else g.quizPlan[0]=authored;g.setPhase(final?'finalQuestion':'question',35);cases.push({group,i,phase:'active',s:g.publicState()});const bad=authored.options.find(o=>o.id!==authored.correct).id;for(let j=0;j<8;j++)g.answer(guests[j].token,{turn:g.turn,value:j%2===0?authored.correct:bad});if(g.phase===(final?'finalQuestion':'question'))g.resolveQuiz(final);const st=g.publicState();st.phaseStarted-=5000;cases.push({group,i,phase:'result',s:st});}console.log(JSON.stringify(cases));"""],cwd=root))
 filters=set(os.environ.get('RYBINSK_QA_FILTER','').split(','))-{''}
 if filters:samples=[s for s in samples if f"{s['group']}-{s['i']+1}" in filters]
 assert samples
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
  for sample in samples:
   group,i,phase=sample['group'],sample['i'],sample['phase'];ctx=browser.new_context(viewport={'width':1920,'height':1080},reduced_motion='reduce');page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/api/state',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(sample['s'])));page.goto(base+'/tv',wait_until='domcontentloaded');page.wait_for_selector('.stage');page.evaluate('document.fonts.ready')
   for width,height in [(1920,1080),(1920,1200),(1280,720),(800,600)]:
    page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(180)
    data=page.evaluate("""()=>{const stage=document.querySelector('.stage'),rect=e=>e?.getBoundingClientRect().toJSON(),header=document.querySelector('.q-header h2'),body=document.querySelector('.question-body'),race=document.querySelector('.road-race'),paper=document.querySelector('.finale-paper'),cast=document.querySelector('.cast'),texts=[...stage.querySelectorAll('.q-header h2,.question-body .tv-option .label,.finale-question,.finale-options li span,.finale-answer-prompt,.finale-answer,.finale-note,.quiz-repeat-question,.verdict-answer h2,.quiz-explanation')].map(e=>({text:e.textContent,scroll:[e.scrollWidth,e.scrollHeight],client:[e.clientWidth,e.clientHeight],rect:rect(e),font:parseFloat(getComputedStyle(e).fontSize)}));return {overflow:stage.scrollHeight-stage.clientHeight,bounds:rect(stage),H:innerHeight,W:innerWidth,scrollWidth:document.documentElement.scrollWidth,texts,header:rect(header),body:rect(body),race:rect(race),paper:rect(paper),cast:rect(cast)}}""")
    assert data['overflow']<=3 and data['scrollWidth']<=width+1 and data['bounds']['bottom']<=height+2,(group,i,phase,width,height,data)
    assert len(data['texts'])>=2,(group,i,phase,data)
    for t in data['texts']:
     assert t['scroll'][0]<=t['client'][0]+3 and t['scroll'][1]<=t['client'][1]+3,(group,i,phase,width,height,t)
     assert t['rect']['left']>=-2 and t['rect']['right']<=width+2 and t['rect']['top']>=-2 and t['rect']['bottom']<=height+2,(group,i,phase,width,height,t)
    if data['header'] and data['body']:
     a,b=data['header'],data['body'];assert min(a['right'],b['right'])-max(a['left'],b['left'])<=2 or min(a['bottom'],b['bottom'])-max(a['top'],b['top'])<=2,(group,i,width,height,data)
    if data['race'] and data['paper']:
     a,b=data['race'],data['paper'];assert min(a['right'],b['right'])-max(a['left'],b['left'])<=2 or min(a['bottom'],b['bottom'])-max(a['top'],b['top'])<=2,(group,i,width,height,data)
    if (i in [0,4,8,14] or group=='final' and i in [3,4]) and width in [800,1920] and height in [600,1080]:page.screenshot(path=str(out/f'{group}-{i+1}-{phase}-{width}x{height}.jpg'),quality=92)
   assert not errors,errors;ctx.close();print(group,i+1,phase,'4 formats PASS',flush=True)
  browser.close()
 print(len(samples)*4,'real TV question/result viewports PASS',flush=True)
finally:server.terminate();server.wait(timeout=10)
