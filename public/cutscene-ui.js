import {shotElapsed} from './cutscene.js';
import {plateMarkup} from './shot-video.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pic=(name,cls)=>`<img class="${cls}" src="/art/${esc(name)}.webp" alt="" draggable="false">`;
const bg=(id,cls='shot-layer')=>pic('scene-'+id,cls);
export function tvTransition(s){
 const t=s.transition;if(!t)return '<section class="stage">Переход…</section>';
 const k=t.kind,elapsed=shotElapsed(s),params=`--shot-time:${t.seconds*1000}ms;--shot-offset:-${elapsed}ms`;
 const title=`<div class="shot-caption"><span class="shot-kicker">${k==='arrival'?'31 ДЕКАБРЯ · 23:59':k==='corridor'?'ПАНСИОНАТ «МЕТЕЛЬ»':k==='finale'?'ПОСЛЕДНЯЯ НОЧЬ':'ПАНСИОНАТ «МЕТЕЛЬ»'}</span><strong>${esc(t.label)}</strong></div>`;
 let body='';
 if(k==='arrival')body=bg('story-exterior','shot-layer shot-arrival')+plateMarkup(k)+`<div class="shot-arrival-vignette"></div>`+title;
 else if(k==='corridor'){
   const dest=t.room?.id??'quiz';
   body=bg('corridor','shot-layer shot-corridor')+plateMarkup(k)+bg(dest,'shot-layer shot-destination')+
   `<div class="shot-portal-close"><div class="shot-portal">${bg(dest,'shot-door-interior')}${pic('prop-interior-door','shot-door-leaf')}</div></div>`+title;
 }else if(k==='return'){
   body=bg(t.fromRoom??'quiz','shot-layer shot-return-from')+bg('corridor','shot-layer shot-return-to')+
   `<div class="shot-book">${pic('prop-ledger','shot-book-art')}<div class="shot-stamp">УЛИКА<br>ПРИНЯТА</div></div>`+title;
 }else if(k==='question'){
   body=bg('quiz','shot-layer shot-quiet')+`<div class="shot-document">${pic('prop-ledger','shot-book-art')}<span>Вопрос</span></div>`+title;
 }else if(k==='ready'){
   const dest=t.room?.id??'quiz';body=bg(dest,'shot-layer shot-ready')+title;
 }else if(k==='blackout'){
   const dest=t.room?.id??'quiz';body=bg(dest,'shot-layer shot-quiet')+`<div class="shot-blackout"></div>`;
 }else if(k==='finale'){
   body=bg('corridor','shot-layer shot-finale-corridor')+bg('final','shot-layer shot-finale-road')+`<div class="shot-clock">${pic('prop-clock','shot-clock-art')}<span>23:59</span></div>`+title;
 }else if(k==='verdict'){
   body=bg('final','shot-layer shot-gate-closed')+bg('final-open','shot-layer shot-gate-open')+title;
 }else body=bg('final','shot-layer shot-pursuit')+title;
 return `<section class="cutscene" data-phase="transition" data-shot="${esc(k)}" style="${params}" aria-label="${esc(t.label)}"><div class="shot-frame">${body}</div><div class="shot-edge" aria-hidden="true"></div></section>`;
}
