/* One animation clock for the active cast. The source portrait stays in the
   document as a static fallback and accessibility label. Atlas frames are
   anchored to their original pose and never reveal hidden game information. */
const W=180,H=240,COLS=7;
const MOODS=['calm','thinking','answered','happy','sad'];
const atlas=new Map(),active=new Set(),bound=new WeakMap();
let raf=0;
const reduce=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const moodOf=img=>MOODS.find(m=>img.dataset.art?.endsWith('-'+m))??'calm';
const url=id=>'/art/motion/puppet-'+String(id).padStart(2,'0')+'.webp';
export function puppetFrame(mood,elapsed,id=1){
 const row=Math.max(0,MOODS.indexOf(mood));
 const loop=mood==='calm'||mood==='thinking';
 const length=mood==='calm'?3100+id*173:mood==='thinking'?2200+id*133:mood==='answered'?420:mood==='happy'?780:880;
 const time=loop?Math.max(0,elapsed)%length:Math.min(length,Math.max(0,elapsed));
 // Idle rests for half the cycle. Reaction always lands on frame six, the
 // exact same original anchor as frame zero, and stays there.
 const normalized=loop?Math.max(0,(time/length-.34)/.66):time/length;
 return {row,col:Math.min(COLS-1,Math.floor(normalized*(COLS-1)+.0001))};
}
function load(id){
 if(atlas.has(id))return atlas.get(id);
 const p=new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img.naturalWidth===W*COLS&&img.naturalHeight===H*5?img:null);img.onerror=()=>resolve(null);img.src=url(id);});
 atlas.set(id,p);return p;
}
function tick(now){
 raf=0;
 for(const p of active){
  if(!p.slot.isConnected){active.delete(p);continue;}
  if(reduce()){p.slot.classList.remove('puppet-ready');continue;}
  p.slot.classList.add('puppet-ready');
  const f=puppetFrame(p.mood,now-p.started,p.id);
  if(p.last===f.row*COLS+f.col)continue;
  p.last=f.row*COLS+f.col;
  p.ctx.clearRect(0,0,W,H);p.ctx.drawImage(p.atlas,f.col*W,f.row*H,W,H,0,0,W,H);
 }
 if(active.size)raf=requestAnimationFrame(tick);
}
export function setPuppetMood(img,mood){
 if(!img)return;
 img.dataset.art='avatar-'+String(img.dataset.avatar).padStart(2,'0')+'-'+mood;
 const p=bound.get(img);if(p&&p.mood!==mood){p.mood=mood;p.started=performance.now();p.last=-1;}
}
export function bindPuppets(doc=globalThis.document){
 if(!doc||reduce())return;
 for(const img of doc.querySelectorAll('.cast .guest img.avatar')){
  const id=Number(img.dataset.avatar);
  if(id<1||id>8||bound.has(img))continue;
  const slot=doc.createElement('span');slot.className='puppet-slot';img.before(slot);slot.append(img);
  const c=doc.createElement('canvas');c.width=W;c.height=H;c.className='puppet-canvas';c.setAttribute('aria-hidden','true');slot.append(c);
  const ctx=c.getContext('2d');if(!ctx)continue;
  const p={id,slot,ctx,mood:moodOf(img),started:performance.now()-id*157,last:-1};bound.set(img,p);
  load(id).then(a=>{if(!a||!slot.isConnected||reduce())return;p.atlas=a;active.add(p);if(!raf)raf=requestAnimationFrame(tick);});
 }
}
