"""Independent visual sweep through the production /tv entry point.
The browser receives only Game.publicState() snapshots from reference-qa-fixtures.mjs.
This is a deterministic stress fixture, not a substitute for live phone playtest.
Usage:
  CHROMIUM_PATH=/path/to/chrome-headless-shell python scripts/reference-qa.py \
    --project /path/to/merged/checkout --out /tmp/scene-qa \
    --players 8 --sizes 800x600,1920x1080 --filter '^(quiz|room-score|final)'
"""
from pathlib import Path
import argparse, json, os, re, socket, subprocess, time, urllib.request, collections
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--project',type=Path,default=Path(__file__).resolve().parents[1])
parser.add_argument('--out',type=Path,required=True)
parser.add_argument('--players',type=int,choices=[5,8],default=None)
parser.add_argument('--sizes',default='1920x1080,1920x1200,1280x720,800x600')
parser.add_argument('--filter',default='.*')
parser.add_argument('--extra-frames',action='store_true',help='Capture a transient frame before each main frame')
parser.add_argument('--controlled-entry-frames',action='store_true',help='Sample real CSS entry keyframes at exact local times; use only entry cases')
parser.add_argument('--motion',choices=['reduce','no-preference'],default='no-preference')
parser.add_argument('--resume',action='store_true',help='Resume from completed rows in the same output directory')
parser.add_argument('--check-current-backdrop',action='store_true',help='Verify current 4 exterior / risk interior contract in rendered DOM and door destination')
args=parser.parse_args()
project=args.project.resolve()
out=args.out.resolve();out.mkdir(parents=True,exist_ok=True)
fixtures=Path(__file__).with_name('reference-qa-fixtures.mjs')
# The fixture module imports ../src/game.mjs, so execute it in the target checkout.
target_fixture=project/'scripts'/'reference-qa-fixtures.mjs'
if not target_fixture.exists():
 raise SystemExit('Copy scripts/reference-qa-fixtures.mjs to the reviewed checkout first.')
cases=json.loads(subprocess.check_output(['node',str(target_fixture)],cwd=project))
cases=[c for c in cases if (args.players is None or c['n']==args.players) and re.search(args.filter,c['id'])]
sizes=[tuple(map(int,v.split('x'))) for v in args.sizes.split(',')]
sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
log=(out/'server.log').open('w')
server=subprocess.Popen(['node','src/server.mjs'],cwd=project,env={**os.environ,'PORT':str(port),'DEADLY_FAST_TEST':'1'},stdout=log,stderr=subprocess.STDOUT)
base=f'http://127.0.0.1:{port}'

