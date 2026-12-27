"""Production keylock integration fixture.
Copies only source files into a temporary directory, references local art and
dependencies read-only, without modifying code. The real
/TV and /join renderers, Game state and answer endpoint are exercised. No
production/shared changes are made by this test.
"""
import json,os,pathlib,re,shutil,socket,subprocess,tempfile,time,urllib.request,urllib.error
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'output';OUT.mkdir(exist_ok=True)
SIZES=[(1920,1080),(1920,1200),(1280,720),(800,600)]
def fixture(dst):
    shutil.copytree(ROOT/'src',dst/'src')
    shutil.copytree(ROOT/'public',dst/'public',ignore=shutil.ignore_patterns('art'))
    (dst/'public/art').symlink_to(ROOT/'public/art',target_is_directory=True)
    (dst/'node_modules').symlink_to(ROOT/'node_modules',target_is_directory=True)
    shutil.copy(ROOT/'package.json',dst/'package.json')
def solve(c):
    def dfs(i,path):
        if i==4:return path
        for k in c['keys']:
            if k['id'] not in path and all(k['shape'][f]==v for f,v in c['locks'][i]['rules']):
                out=dfs(i+1,path+[k['id']])
                if out:return out
        return None
    s=dfs(0,[]);assert s;return s
def check_tv(page,n,stage,w,h):
    data=page.evaluate("""() => {const cabinet=document.querySelector('.keylock-cabinet'),box=cabinet.getBoundingClientRect(),st=document.querySelector('.keylock-stage'),sr=st.getBoundingClientRect(),actors=document.querySelector('.keylock-actors'),ar=actors.getBoundingClientRect(),locks=[...document.querySelectorAll('.keylock-slot')],keys=[...document.querySelectorAll('.keylock-tray-key')],portraitErrors=[];for(const m of actors.querySelectorAll('.keylock-actor-model')){const b=m.getBoundingClientRect();for(const e of m.querySelectorAll('.avatar-layered,img[data-avatar],.wearable-overlay')){const r=e.getBoundingClientRect();if(r.height<20||r.width<15||r.top<b.top-3||r.bottom>b.bottom+2||r.left<b.left-1||r.right>b.right+1)portraitErrors.push([r.toJSON(),b.toJSON()]);}}const textOverlap=[];for(const l of locks){const key=l.querySelector('.keylock-insert'),status=l.querySelector('.keylock-status');if(!key||Number(getComputedStyle(key).opacity)<.1)continue;const r=status.getBoundingClientRect();for(const path of key.querySelectorAll('svg path')){const b=path.getBBox(),m=path.getScreenCTM();if(!m)continue;const pts=[new DOMPoint(b.x,b.y).matrixTransform(m),new DOMPoint(b.x+b.width,b.y).matrixTransform(m),new DOMPoint(b.x,b.y+b.height).matrixTransform(m),new DOMPoint(b.x+b.width,b.y+b.height).matrixTransform(m)];const left=Math.min(...pts.map(x=>x.x)),right=Math.max(...pts.map(x=>x.x)),top=Math.min(...pts.map(x=>x.y)),bottom=Math.max(...pts.map(x=>x.y));if(Math.min(right,r.right)-Math.max(left,r.left)>1&&Math.min(bottom,r.bottom)-Math.max(top,r.top)>1)textOverlap.push([l.dataset.lock,left,right,top,bottom,r.toJSON()]);}}const fit=e=>{const b=e.getBoundingClientRect();return b.left>=box.left-1&&b.right<=box.right+1&&b.top>=box.top-1&&b.bottom<=box.bottom+1&&e.scrollWidth<=e.clientWidth+2};return {width:document.documentElement.scrollWidth,stageOverflow:st.scrollHeight-st.clientHeight,lockCount:locks.length,keyCount:keys.length,actors:actors.children.length,boardFits:box.top>=sr.top-1&&box.bottom<=ar.top+1,contentFits:[...locks,...keys].every(fit),portraitErrors,textOverlap,cast:document.querySelector('.cast')?getComputedStyle(document.querySelector('.cast')).display:'none',names:[...actors.querySelectorAll('strong')].map(e=>e.textContent),ready:[...locks].map(e=>e.dataset.fits)};}""")
    assert data['width']==w and data['stageOverflow']<=3 and data['lockCount']==4 and data['keyCount']==5 and data['actors']==n and data['boardFits'] and data['contentFits'] and not data['portraitErrors'] and not data['textOverlap'] and data['cast']=='none' and len(set(data['names']))==n,(stage,w,h,data)
    page.wait_for_function("""() => [...document.querySelectorAll('.keylock-cabinet img,.keylock-actors img')].every(x=>x.complete&&x.naturalWidth>0)""")
