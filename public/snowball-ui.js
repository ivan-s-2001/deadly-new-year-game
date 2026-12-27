/* The shared TV is a snow courtyard, not a row of answer buttons. Private
   placement stays on the controller; only lock counts change during play. */
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const allowed=new Set(['drift','bench','crate','fir','sled']);
const pic=(prop,cls='snowbank-prop')=>`<img class="${cls}" src="/art/snowbank-${allowed.has(prop)?prop:'drift'}.webp" alt="" draggable="false">`;
const pl=(s,id)=>s.players?.find(p=>p.id===id);
const snowWord=n=>Number(n)===1?'снежок':'снежка';
// Preserve actual distinguishing suffixes in dense seating; do not reduce
// several people to an identical leading fragment on the television.
export function snowballNicknames(players){
 const names=players.map(p=>String(p.name??'')),shorts=names.map(name=>{const a=Array.from(name);return a.length>22?a.slice(0,12).join('')+'…'+a.slice(-8).join(''):name});
 return shorts.map((label,i)=>shorts.filter(x=>x===label).length>1?Array.from(label).slice(0,10).join('')+'…'+Array.from(label).slice(-5).join('')+'·'+(i+1):label);
}
const activeRole=p=>p?.sparks===0||p?.atRisk?'hide':'throw';
const byRole=(s,c,p)=>c.allHide?'hide':activeRole(p);
// Results have authoritative role snapshots (atRisk has already reset).
const resultRole=(m,id)=>m.roles?.find(x=>x.id===id)?.role??'hide';
const call=(fn,s)=>typeof fn==='function'?fn(s):fn??'';
function bankScene(s,b,avatar,result){
 const occupants=result?b.occupants??[]:[],count=occupants.length;
 const body=occupants.map(o=>{
  const p=pl(s,o.id);if(!p)return '';
  return `<span class="snowbank-occupant ${o.cover?'covered':''} ${o.good?'escaped':'caught'}" title="${esc(p.name)} · ${o.good?'спасён':'попался'}">${avatar(p,'calm','snowbank-mini')}</span>`;
 }).join('');
 const impact=result&&b.hit?`<div class="snowball-impact" aria-hidden="true">${[0,1,2].map(i=>`<img class="snowburst snowburst-${i}" src="/art/snowburst-${i}.webp" alt="">`).join('')}</div>`:'';
 return `<article class="snowbank ${result&&b.hit?'snowbank-hit':''}" data-bank="${esc(b.id)}" style="--bank-i:${Number(b.id.slice(1))||0}"><div class="snowbank-ground"></div><div class="snowbank-model">${pic(b.prop)}${impact}<div class="snowbank-occupants" style="--occupant-cols:${Math.min(4,Math.max(1,count))}">${body}</div></div><b class="snowbank-name">${esc(b.label)}</b>${result?`<span class="snowbank-report">${b.hit?'Снег: '+Number(b.votes):'Тихо'}${count?' · '+count+' г.':''}</span>`:''}</article>`;
}
function actors(s,c,avatar,result){
 const m=s.result?.meta??{},records=new Map((s.result?.entries??[]).map(e=>[e.id,e])),nicks=snowballNicknames(s.players);
 return `<div class="snowball-actors" style="--snow-actors:${s.players.length}">${s.players.map((p,i)=>{
  const role=result?resultRole(m,p.id):byRole(s,c,p),e=records.get(p.id),mood=result?(e?.good?'happy':'sad'):(p.answered?'answered':'calm');
  const label=result?(e?.answer??'Не выбрал'):role==='throw'?'Бросает':p.sparks===0?'Замёрз · прячется':'Прячется';
  return `<article class="snowball-actor ${role==='throw'?'snow-thrower':'snow-hider'}" data-player="${esc(p.id)}"><span class="snow-actor-model">${result?`<span class="snowball-portrait snowball-portrait-before">${avatar({...p,sparks:Math.max(0,p.sparks-(e?.sparkDelta??0))},'calm','snowball-avatar')}</span><span class="snowball-portrait snowball-portrait-after">${avatar(p,mood,'snowball-avatar')}</span>`:avatar(p,mood,'snowball-avatar')}</span><strong class="${nicks[i].length>15?'snow-nick-long':''}" title="${esc(p.name)}">${esc(nicks[i])}</strong><span class="snow-role-label" title="${esc(label)}">${esc(label)}</span>${result?`<b class="snowball-points ${e?.good?'good':'bad'}">${e?.delta>0?'+':''}${Number(e?.delta??0)}</b>`:p.answered?'<i class="snowball-ready" aria-label="Готов"></i>':''}</article>`;
 }).join('')}</div>`;
}
export function snowballTv(s,{avatar,clock,count,nextHint}={}){
 const result=s.phase==='challengeResult',c=s.challenge??{},m=s.result?.meta??{},banks=result?m.banks??[]:c.banks??[];
 if(!banks.length)return '<section class="stage snowball-stage"><h2>Снег укрывает двор…</h2></section>';
 const elapsed=Math.max(0,Number(s.serverNow??0)-Number(s.phaseStarted??0));
 const intro=s.phase==='challengeIntro',heading=result?'Снег улёгся':intro?'Снежный заслон':'Выберите, где спрятаться или куда бросить';
 const windRule=!c.throwCount?'Ветер выберет одно укрытие.':c.maxHit===1?'Снег обрушится на одну зону с наибольшим числом бросков. Ничью решает ветер.':'До двух бросков — одна зона; от трёх — до двух. Ничью решает ветер.';
 const summary=result?s.result?.note??'':intro?'Укрытие выдерживает '+c.coverStrength+' '+snowWord(c.coverStrength)+'. '+windRule:'Укрытие выдерживает '+c.coverStrength+' '+snowWord(c.coverStrength)+' · '+(c.throwCount?'до '+c.maxHit+' зон под снегом':'ветер выберет одну зону');
 return `<section class="stage snowball-stage ${result?'snowball-result':intro?'snowball-intro':'snowball-active'}" data-phase="${esc(s.phase)}" data-room="snowball" style="--snow-offset:-${elapsed}ms;--snow-banks:${banks.length}"><header class="snowball-heading"><small>ДЕРУНОВА · ДВОР КАТКА</small><h2>${esc(heading)}</h2><p>${result?`<span class="snowball-summary-before">Смотрим, кто спрятался.</span><span class="snowball-summary-after">${esc(summary)}</span>`:esc(summary)}</p></header>${result||intro?'':`<aside class="snowball-clock">${call(clock,s)}</aside><aside class="snowball-count">${call(count,s)}</aside>`}<div class="snowball-field" aria-label="Укрытия во дворе">${banks.map(b=>bankScene(s,b,avatar,result)).join('')}</div>${actors(s,c,avatar,result)}${result||intro?`<div class="snowball-next">${call(nextHint,s)}</div>`:''}</section>`;
}
let draft={key:null,bank:null,cover:null};
const keyOf=s=>[s.turn,s.challenge?.variantId,s.challenge?.role,s.me?.id].join('|');
function getDraft(s){const key=keyOf(s);if(key!==draft.key)draft={key,bank:null,cover:null};return draft;}
export function snowballPhone(s){
 const c=s.challenge??{},role=c.role;if(!['hide','throw'].includes(role))return '<p>Подождите, распределяем роли…</p>';
 const d=getDraft(s),can=Boolean(d.bank)&&(role==='throw'||typeof d.cover==='boolean');
 return `<div class="snowball-phone" data-snow-role="${role}" data-snow-key="${esc(d.key)}"><p class="snow-phone-role">${role==='throw'?'Вы в безопасности. Направьте снежок.':'Вы прячетесь от метели.'}</p><p class="snow-phone-rule">${role==='throw'?'160 очков, только если в выбранной зоне действительно кто-то попался. Снег обрушится на '+(c.maxHit===1?'одну зону':'одну зону, а при трёх бросках и более — до двух')+'. Ничью решает ветер.':'Стоять: 220, укрыться: 140. Укрытие выдержит '+Number(c.coverStrength)+' '+snowWord(c.coverStrength)+' и спасёт за 100 очков. Если пробьёт — 0.'}</p>${role==='throw'?'<div class="snowball-drag-row"><button type="button" class="snowball-drag" id="snowball-drag" aria-label="Перетащите снежок в выбранное укрытие"><img src="/art/snowball-drag.webp" alt="" draggable="false"></button><span>Перетащите снежок или нажмите на место. Затем подтвердите.</span></div>':''}<div class="snowbank-phone-grid" role="group" aria-label="Выберите укрытие">${(c.banks??[]).map(b=>`<button type="button" class="snowbank-phone-choice" data-snowbank="${esc(b.id)}" aria-pressed="${d.bank===b.id}">${pic(b.prop,'snowbank-phone-prop')}<span>${esc(b.label)}</span></button>`).join('')}</div>${role==='hide'? `<div class="snowball-cover-choices" role="group" aria-label="Как спрятаться"><button type="button" data-snow-cover="false" aria-pressed="${d.cover===false}"><b>Стоять</b><span>220 · риск</span></button><button type="button" data-snow-cover="true" aria-pressed="${d.cover===true}"><b>Укрыться</b><span>140 · защита</span></button></div>`:''}<p id="snowball-selection" class="snowball-selection" aria-live="polite">${d.bank?'Место выбрано':'Выберите место'}</p><button id="snowball-send" class="action" type="button" ${can?'':'disabled'}>${role==='throw'?'Бросить снежок':'Занять место'}</button></div>`;
}
export function bindSnowballPhone({root=globalThis.document,submit}={}){
 const pane=root?.querySelector('.snowball-phone');if(!pane||typeof submit!=='function'||pane.dataset.bound)return;
 pane.dataset.bound='1';const role=pane.dataset.snowRole,send=pane.querySelector('#snowball-send'),selection=pane.querySelector('#snowball-selection'),choices=[...pane.querySelectorAll('[data-snowbank]')],stances=[...pane.querySelectorAll('[data-snow-cover]')];
 if(draft.key!==pane.dataset.snowKey)draft={key:pane.dataset.snowKey,bank:null,cover:null};
 let busy=false,drag=null;
 function refresh(){
  for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.snowbank===draft.bank));
  for(const b of stances)b.setAttribute('aria-pressed',String((b.dataset.snowCover==='true')===draft.cover));
  const chosen=choices.find(b=>b.dataset.snowbank===draft.bank);
  selection.textContent=chosen?(chosen.innerText.trim()+(role==='hide'?(typeof draft.cover==='boolean'?(draft.cover?' · Укрыться':' · Стоять'):' · выберите позу'):'')):'Выберите место';
  send.disabled=busy||!chosen||(role==='hide'&&typeof draft.cover!=='boolean');
 }
 for(const b of choices)b.addEventListener('click',()=>{draft.bank=b.dataset.snowbank;refresh()});
 for(const b of stances)b.addEventListener('click',()=>{draft.cover=b.dataset.snowCover==='true';refresh()});
 const ball=pane.querySelector('#snowball-drag');
 function hit(ev){return root.elementFromPoint?.(ev.clientX,ev.clientY)?.closest('[data-snowbank]')}
 function clear(){drag=null;ball?.classList.remove('dragging');for(const b of choices)b.classList.remove('drag-target')}
 if(ball){
  ball.addEventListener('pointerdown',ev=>{if(ev.button!==0||busy)return;drag=ev.pointerId;ball.setPointerCapture?.(drag);ball.classList.add('dragging');ev.preventDefault()});
  ball.addEventListener('pointermove',ev=>{if(ev.pointerId!==drag)return;const b=hit(ev);for(const q of choices)q.classList.toggle('drag-target',q===b)});
  ball.addEventListener('pointerup',ev=>{if(ev.pointerId!==drag)return;const b=hit(ev);if(choices.includes(b)){draft.bank=b.dataset.snowbank;refresh()}clear()});
  ball.addEventListener('pointercancel',clear);ball.addEventListener('lostpointercapture',clear);
 }
 send.addEventListener('click',async()=>{if(send.disabled||busy)return;busy=true;refresh();try{await submit({type:role,bank:draft.bank,...(role==='hide'?{cover:draft.cover}:{})})}finally{busy=false;if(pane.isConnected)refresh()}});
 refresh();
}
