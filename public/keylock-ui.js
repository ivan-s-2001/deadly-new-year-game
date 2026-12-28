import {escapeText as esc} from './game-ui.js';
import {setPuppetMood} from './puppet-motion.js';
// Exact silhouettes are drawn in code, not approximated by a generated sprite:
// every visible ring, stem length and tooth profile agrees with the rule data.
const names=[['Круг','Квадрат','Ромб'],['Короткий','Длинный'],['1 зуб','2 зуба','Развилка']];
const keyLabel=k=>k.shape.map((v,i)=>names[i][v]).join(' · ');
const ruleLabel=l=>l.rules.map(([f,v])=>names[f][v]).join(' · ');
const tipX=k=>k.shape[1]===0?112:145;
const round='M30 7a23 23 0 1 1 0 46a23 23 0 1 1 0-46 M30 19a11 11 0 1 0 0 22a11 11 0 1 0 0-22';
const square='M9 10Q9 7 12 7H48Q51 7 51 10V50Q51 53 48 53H12Q9 53 9 50Z M20 19H40V41H20Z';
const diamond='M30 3L55 30L30 57L5 30Z M30 17L42 30L30 43L18 30Z';
function keyArt(k,ctx=''){
 const e=tipX(k),bow=[round,square,diamond][k.shape[0]],bit=k.shape[2];
 const shank=bit===0?`M46 26H${e}V44H${e-10}V35H46Z`:bit===1?`M46 26H${e}V44H${e-8}V35H${e-17}V44H${e-25}V35H46Z`:`M46 26H${e-15}V16H${e}V23H${e-8}V37H${e}V44H${e-15}V35H46Z`;
 const id='metal-'+ctx+'-'+k.id;
 return `<svg class="keylock-key-svg" viewBox="0 0 160 60" aria-hidden="true"><defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="116" height="116"><image href="/art/prop-rotary-brass.webp" width="116" height="116"/></pattern><linearGradient id="${id}-shade" x2="0" y2="1"><stop stop-color="#fff5c3" stop-opacity=".45"/><stop offset=".48" stop-color="#80512c" stop-opacity=".1"/><stop offset="1" stop-color="#321b0d" stop-opacity=".33"/></linearGradient></defs><g stroke="#3b2415" stroke-width="2.7" stroke-linejoin="round"><path d="${shank}" fill="url(#${id})"/><path d="${bow}" fill-rule="evenodd" fill="url(#${id})"/></g><g stroke="#edcd8c" stroke-width=".8" opacity=".8"><path d="${shank}" fill="url(#${id}-shade)"/><path d="${bow}" fill-rule="evenodd" fill="url(#${id}-shade)"/></g><path d="M56 29H${e-20}" stroke="#fff1b7" opacity=".58" stroke-width="1.5" stroke-linecap="round"/></svg>`;
}
const keyBy=(c,id)=>c.keys.find(k=>k.id===id);
const phaseTime=s=>Math.max(0,Number(s.serverNow??0)-Number(s.phaseStarted??0));
const safeName=n=>String(n??'');
const pose=(c,slot,i,result)=>{
 const l=c.locks[i],key=keyBy(c,slot?.keyId),fits=slot?.fits===true,assigned=Boolean(key),status=result?(assigned?('Ключ '+key.label+' · '+(fits?'Открыт':'Не подошёл')):'Без ключа'):'';
 return `<article class="keylock-slot ${result?'keylock-outcome':''}" data-lock="${l.id}" data-key="${key?.id??''}" data-fits="${fits}" style="--slot-i:${i}"><strong>Замок ${esc(l.label)}</strong><span class="keylock-rule">${esc(ruleLabel(l))}</span><div class="keylock-hardware-space"><div class="keylock-lock-hardware"><img class="keylock-lockplate" src="/art/prop-keylock-lockplate.webp" alt=""><span class="keylock-bolt" aria-hidden="true"></span>${assigned?`<span class="keylock-insert" style="--tip:${tipX(key)/160*100}%;--shift:${tipX(key)/160*66}%">${keyArt(key,'insert-'+i)}</span>`:''}</div></div><span class="keylock-status">${esc(status)}</span></article>`;
};
function tray(c,w){
 const placement=new Map((w?.slots??[]).filter(x=>x.keyId).map((x,i)=>[x.keyId,c.locks.findIndex(l=>l.id===x.lockId)]));
 return `<div class="keylock-tray">${c.keys.map(k=>`<article class="keylock-tray-key" data-key="${k.id}" data-used="${placement.has(k.id)}" style="--slot-i:${placement.get(k.id)??0}"><b>${esc(k.label)}</b>${keyArt(k,'tray')}<span>${esc(keyLabel(k))}</span></article>`).join('')}</div>`;
}
function actorStrip(s,avatar,result){
 const entries=new Map((s.result?.entries??[]).map(e=>[e.id,e]));
 return `<div class="keylock-actors" style="--guests:${s.players.length}">${s.players.map((p,i)=>{
 const e=entries.get(p.id),base=safeName(p.name),nick=base.length>22?base.slice(0,13)+'…'+base.slice(-7):base;
 const before={...p,sparks:Math.max(0,p.sparks-(e?.sparkDelta??0))};
 const a=result?`<span class="keylock-actor-before">${avatar(before,'calm','keylock-avatar')}</span><span class="keylock-actor-after">${avatar(p,e?.good?'happy':'sad','keylock-avatar')}</span>`:avatar(p,p.answered?'answered':'thinking','keylock-avatar');
 return `<article class="keylock-actor" data-player="${esc(p.id)}" data-ready="${Boolean(p.answered)}"><span class="keylock-actor-model">${a}</span><strong title="${esc(base)}">${esc(nick)}<small> · ${i+1}</small></strong><span class="keylock-actor-note">${result?esc(e?.answer??'Не ответил'):s.phase==='challengeIntro'?'Слушает':p.answered?'Готов':'Подбирает'}</span>${result?`<b class="keylock-points ${e?.good?'good':'bad'}">${(e?.delta??e?.points??0)>0?'+':''}${Number(e?.delta??e?.points??0)}</b>`:''}</article>`;
 }).join('')}</div>`;
}
const call=(fn,s)=>typeof fn==='function'?fn(s):'';
export function keyLockTv(s,{avatar,clock,count,nextHint}={}){
 const result=s.phase==='challengeResult',intro=s.phase==='challengeIntro',c=result?s.result?.meta:s.challenge;
 if(!c?.keys||!c?.locks)return '<section class="stage keylock-stage"><h2>Сторож ищет ключи…</h2></section>';
 const w=result?c.witness:null,who=w?s.players.find(p=>p.id===w.id)?.name:null;
 const heading=result?(w?.good?'Все замки открылись':'Не все замки открылись'):intro?'Номер без ключа':'Подберите ключ к каждому замку';
 const sub=result?(who?`Лучшая попытка: ${who} · ${w.matched} из 4`:'Никто не распределил ключи'):intro?'Пять ключей, четыре замка. Совместите все отметки: форму кольца, длину и зубья. Один ключ на один замок.':'Совместите все отметки. Каждый ключ можно использовать только один раз.';
 return `<section class="stage keylock-stage ${result?'keylock-result':''}" data-phase="${esc(s.phase)}" data-room="logic" style="--keylock-offset:-${phaseTime(s)}ms"><header class="keylock-heading"><small>Рыбинск · ${esc(c.label??'Старый номер')}</small><h2>${result?`<span class="keylock-summary-before">Сторож проверяет связку</span><span class="keylock-summary-after">${esc(heading)}</span>`:esc(heading)}</h2><p>${result?`<span class="keylock-summary-before">Сторож проверяет замки по одному…</span><span class="keylock-summary-after">${esc(sub)}</span>`:esc(sub)}</p>${!result&&c.stormTrial?`<small class="keylock-storm">Метель · тёплые под угрозой · провал −${s.heat?.loss??2}</small>`:''}</header>${result||intro?'':`<aside class="keylock-clock">${call(clock,s)}</aside><aside class="keylock-count">${call(count,s)}</aside>`}<div class="keylock-cabinet"><img class="keylock-board-art" src="/art/prop-keylock-board.webp" alt=""><div class="keylock-board-content"><div class="keylock-locks">${c.locks.map((_,i)=>pose(c,w?.slots?.[i],i,result)).join('')}</div><div class="keylock-divider"><span class="keylock-bar ${result&&w?.good?'keylock-bar-retract':''}"></span><span>${result?`<i class="keylock-summary-before">Общий засов</i><i class="keylock-summary-after">${w?.good?'Засов снят':'Засов заперт'}</i>`:'Связка сторожа'}</span></div>${tray(c,w)}</div></div>${actorStrip(s,avatar,result)}${result||intro?`<div class="keylock-next">${result?`<span class="keylock-solution">${w?.good?'60 очков за каждый совместимый ключ. ':('Верная связка: '+esc(s.result?.correct??'')+'. ')}</span>`:''}<p class="story-caption keylock-caption" aria-live="polite"></p>${call(nextHint,s)}</div>`:''}</section>`;
}
// Ordinary LAN polls update only the visible actor pose/ready label. Never
// rebuild the cabinet or restart result animation during a same-turn update.
export function syncKeyLockReady(s,doc=globalThis.document){
 if(!doc||s.phase!=='challenge'||s.challenge?.kind!=='keylock')return;
 for(const p of s.players){
  const actor=doc.querySelector('.keylock-stage .keylock-actor[data-player="'+p.id+'"]');if(!actor)continue;
  const img=actor.querySelector('img[data-avatar]');img?.classList.toggle('offline',!p.connected);
  if(actor.dataset.ready===String(Boolean(p.answered)))continue;
  actor.dataset.ready=String(Boolean(p.answered));const note=actor.querySelector('.keylock-actor-note');if(note)note.textContent=p.answered?'Готов':'Подбирает';
  if(img){const mood=p.answered?'answered':'thinking';img.src='/art/avatar-'+String(p.avatar).padStart(2,'0')+'-'+mood+'.webp';setPuppetMood(img,mood);}
 }
}
let draft={key:null,slots:[],selected:null};
const STORAGE='deadly-keylock-draft';
function stateDraft(s){
 const key=[s.turn,s.challenge?.variantId,s.me?.id].join('|');
 if(draft.key!==key){
  draft={key,slots:Array(4).fill(null),selected:null};
  try{const saved=JSON.parse(sessionStorage.getItem(STORAGE)),valid=new Set(s.challenge.keys.map(k=>k.id));
    if(saved?.key===key&&Array.isArray(saved.slots)&&saved.slots.length===4&&saved.slots.every(id=>id===null||valid.has(id))&&new Set(saved.slots.filter(Boolean)).size===saved.slots.filter(Boolean).length){draft.slots=[...saved.slots];draft.selected=valid.has(saved.selected)?saved.selected:null;}
  }catch{}
 }
 return draft;
}
function persistDraft(d){try{sessionStorage.setItem(STORAGE,JSON.stringify(d));}catch{}}
function phoneKey(k,assigned,selected){return `<button type="button" class="keylock-phone-key" data-keylock-key="${k.id}" aria-label="Ключ ${esc(k.label)}: ${esc(keyLabel(k))}" aria-pressed="${selected}" data-assigned="${assigned>=0}"><b>${esc(k.label)}${assigned>=0?` <span class="keylock-assigned">→${assigned+1}</span>`:''}</b>${keyArt(k,'phone-key')}<small><span>${esc(names[0][k.shape[0]])} · ${k.shape[1]?'длин.':'корот.'}</span><span>${esc(names[2][k.shape[2]])}</span></small></button>`;}
function phoneLock(c,l,i,d){
 const key=keyBy(c,d.slots[i]);
 return `<button type="button" class="keylock-phone-lock" data-keylock-lock="${i}" aria-label="Замок ${i+1}: ${esc(ruleLabel(l))}. ${key?'Ключ '+esc(key.label):'Пусто'}"><strong>Замок ${i+1}</strong><span class="keylock-rule">${esc(ruleLabel(l))}</span><span class="keylock-phone-slot">${key?`<b>${esc(key.label)}</b>${keyArt(key,'phone-lock-'+i)}`:'<i class="keylock-empty-hole"></i><small>Пусто</small>'}</span></button>`;
}
export function keyLockPhone(s){
 const c=s.challenge,d=stateDraft(s);
 return `<div class="keylock-phone" data-keylock-turn="${esc(d.key)}"><p class="keylock-phone-help">Совместите отметки. Ключ → замок. Нажмите занятый замок без выбора, чтобы убрать ключ.</p><div class="keylock-phone-keys" role="group" aria-label="Пять ключей">${c.keys.map(k=>phoneKey(k,d.slots.indexOf(k.id),d.selected===k.id)).join('')}</div><div class="keylock-phone-locks" role="group" aria-label="Четыре замка">${c.locks.map((l,i)=>phoneLock(c,l,i,d)).join('')}</div><p class="keylock-selection" role="status" aria-live="polite"></p><div class="keylock-phone-actions"><button type="button" class="action secondary" id="keylock-clear">Сначала</button><button type="button" class="action" id="keylock-send">Проверить</button></div><small class="keylock-criterion">60 очков за каждый замок · 4 из 4 — спасение.</small></div>`;
}
export function bindKeyLockPhone(s,{root=document.querySelector('.keylock-phone'),submit=()=>{}}={}){
 if(!root)return null;const c=s.challenge,d=stateDraft(s),keys=root.querySelector('.keylock-phone-keys'),locks=root.querySelector('.keylock-phone-locks'),send=root.querySelector('#keylock-send'),clear=root.querySelector('#keylock-clear'),status=root.querySelector('.keylock-selection');
 let sending=false,drag=null,ignoreClick=false;
 function refresh(){
   persistDraft(d);
   const focused=document.activeElement,focusKey=focused?.dataset?.keylockKey,focusLock=focused?.dataset?.keylockLock;
   keys.innerHTML=c.keys.map(k=>phoneKey(k,d.slots.indexOf(k.id),d.selected===k.id)).join('');
   locks.innerHTML=c.locks.map((l,i)=>phoneLock(c,l,i,d)).join('');
   const used=d.slots.filter(Boolean).length;status.textContent=d.selected?'Выбран ключ '+keyBy(c,d.selected).label+' · нажмите замок':used+' из 4 замков с ключом';send.textContent=used===4?'Проверить 4 замка':'Проверить '+used+' из 4';send.disabled=sending||!used;clear.disabled=sending||!used&&!d.selected;
   if(focusKey!==undefined)keys.querySelector('[data-keylock-key="'+focusKey+'"]')?.focus({preventScroll:true});
   else if(focusLock!==undefined)locks.querySelector('[data-keylock-lock="'+focusLock+'"]')?.focus({preventScroll:true});
 }
 function assign(i){
   if(sending)return;
   if(d.selected){const old=d.slots.indexOf(d.selected),displaced=d.slots[i];if(old>=0&&old!==i)d.slots[old]=displaced;d.slots[i]=d.selected;d.selected=null;}
   else d.slots[i]=null;
   refresh();
 }
 keys.addEventListener('click',e=>{if(ignoreClick){ignoreClick=false;return;}const b=e.target.closest('[data-keylock-key]');if(!b||sending)return;d.selected=d.selected===b.dataset.keylockKey?null:b.dataset.keylockKey;refresh();});
 locks.addEventListener('click',e=>{if(ignoreClick){ignoreClick=false;return;}const b=e.target.closest('[data-keylock-lock]');if(b)assign(Number(b.dataset.keylockLock));});
 // Tap is fully equivalent; optional pointer drag does not rely on desktop HTML drag/drop.
 keys.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-keylock-key]');if(!b||sending||e.button>0)return;drag={id:b.dataset.keylockKey,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};});
 keys.addEventListener('pointermove',e=>{if(!drag||drag.pointer!==e.pointerId)return;if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>10){drag.moved=true;try{keys.setPointerCapture(e.pointerId)}catch{}}if(!drag.moved)return;const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-keylock-lock]');for(const l of locks.children)l.classList.toggle('keylock-drop',l===b);});
 const end=e=>{if(!drag||drag.pointer!==e.pointerId)return;const active=drag;drag=null;try{keys.releasePointerCapture(e.pointerId)}catch{}for(const l of locks.children)l.classList.remove('keylock-drop');if(e.type==='pointercancel'||!active.moved)return;ignoreClick=true;setTimeout(()=>{ignoreClick=false},220);const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-keylock-lock]');if(target){d.selected=active.id;assign(Number(target.dataset.keylockLock));}};
 keys.addEventListener('pointerup',end);keys.addEventListener('pointercancel',end);
 clear.onclick=()=>{if(sending)return;d.slots.fill(null);d.selected=null;refresh();};
 send.onclick=async()=>{if(sending||!d.slots.some(Boolean))return;sending=true;refresh();try{await submit([...d.slots]);}finally{sending=false;if(root.isConnected)refresh();}};
 refresh();return {getDraft:()=>[...d.slots]};
}