def request(base,p,data=None):
    req=urllib.request.Request(base+p,data=json.dumps(data).encode() if data is not None else None,headers={'content-type':'application/json'})
    return json.load(urllib.request.urlopen(req,timeout=8))
def main():
 with tempfile.TemporaryDirectory(prefix='keylock-fixture-') as tmp:
    dst=pathlib.Path(tmp);fixture(dst)
    sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
    base=f'http://127.0.0.1:{port}'
    server=subprocess.Popen(['node','--input-type=module','-e',"import {Game} from './src/game.mjs';import {createServer} from './src/server.mjs';const game=new Game({seed:'keylock-live',enabledRoomIds:['logic'],directingTiming:false,cinematicTransitions:false,seconds:{question:60,challenge:120}});await createServer({game,port:Number(process.env.PORT)});"],cwd=dst,env={**os.environ,'PORT':str(port),'DEADLY_CONTENT_DIR':tmp},stdout=subprocess.DEVNULL)
    try:
      for _ in range(80):
        try:request(base,'/api/state');break
        except Exception:time.sleep(.1)
      else:raise RuntimeError('fixture server failed')
      def state(token=None):return request(base,'/api/state'+('?token='+token if token else ''))
      def post(p,token,**data):return request(base,'/api/'+p,{'token':token,**data})
      with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
        errors=[]
        host=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
        host.on('pageerror',lambda e:errors.append(str(e)))
        host.goto(base+'/join');host.get_by_label('Ваше имя').fill('Длинное имя игрока 1');host.locator('[data-choose="1"]').tap();host.get_by_role('button',name='Присоединиться').tap();host.wait_for_selector('[data-act="start"]')
        ht=host.evaluate("localStorage.getItem('deadly-new-year-token')")
        n=int(os.getenv('KEYLOCK_LIVE_PLAYERS','5'));others=[request(base,'/api/join',{'name':'Длинное имя игрока '+str(i),'avatar':i}) for i in range(2,n+1)]
        post('config',ht,rounds=1,automatic=False,seed='keylock-live');post('start',ht)
        post('next',ht,turn=state()['turn']);q=state()
        for token in [ht]+[x['token'] for x in others]:post('answer',token,turn=q['turn'],value=q['question']['options'][0]['id'])
        post('next',ht,turn=state()['turn']);assert state()['phase']=='challengeIntro';post('next',ht,turn=state()['turn'])
        c=state()['challenge'];assert c['kind']=='keylock' and 'solution' not in c and 'correct' not in c and 'witness' not in c;solution=solve(c)
        host.wait_for_selector('.keylock-phone');host.screenshot(path=str(OUT/'keylock-phone-390-initial.jpg'),full_page=True,type='jpeg',quality=92)
        # Reassign and swap, no duplicate; actual touch tap handlers.
        for key,slot in [('k0',0),('k0',1),('k1',0),('k0',0)]:
            host.locator('[data-keylock-key="'+key+'"]').tap();host.locator('[data-keylock-lock="'+str(slot)+'"]').tap()
        assert 'Ключ А' in host.locator('[data-keylock-lock="0"]').get_attribute('aria-label')
        assert 'Ключ Б' in host.locator('[data-keylock-lock="1"]').get_attribute('aria-label')
        host.locator('#keylock-clear').tap();assert host.locator('#keylock-send').is_disabled()
        # Real touch drag with CDP pointer, then clear. Both endpoints visible.
        key=host.locator('[data-keylock-key="k0"]');lock=host.locator('[data-keylock-lock="0"]')
        a=key.bounding_box();b=lock.bounding_box();assert a and b
        cdp=host.context.new_cdp_session(host)
        x=a['x']+a['width']/2;y=a['y']+a['height']/2;xx=b['x']+b['width']/2;yy=b['y']+b['height']/2
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        for i in range(1,7):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+(xx-x)*i/6,'y':y+(yy-y)*i/6}]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        assert 'Ключ А' in host.locator('[data-keylock-lock="0"]').get_attribute('aria-label'),'touch drag failed'
        host.wait_for_timeout(250);host.locator('#keylock-clear').tap()
        # Select every visible solved key, never private answers.
        solve_at=time.monotonic()
        for i,k in enumerate(solution):host.locator('[data-keylock-key="'+k+'"]').tap();host.locator('[data-keylock-lock="'+str(i)+'"]').tap()
        host.screenshot(path=str(OUT/'keylock-phone-390-solved.jpg'),full_page=True,type='jpeg',quality=92)
        host.locator('#keylock-send').tap();host.wait_for_selector('.waiting');assert state(ht)['me']['submitted'];print('390px actual solved touch interaction: %.2fs'%(time.monotonic()-solve_at),flush=True)
        small=browser.new_page(viewport={'width':320,'height':568},has_touch=True,is_mobile=True);small.on('pageerror',lambda e:errors.append(str(e)))
        small.add_init_script("localStorage.setItem('deadly-new-year-token',"+json.dumps(others[0]['token'])+")");small.goto(base+'/join');small.wait_for_selector('.keylock-phone')
        assert small.evaluate('() => document.documentElement.scrollWidth===document.documentElement.clientWidth')
        small.screenshot(path=str(OUT/'keylock-phone-320-initial.jpg'),full_page=True,type='jpeg',quality=92)
        small.locator('[data-keylock-key="'+solution[0]+'"]').tap();small.locator('[data-keylock-lock="0"]').tap();before=small.locator('[data-keylock-lock="0"]').get_attribute('aria-label');small.reload();small.wait_for_selector('.keylock-phone');assert small.locator('[data-keylock-lock="0"]').get_attribute('aria-label')==before,'draft lost after reload';small.locator('#keylock-send').tap();small.wait_for_selector('.waiting');assert state(others[0]['token'])['me']['submitted']
        # Real TV live, all four viewport geometries, no hidden answers.
        tv=browser.new_page(viewport={'width':1920,'height':1080});tv.on('pageerror',lambda e:errors.append(str(e)))
        tv.goto(base+'/tv');tv.wait_for_selector('.keylock-stage')
        for w,h in SIZES:
            tv.set_viewport_size({'width':w,'height':h});tv.evaluate('document.fonts.ready');tv.wait_for_timeout(150);check_tv(tv,n,'live',w,h);tv.screenshot(path=str(OUT/f'keylock-{n}-live-{w}x{h}.jpg'),type='jpeg',quality=92)
        turn=state()['turn']
        try:post('answer',others[1]['token'],turn=turn,value=[solution[0],solution[0],None,None]);raise AssertionError('duplicate accepted')
        except urllib.error.HTTPError as e:assert e.code==400
        for i,o in enumerate(others[1:]):post('answer',o['token'],turn=turn,value=[k if j<i else None for j,k in enumerate(solution)])
        s=state();assert s['phase']=='challengeResult' and s['result']['meta']['witness']['matched']==4 and s['result']['entries'][0]['good'] and s['result']['meta']['solution']==solution
        tv.wait_for_selector('.keylock-result');tv.wait_for_timeout(1850)
        for w,h in SIZES:
            tv.set_viewport_size({'width':w,'height':h});check_tv(tv,n,'result',w,h);tv.screenshot(path=str(OUT/f'keylock-{n}-result-{w}x{h}.jpg'),type='jpeg',quality=92)
        tv.close();host.close();small.close()
        if os.getenv('KEYLOCK_LIVE_ONLY')=='1':
            assert not errors,errors;browser.close();print(f'PASS: {n} live UI and reconnect draft',flush=True);return
        # Additional 8-player samples use the same production Game
        # and real /tv renderer; no UI guesses about correct answer.
        samples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
          import {Game} from './src/game.mjs';import {createKeyLock,keyFits,KEYLOCK_VARIANTS} from './src/keylock-room.mjs';import {KEYLOCK_ROOM} from './src/keylock-room.mjs';
          const g=new Game({seed:'keylock-8',directingTiming:false,cinematicTransitions:false,enabledRoomIds:['logic']});let u=Array.from({length:8},(_,i)=>g.join({name:'Длинное имя игрока '+(i+1),avatar:i+1}));u.forEach((v,i)=>g.edit(v.token,{hat:[0,1,2,3,4,8][i%6],detail:[0,5,6,7][i%4]}));g.start(u[0].token);g.currentChallenge={room:KEYLOCK_ROOM,data:createKeyLock(KEYLOCK_VARIANTS[4],g.rng)};g.setPhase('challengeIntro');const intro={name:'intro',s:g.publicState()};g.setPhase('challenge',120);
          const samples=[intro,{name:'active',s:g.publicState()}],d=g.currentChallenge.data;
          function dfs(i,path){if(i===4)return path;for(const k of d.keys)if(!path.includes(k.id)&&keyFits(k,d.locks[i])){const p=dfs(i+1,[...path,k.id]);if(p)return p;}}
          const solution=dfs(0,[]);g.players.forEach((p,i)=>{p.sparks=i%3===0?0:3;p.atRisk=i%2===0});
          // Wrong and incomplete actual submissions; no winner fabricated.
          const wrong=[solution[1],solution[0],solution[2],null];
          u.forEach((p,i)=>g.answer(p.token,{turn:g.turn,value:i===0?wrong:[null,null,null,null]}));
          const result=g.publicState();for(const t of [100,650,1600,6000])samples.push({name:'partial-'+t,s:{...result,serverNow:result.phaseStarted+t}});samples.push({name:'reduced',reduced:true,s:{...result,serverNow:result.phaseStarted+100}});g.setPhase('challenge',120);g.resolveChallenge();const nobody=g.publicState();samples.push({name:'none',s:{...nobody,serverNow:nobody.phaseStarted+6000}});
          console.log(JSON.stringify(samples));
        """],cwd=dst))
        for item in samples:
            page=browser.new_page(viewport={'width':1920,'height':1080});page.on('pageerror',lambda e:errors.append(str(e)))
            page.route('**/api/state*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(item['s'])))
            for w,h in SIZES:
                page.set_viewport_size({'width':w,'height':h});page.emulate_media(reduced_motion='reduce' if item.get('reduced') else 'no-preference');page.goto(base+'/tv');page.wait_for_selector('.keylock-stage');page.evaluate('document.fonts.ready')
                page.evaluate("""() => {for(const a of document.getAnimations()){if(a.animationName?.startsWith('keylock')){a.pause();a.currentTime=0;}}}""")
                check_tv(page,8,item['name'],w,h)
                if item['s']['phase']=='challengeResult':
                    witness=item['s']['result']['meta']['witness'];expected=[x['fits'] for x in witness['slots']] if witness else [False]*4
                    found=page.locator('.keylock-slot').evaluate_all("ls=>ls.map(x=>x.dataset.fits==='true')");assert found==expected,(item['name'],found,expected)
                    if item['name'] in ['partial-6000','reduced','none']:
                        settled=page.locator('.keylock-slot').evaluate_all("""ls=>ls.map(l=>({key:l.dataset.key,opacity:l.querySelector('.keylock-insert')?Number(getComputedStyle(l.querySelector('.keylock-insert')).opacity):0,bolt:getComputedStyle(l.querySelector('.keylock-bolt'),'::after').transform}))""")
                        assert all((x['opacity']>0)==bool(x['key']) for x in settled),(item['name'],settled)
                        assert all((x['bolt']!='none' and x['bolt']!='matrix(1, 0, 0, 1, 0, 0)')==fits for x,fits in zip(settled,expected)),(item['name'],settled,expected)
                page.screenshot(path=str(OUT/f"keylock-8-{item['name']}-{w}x{h}.jpg"),type='jpeg',quality=92)
            page.close()
        assert not errors,errors;browser.close()
        print(f'PASS: {n} live TV/phone, actual touch drag and tap/swap/clear, HTTP rejection/scoring, 8 guest authoritative partial/wrong witness, four viewport geometries',flush=True)
    finally:server.terminate();server.wait(timeout=10)
if __name__=='__main__':main()
