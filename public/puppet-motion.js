import {setWardrobeFrame} from './wardrobe.js';
/* One clock for active actors; the original IMG remains the fallback. Each
 * authored pose has three discrete cels. Equipment geometry follows exactly
 * the pose and transform of the body cel; no independent bounce or slide. */
const W=180,H=240,COLS=7;
const MOODS=['calm','thinking','answered','happy','sad'];
const atlas=new Map(),active=new Set(),bound=new WeakMap();
let raf=0;
// Compatibility with the old asset audit only. These former character-specific
// overlays are deliberately NOT used in the runtime after the cast redesign.
export const OWL_GESTURE=Object.freeze({width:360,height:240,frames:19,frameMs:85,file:'/art/motion/owl-happy-gesture.webp'});
export const FOX_GESTURE=Object.freeze({width:220,height:240,frames:21,frameMs:85,file:'/art/motion/fox-happy-gesture.webp'});
export function gestureFrame(mood,elapsed,available,width,height,cfg=OWL_GESTURE){if(mood!=='happy'||!available||!Number.isFinite(elapsed)||elapsed<0||elapsed>=cfg.frames*cfg.frameMs||width<height*cfg.width/cfg.height)return null;const phase=elapsed/(cfg.frames*cfg.frameMs);return phase<.16?0:phase<.67?Math.round((cfg.frames-1)*.52):cfg.frames-1;}
const reduce=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const moodOf=img=>MOODS.find(m=>img.dataset.art?.endsWith('-'+m))??'calm';
const url=id=>'/art/motion/puppet-'+String(id).padStart(2,'0')+'.webp';
export function puppetFrame(mood,elapsed,id=1){
 const row=Math.max(0,MOODS.indexOf(mood));
 const loop=mood==='calm'||mood==='thinking';
 const length=mood==='calm'?3100+id*173:mood==='thinking'?2200+id*133:mood==='answered'?620:mood==='happy'?780:880;
 const time=loop?Math.max(0,elapsed)%length:Math.min(length,Math.max(0,elapsed));
 const normalized=loop?Math.max(0,(time/length-.34)/.66):time/length;
 return {row,col:normalized<.22?0:normalized<.72?3:6};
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
  if(reduce()){
   if(p.slot.classList.contains('puppet-ready')){p.slot.classList.remove('puppet-ready');setWardrobeFrame(p.img,p.mood,6);p.last=-1;}
   continue;
  }
  const f=p.img.classList.contains('frozen')?{row:Math.max(0,MOODS.indexOf(p.mood)),col:6}:puppetFrame(p.mood,now-p.started,p.id),key=f.row*COLS+f.col;
  if(p.last===key)continue;
  p.last=key;p.ctx.clearRect(0,0,W,H);p.ctx.drawImage(p.atlas,f.col*W,f.row*H,W,H,0,0,W,H);
  setWardrobeFrame(p.img,p.mood,f.col);p.slot.dataset.cel=String(f.col);p.slot.dataset.pose=p.mood;
  p.slot.classList.add('puppet-ready');
 }
 if(active.size)raf=requestAnimationFrame(tick);
}
export function setPuppetMood(img,mood){
 if(!img)return;
 const next=MOODS.includes(mood)?mood:'calm';
 img.dataset.art='avatar-'+String(img.dataset.avatar).padStart(2,'0')+'-'+next;
 const p=bound.get(img);if(p&&p.mood!==next){p.mood=next;p.started=performance.now();p.last=-1;if(!p.atlas||reduce())setWardrobeFrame(img,next,6);}
 else if(!p)setWardrobeFrame(img,next,6);
}
export function bindPuppets(doc=globalThis.document){
 if(!doc||reduce())return;
 // Shared TV cast, challenge actors, scores, finishing road and one local
 // phone preview. Catalogue thumbnails do not run a separate animation clock.
 for(const img of doc.querySelectorAll('.opening-cast .opening-puppet img.avatar,.cast .guest img.avatar,.scene-actors .guest img.avatar,.score-dolls .guest img.avatar,.quiz-cast img[data-avatar],.keylock-stage:not(.keylock-result) img.keylock-avatar,.road-marker:not(.race-result-marker) img.race-avatar,.phone-hero-preview img.phone-avatar,.phone .waiting img.phone-avatar,.phone .phone-result img.phone-avatar')){
  const id=Number(img.dataset.avatar);
  if(id<1||id>8||bound.has(img))continue;
  const slot=doc.createElement('span');slot.className='puppet-slot';img.before(slot);slot.append(img);
  const c=doc.createElement('canvas');c.width=W;c.height=H;c.className='puppet-canvas';c.setAttribute('aria-hidden','true');slot.append(c);
  const ctx=c.getContext('2d');if(!ctx)continue;
  const mood=moodOf(img),p={id,slot,ctx,canvas:c,img,mood,started:performance.now()-(mood==='calm'||mood==='thinking'?id*157:0),last:-1};bound.set(img,p);
  load(id).then(a=>{if(!a||!slot.isConnected||reduce())return;p.atlas=a;active.add(p);if(!raf)raf=requestAnimationFrame(tick);});
 }
}