JS = """() => {
 const doc=document.documentElement;
 const rect=e=>e.getBoundingClientRect().toJSON();
 const visible=e=>{
  let p=e;
  while(p&&p.nodeType===1){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'||parseFloat(s.opacity)<.08)return false;p=p.parentElement}
  const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight
 };
 const leaf=e=>!Array.from(e.children).some(c=>visible(c)&&c.innerText?.trim()&&getComputedStyle(c).display!=='none');
 const texts=[...document.querySelectorAll('h1,h2,h3,p,strong,button,.guest-name,.score-guest-name,.tv-option .number,.tv-option .label,.race-name,.intro-rule-paper,.join-url,.shot-caption,.status-label,[data-reading]')].filter(e=>visible(e)&&leaf(e)&&e.innerText?.trim());
 const textmetrics=texts.map(e=>{let s=getComputedStyle(e);return {text:e.innerText.trim().slice(0,200),cls:e.className?.toString(),box:rect(e),font:Number.parseFloat(s.fontSize),whiteSpace:s.whiteSpace,clip:s.textOverflow,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth }});
 let overlaps=[];
 for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){
  const a=texts[i],b=texts[j];if(a.contains(b)||b.contains(a))continue;
  const r=a.getBoundingClientRect(),s=b.getBoundingClientRect(),w=Math.min(r.right,s.right)-Math.max(r.left,s.left),h=Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top);
  if(w>Math.min(12,r.width*.2,s.width*.2)&&h>Math.min(8,r.height*.35,s.height*.35))overlaps.push([a.innerText.trim().slice(0,80),b.innerText.trim().slice(0,80),Math.round(w),Math.round(h)])
 }
 const actors=[...document.querySelectorAll('[data-player]')].filter(e=>visible(e)&&!e.parentElement?.closest('[data-player]')).map(e=>{const target=e.classList.contains('race-actor-lane')?e.querySelector('.road-marker[data-player]')??e:e;return {player:e.dataset.player,box:rect(target),className:target.className?.toString(),spriteRects:[...target.querySelectorAll('img[data-avatar],.avatar-layered')].filter(visible).map(x=>({cls:x.className?.toString(),box:rect(x)}))}});
 const badImages=[...document.querySelectorAll('img')].filter(e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight&&e.complete&&e.naturalWidth===0}).map(e=>e.getAttribute('src'));
 const stage=document.querySelector('.stage'),header=document.querySelector('.tv-header'),cast=document.querySelector('.cast'),question=document.querySelector('.question-stage .q-header h2');
 return {phase:document.querySelector('.tv')?.dataset.phase,room:document.querySelector('[data-room]')?.dataset.room,worldBackdrop:document.querySelector('.world-layer.visible')?.style.backgroundImage??null,entryDestination:document.querySelector('.hall-destination-plate')?.getAttribute('src')??document.querySelector('.hall-destination-plate')?.style.backgroundImage??null,location:document.querySelector('.location-establishing')?.dataset.location??null,viewport:{width:innerWidth,height:innerHeight},document:{width:doc.scrollWidth,height:doc.scrollHeight},stage:stage&&visible(stage)?{box:rect(stage),height:stage.clientHeight,scrollHeight:stage.scrollHeight}:null,header:header&&visible(header)?rect(header):null,cast:cast&&visible(cast)?rect(cast):null,question:question&&visible(question)?rect(question):null,actors,badImages,texts:textmetrics,overlaps};
}"""
def definite_errors(m):
 out=[]
 if m['document']['width']>m['viewport']['width']+2:out.append('document horizontal overflow')
 if m['document']['height']>m['viewport']['height']+2:out.append('document vertical overflow')
 if m['stage'] and m['stage']['scrollHeight']>m['stage']['height']+4:out.append('stage scrolling/clipping')
 if m['badImages']:out.append('broken visible images: '+str(m['badImages']))
 if args.check_current_backdrop:
  backdrops={'boxes':'location-arcades','auction':'location-exchange','route':'location-volga','sequence':'train-station-hall','risk':'risk'}
  case=m.get('case','');id=case.removeprefix('entry-').split('-')[0]
  if id in backdrops and (case.startswith('entry-') or case.endswith(('-intro','-active','-result'))):
   actual=m['entryDestination'] if case.startswith('entry-') else m['worldBackdrop'];want='scene-'+backdrops[id]+'.webp'
   if not actual or want not in actual:out.append(f'wrong room backdrop: {actual!r}, expected {want}')
 w,h=m['viewport']['width'],m['viewport']['height']
 def outside(b):return b['left']<-3 or b['top']<-3 or b['right']>w+3 or b['bottom']>h+3
 clipped=[a['player'] for a in m['actors'] if outside(a['box'])]
 if clipped:out.append('visible actor clipped by viewport: '+str(clipped))
 # A marker can fit even when its layered sprite is oversized or displaced.
 # Only flag race marker sprites, whose child pixels must stay within its
 # own complete actor/name area; expanding an intentional glow is harmless.
 spills=[]
 for a in m['actors']:
  if 'road-marker' not in a['className']:continue
  q=a['box'];top_slack=max(8,q['height']*.15) if 'race-moving' in a['className'] else 8
  for item in a.get('spriteRects',[]):
   b=item['box'];ratio=(b['width']*b['height'])/max(1,q['width']*q['height'])
   if outside(b) or b['bottom']>q['bottom']+8 or b['top']<q['top']-top_slack or b['left']<q['left']-8 or b['right']>q['right']+8 or ratio>1.3:spills.append((a['player'],item['cls'],round(ratio,2),round(b['bottom']-q['bottom'])))
 if spills:out.append('race sprite outside assigned marker: '+str(spills))
 clipped_texts=[t['text'][:50] for t in m['texts'] if outside(t['box'])]
 if clipped_texts:out.append('visible text clipped by viewport: '+str(clipped_texts))
 if m.get('case')=='room-score' and len(set(a['player'] for a in m['actors']))!=m.get('players'):
  out.append('score actor count does not equal all players: '+str(len(set(a['player'] for a in m['actors']))))
 # Bounding-box overlap is an actionable visual flag, not proof of opaque-art
 # collision. In the compact room results it catches names/scores hidden by the
 # neighbouring actor, which text-only DOM checks miss.
 crossing=[]
 for i,a in enumerate(m['actors']):
  for b in m['actors'][i+1:]:
   x,y=a['box'],b['box'];w=max(0,min(x['right'],y['right'])-max(x['left'],y['left']));h=max(0,min(x['bottom'],y['bottom'])-max(x['top'],y['top']))
   area=min(x['width']*x['height'],y['width']*y['height'])
   if a['player']!=b['player'] and area and w*h/area>.15:crossing.append((a['player'],b['player'],round(w*h/area,2)))
 if crossing:out.append('check actor box overlap: '+str(crossing))
 # Actor count depends on phase (e.g. tutorial group subset). Duplication is
 # only a flag for visual inspection; don't assert count via CSS class alone.
 actors=collections.Counter(a['player'] for a in m['actors'])
 duplicates=[p for p,c in actors.items() if c>1]
 if duplicates:out.append('check possible duplicate visible actors: '+str(duplicates))
 return out

