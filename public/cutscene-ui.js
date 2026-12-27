import {renderRace,gateFrames} from './final-race.js';
import {shotElapsed} from './cutscene.js';
import {plateMarkup} from './shot-video.js';
import {locationForRoom,roomBackdrop} from './locations.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pic=(name,cls)=>`<img class="${cls}" src="/art/${esc(name)}.webp" alt="" draggable="false">`;
const bg=(id,cls='shot-layer')=>pic('scene-'+id,cls);
/* The hallway aperture is measured in the original 1672×941 matte.
   One common SVG viewBox keeps the door fixed to its hinge at every ratio. */
const doorAperture=[[1124,207],[1334,127],[1334,854],[1124,810]];
const doorQuads=[
 doorAperture,
 [[1124,207],[1225,233],[1225,775],[1124,810]],
 [[1124,207],[1143,248],[1143,766],[1124,810]]
];
const poly=pts=>pts.map(p=>p.join(',')).join(' ');
// Project the actual texture onto the measured door face. A projective
// matrix, not a rescaled rectangle, preserves the perspective panel edges.
function doorLeaf(q,state){
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q;
 const dx1=x1-x2,dx2=x3-x2,dy1=y1-y2,dy2=y3-y2;
 const sx=x0-x1+x2-x3,sy=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1;
 const g=(sx*dy2-dx2*sy)/det,h=(dx1*sy-sx*dy1)/det;
 const a=x1-x0+g*x1,b=x3-x0+h*x3,d=y1-y0+g*y1,e=y3-y0+h*y3;
 const matrix=[a/450,d/450,0,g/450,b/1058,e/1058,0,h/1058,0,0,1,0,x0,y0,0,1];
 return `<foreignObject class="hall-door-pose hall-door-${state}" x="0" y="0" width="1672" height="941"><div xmlns="http://www.w3.org/1999/xhtml" class="hall-door-html"><img src="/art/prop-corridor-leaf-new.webp" alt="" style="transform:matrix3d(${matrix.join(',')})"/></div></foreignObject>`;
}
function locationShot(location){
 if(!location)return '';
 // A background URL leaves the solid fallback visible if a build's artwork
 // is missing, never a broken image or a wrongly labelled landmark.
 const glow=['rink','fair','sailboat','krestovaya','red-square'].includes(location.id)?`<div class="seasonal-location-glow" style="--glow-art:url('/art/location-fx-${esc(location.id)}-glow.webp')"></div>`:'';
 const clock=location.id==='square'?`<svg class="sobornaya-clock-layer" viewBox="0 0 1672 941" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Декоративные часы показывают 23:55"><image href="/art/prop-pocket-watch-new.webp" x="427" y="249" width="130" height="166"/><g transform="translate(492 353)" stroke="#624021" stroke-linecap="round" fill="none">${Array.from({length:12},(_,i)=>`<path d="M0 -43 V-38" transform="rotate(${i*30})" stroke-width="${i%3===0?2.3:1.2}"/>`).join('')}<path d="M0 0 L-1 -24" stroke-width="4"/><path d="M0 0 L-19 -33" stroke-width="2.8"/><circle r="3" fill="#624021"/></g></svg>`:'';
 return `<div class="location-establishing" data-location="${esc(location.id)}" style="--location-art:url('/art/${esc(location.asset)}.webp')"><div class="location-establishing-art"></div>${glow}${clock}<span class="location-snow"></span><div class="location-caption"><small>РЫБИНСК · ГОРОДСКОЙ ОРИЕНТИР</small><strong>${esc(location.name)}</strong></div></div>`;
}
function roomPlate(dest,cls){
 const room=esc(dest),place=esc(roomBackdrop(dest));
 // An unavailable exterior cannot leave the destination blank: the authored
 // interior is still the second background layer.
 return place===room?bg(dest,cls):`<div class="${cls}" style="background-image:url('/art/scene-${place}.webp'),url('/art/scene-${room}.webp')" aria-hidden="true"></div>`;
}
function corridorShot(dest,title){
 const room=esc(dest),place=esc(roomBackdrop(dest)),location=locationForRoom(dest);
 const doorway=(id)=>`<image class="hall-door-room" href="/art/scene-${id}.webp" x="995" y="115" width="610" height="739" preserveAspectRatio="xMidYMid slice"/>`;

 return `<div class="hall-location-sequence ${location?'has-location':''}">${locationShot(location)}<div class="hall-door-set"><svg class="hall-door-world" viewBox="0 0 1672 941" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><clipPath id="hall-aperture"><polygon points="${poly(doorAperture)}"/></clipPath></defs><image class="hall-corridor-plate" href="/art/scene-corridor-new.webp" width="1672" height="941" preserveAspectRatio="none"/><g clip-path="url(#hall-aperture)">${doorway(room)}${place!==room?doorway(place):''}<polygon class="hall-room-depth" points="${poly(doorAperture)}" fill="#060b08"/>${doorQuads.map((q,i)=>doorLeaf(q,i)).join('')}</g></svg><span class="hall-lamp-flare"></span></div>${roomPlate(dest,'hall-destination-plate')}<div class="hall-transition-title">${title}</div></div>`;
}
function scoreScene(s,avatar,finale=false){
 // Tally captured by the server before clearing the completed room. It
 // contains no upcoming answer. Stable player order, same scale for old
 // and new values, so equal totals occupy the same vertical coordinate.
 const rows=new Map((s.transition.tally??[]).map(x=>[x.id,x]));
 const totals=s.players.map(p=>{
  const delta=Number(rows.get(p.id)?.delta??0)||0,score=Math.max(0,Number(p.score)||0);
  return {p,score,delta,old:Math.max(0,score-delta)};
 });
 const scale=Math.max(1,...totals.flatMap(x=>[x.score,x.old])),elapsed=shotElapsed(s);
 return `<div class="score-theatre ${finale?'score-before-final':''}" data-score-cut="${finale&&elapsed>=s.transition.seconds*500?'done':'active'}">${bg('score','score-plate')}<h2 class="score-heading">СЧЁТ ГОСТЕЙ</h2><div class="score-dolls" style="--score-players:${s.players.length}">${totals.map(({p,score,delta,old},i)=>{
 const height=12+30*(1-score/scale),oldHeight=12+30*(1-old/scale),delay=640+i*50,active=elapsed<delay+1200;
 const numberDelay=Math.max(0,delay-elapsed),display=active?old:score;
 return `<div class="score-slot" style="--score-top:${height}%;--score-old:${oldHeight}%;--score-i:${i}"><span class="score-rope" aria-hidden="true"></span><article class="score-puppet guest" data-player="${esc(p.id)}"><span class="score-number"><span class="score-amount" ${active?`data-score-from="${old}" data-score-to="${score}" data-score-delay="${numberDelay}"`:''}>${display}</span><small class="${delta<0?'negative':''}">${delta?(delta>0?'+':'')+delta:'&nbsp;'}</small></span>${avatar(p,p.sparks?'calm':'sad')}<span class="score-guest-name" title="${esc(p.name)}">${esc(p.name)}</span><span class="score-heat ${p.sparks?'':'frozen'}">${p.sparks?'●'.repeat(p.sparks)+'○'.repeat(3-p.sparks):'Замёрз'}</span></article></div>`;
 }).join('')}</div><p class="score-footnote">После испытания · общие очки</p></div>`;
}
export function tvTransition(s,avatar){
 const t=s.transition;if(!t)return '<section class="stage">Переход…</section>';
 const k=t.kind,elapsed=shotElapsed(s),params=`--shot-time:${t.seconds*1000}ms;--shot-offset:-${elapsed}ms`;
 const finaleReason=k==='finale'?({one:'Остался один тёплый гость.',none:'Все гости замёрзли.',limit:'Последнее испытание завершено.'}[s.finalReason]??''):'';
 const title=`<div class="shot-caption${finaleReason?' finale-reason-caption':''}"${finaleReason?` data-final-reason="${esc(s.finalReason)}"`:''}><span class="shot-kicker">${k==='arrival'?'31 ДЕКАБРЯ · 23:59':k==='corridor'?'ИГРОВАЯ СЦЕНА':k==='finale'?'ПОСЛЕДНЯЯ НОЧЬ':'ПАНСИОНАТ «МЕТЕЛЬ»'}</span><strong>${esc(t.label)}</strong>${finaleReason?`<p class="finale-reason-line">${esc(finaleReason)}</p><p class="finale-reason-after">Даже замёрзшие могут вырваться.</p>`:''}</div>`;
 let body='';
 if(k==='arrival')body=bg('story-exterior-new','shot-layer arrival-new')+`<div class="arrival-dark"></div><div class="arrival-snow" aria-hidden="true">${Array.from({length:18},(_,i)=>`<i style="--snow-x:${(i*41+8)%100}%;--snow-y:${(i*23+4)%100}%;--snow-i:${i}"></i>`).join('')}</div><div class="arrival-credit"><span>РЫБИНСК · 31 ДЕКАБРЯ</span>${pic('title-new','arrival-title')}<b>23:59 · Пансионат «Метель»</b></div>`;
 else if(k==='corridor'){
   const dest=t.room?.id??'quiz';
   body=corridorShot(dest,title);
 }else if(k==='return'){
   body=scoreScene(s,avatar);
 }else if(k==='question'){
   body=bg('quiz-new','shot-layer opening-question-corridor')+`<div class="opening-question-light" aria-hidden="true"></div>`;
 }else if(k==='ready'){
   const dest=t.room?.id??'quiz';body=roomPlate(dest,'hall-ready-plate')+`<div class="hall-ready-caption">${title}</div>`;
 }else if(k==='blackout'){
   const dest=t.room?.id??'quiz';body=roomPlate(dest,'hall-blackout-plate')+`<div class="hall-blackout-screen"></div>`;
 }else if(k==='finale'){
   body=`<div class="finale-entry-stage">${renderRace(s,avatar,{shot:true})}<div class="entry-clock">${pic('prop-pocket-watch-new','entry-clock-art')}<b>23:59</b></div>${title}</div>`+scoreScene(s,avatar,true);
 }else if(k==='verdict'){
   body=`<div class="finale-verdict-stage"><div class="verdict-city-reveal"></div><div class="final-verdict-gate">${gateFrames('verdict-gate-frames')}</div>${title}</div>`;
 }else if(k==='pursuit'){
   body=`<div class="finale-pursuit-stage">${renderRace(s,avatar,{shot:true})}${title}</div>`;
 }else body=bg('final','shot-layer shot-pursuit')+title;
 return `<section class="cutscene" data-phase="transition" data-shot="${esc(k)}" style="${params}" aria-label="${esc(t.label)}"><div class="shot-frame">${body}</div><div class="shot-edge" aria-hidden="true"></div></section>`;
}