try:
 for _ in range(50):
  try: urllib.request.urlopen(base+'/api/state',timeout=1);break
  except Exception:time.sleep(.1)
 else: raise RuntimeError('server did not start')
 rows=json.loads((out/'results.json').read_text()) if args.resume and (out/'results.json').exists() else []
 already={(r['case'],r['players'],r['viewport']['width'],r['viewport']['height']) for r in rows}
 with sync_playwright() as pw:
  exe=os.environ.get('CHROMIUM_PATH')
  browser=pw.chromium.launch(headless=True,executable_path=exe,args=['--no-sandbox','--mute-audio'])
  for width,height in sizes:
   page=browser.new_page(viewport={'width':width,'height':height},reduced_motion=args.motion)
   sample={'state':None,'started':0.0}
   def route_state(route):
    state={**sample['state']}
    state['serverNow']=state['serverNow']+round((time.monotonic()-sample['started'])*1000)
    route.fulfill(status=200,content_type='application/json',body=json.dumps(state))
   page.route('**/api/state*',route_state)
   errors=[]; missing=[]
   page.on('pageerror',lambda error:errors.append(str(error)))
   page.on('response',lambda response:missing.append((response.status,response.url)) if response.request.resource_type=='image' and response.status>=400 else None)
   for case in cases:
    if (case['id'],case['n'],width,height) in already:continue
    sample['state']=case['state'];sample['started']=time.monotonic()
    errors.clear();missing.clear()
    page.goto(base+'/tv',wait_until='domcontentloaded')
    page.locator(".tv[data-phase]").wait_for(state="attached")
    page.evaluate('document.fonts.ready')
    name=f"{case['n']}-{case['id']}-{width}x{height}"
    if args.controlled_entry_frames and case['id'].startswith('entry-'):
     # Pin real animation keyframes (not mock assets). This avoids losing the
     # 1.2s establishing frame on a busy headless/CSP browser. Separately run
     # real-time screenshots to test actual phase scheduling.
     for at in (600,1600,2100,2750,3500):
      page.evaluate('''at=>{const el=document.querySelector('.hall-location-sequence');if(!el)throw Error('missing hall entry sequence');for(const a of el.getAnimations({subtree:true})){const d=Number(a.effect.getTiming().delay)||0;a.pause();a.currentTime=at+d;}}''',at)
      page.screenshot(path=str(out/(name+'-'+str(at)+'ms.jpg')),type='jpeg',quality=90)
    if args.extra_frames:
     page.wait_for_timeout(250)
     page.screenshot(path=str(out/(name+'-transient.jpg')),type='jpeg',quality=90)
    # At 1.6–2.2 s the common active/reveal/transition should have finished
    # entering, while a normal score transition is still on the same stage.
    if not args.controlled_entry_frames:page.wait_for_timeout(1700)
    m=page.evaluate(JS);m['case']=case['id'];m['players']=case['n'];m['expectedPhase']=case['phase'];m['errors']=definite_errors(m);m['pageErrors']=errors[:]
    m['screenshot']=name+'.jpg';m['failedImageResponses']=missing[:]
    if missing:m['errors'].append('failed image HTTP responses: '+str(missing))
    page.screenshot(path=str(out/m['screenshot']),type='jpeg',quality=90)
    if m['phase']!=case['phase']:m['errors'].append('wrong phase')
    rows.append(m)
    with (out/'results.json').open('w') as f:json.dump(rows,f,ensure_ascii=False,indent=2)
    print(f"{name}: {'; '.join(m['errors']+m['pageErrors']) or 'geometry OK'}; possible text overlaps {len(m['overlaps'])}",flush=True)
   page.close()
  browser.close()
 count=sum(bool(r['errors'] or r['pageErrors']) for r in rows)
 print(f'Sweep: {len(rows)} actual rendered states; {count} with geometry/JS warnings. Inspect screenshots and text-overlap flags; not a visual pass automatically.')
finally:
 server.terminate()
 try:server.wait(timeout=10)
 except subprocess.TimeoutExpired:server.kill()
 log.close()
