import {setPuppetMood} from './puppet-motion.js';
/* A single uninterrupted winter courtyard. X always depicts the server's
   race distance; depth is a stable physical blocking cue, never a new rule.
   No local answer computation or client-side winner selection. */
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const letters=['А','Б','В','Г','Д','Е','Ж','З'];
const pic=(name,cls,alt='')=>`<img class="${cls}" src="/art/${name}.webp" alt="${esc(alt)}" draggable="false">`;
const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function raceGoal(s){return Math.max(1,finite(s.raceGoal,3+2*finite(s.finalTotal,5)));}
export function racePosition(s,p){
 const goal=raceGoal(s),end=Math.max(0,finite(p.race));
 const delta=s.phase==='finalResult'&&s.result?.entries?.find(e=>e.id===p.id)?.good?2:0;
 const from=Math.max(0,end-delta);
 return {goal,actual:end,drawn:clamp(end,0,goal),from:clamp(from,0,goal),advance:delta};
}
const xFor=(p,goal)=>12+65*clamp(p,0,goal)/goal;
// Preserve depth throughout the entire finale, even for eight identical
// scores. The interleaved arrangement avoids a roster-like visual order.
const depthOrder=[0,5,2,7,4,1,6,3];
export function raceCoordinates(s){
 const players=s.players??[],n=players.length;
 const slots=players.map((p,i)=>({p,i,d:depthOrder[i]??i})).sort((a,b)=>a.d-b.d);
 const first=n>5?25:34,gap=n>1?(92-first)/(n-1):18;
 return players.map((p,i)=>{
  const d=slots.findIndex(x=>x.i===i),pos=racePosition(s,p);
  return {...pos,id:p.id,y:n>1?first+gap*d:63,slot:d,gap,x:xFor(pos.drawn,pos.goal),oldX:xFor(pos.from,pos.goal),midX:xFor(Math.min(pos.drawn,pos.from+1),pos.goal)};
 });
}
function displayName(name){
 const chars=Array.from(String(name??''));
 return chars.length>11?chars.slice(0,4).join('')+'…'+chars.slice(-3).join(''):chars.join('');
}
export function gateFrames(extra=''){
 return `<div class="final-gate-frames ${extra}" aria-hidden="true">${pic('prop-final-gate','gate-frame gate-shut')}${pic('prop-final-gate-half','gate-frame gate-half')}${pic('prop-final-gate-open','gate-frame gate-open')}<span class="gate-lantern-spill"></span></div>`;
}
export function renderRace(s,avatar,{shot=false}={}){
 const positions=raceCoordinates(s),goal=raceGoal(s),n=positions.length,elapsed=Math.max(0,finite(s.serverNow)-finite(s.phaseStarted,s.serverNow));
 const shortNames=s.players.map(p=>displayName(p.name));
 const marked=new Set([0,goal]);for(let i=3;i<goal;i+=3)marked.add(i);
 return `<div class="race road-race shared-race ${s.phase==='finalQuestion'?'road-compact':'road-wide'} ${shot?'race-shot':''} ${n>5?'race-many':''}" aria-label="Общий путь до ворот · ${goal} шагов" style="--race-players:${n};--race-offset:-${elapsed}ms">
  <div class="road-field" data-goal="${goal}">
   <div class="race-storm" aria-hidden="true"></div><div class="race-gust" aria-hidden="true">${[0,1,2].map(i=>pic("race-gust-"+i,"race-gust-"+i)).join("")}</div>
   <div class="race-land-label"><small>РЫБИНСК</small><span>Двор пансионата</span></div>
   <div class="road-finish" aria-hidden="true">${gateFrames()}<span>Ворота</span></div>
   <div class="race-stones" aria-hidden="true">${Array.from({length:goal+1},(_,i)=>`<i class="race-stone ${marked.has(i)?'race-stone-numbered':''} ${i===goal?'race-stone-end':''}" style="--stone-x:${xFor(i,goal)}%">${marked.has(i)?i:''}</i>`).join('')}</div>
   ${positions.map((c,i)=>{
    const p=s.players[i],mood=s.phase==='finalQuestion'?(p.answered?'answered':'thinking'):s.phase==='finalResult'?(c.advance?'happy':'sad'):'calm';
    const live=s.phase==='finalResult',moving=live&&c.advance>0&&c.drawn>c.from;
    const label=shortNames.filter(x=>x===shortNames[i]).length>1?Array.from(shortNames[i]).slice(0,6).join("")+"·"+(i+1):shortNames[i];
    return `<div class="road-lane race-actor-lane" data-player="${esc(p.id)}" style="--lane-y:${c.y}%;--slot-gap:${c.gap}%;--slot-index:${c.slot};--from:${c.oldX}%;--mid:${c.midX}%;--to:${c.x}%;--race-delay:300ms">
     ${Array.from({length:Math.floor(c.drawn)},(_,j)=>`<span class="road-footprint race-print ${j>=c.from&&live?'race-print-new':''}" aria-hidden="true" style="--step-x:${xFor(j+.25,goal)}%;--step-delay:${j>=c.from?300+(j-c.from+1)*230:0}ms"></span>`).join('')}
     <div class="road-marker ${moving?'race-moving':''} ${live?'race-result-marker':''}" data-position="${c.drawn}" data-actual-position="${c.actual}" data-from="${c.from}" data-player="${esc(p.id)}" data-answered="${Boolean(p.answered)}" data-frozen="${p.sparks===0}" aria-label="${esc(p.name)}: ${c.actual} из ${goal} шагов${p.sparks===0?', замёрзший гость':''}">
       <div class="race-body">
        <span class="road-marker-shadow" aria-hidden="true"></span>
        ${live?`<span class="race-pose race-pose-before">${avatar(p,'calm','race-avatar')}</span>${moving?`<span class="race-pose race-pose-step">${avatar(p,'answered','race-avatar')}</span>`:''}<span class="race-pose race-pose-after">${avatar(p,mood,'race-avatar')}</span>`:`<span class="race-pose race-pose-current">${avatar(p,mood,'race-avatar')}</span>`}
        ${live&&c.advance?`<b class="race-gain" aria-hidden="true">+2</b>`:''}
        ${p.sparks===0?'<span class="race-frost-halo" aria-hidden="true"></span>':''}
       </div>
       <div class="race-label" title="${esc(p.name)}"><span class="road-name">${esc(label)}</span><b class="road-distance">${c.actual}/${goal}</b>${s.phase==='finalQuestion'?'<span class="race-ready" aria-hidden="true"></span>':''}</div>
     </div>
    </div>`;
   }).join('')}
  </div>
 </div>`;
}
function paper(body,extra=''){return `<aside class="finale-paper ${extra}">${pic('prop-final-telegram','finale-paper-art')}<div class="finale-paper-content">${body}</div></aside>`;}
function paperQuestion(s,clock,answerCount){
 const q=s.question??{};return paper(`<div class="finale-paper-head"><span>ПОСЛЕДНИЙ ПУТЬ</span><strong>Вопрос ${s.finalRound}${s.automatic?'':' / '+s.finalTotal}</strong></div><h2 class="finale-question ${q.text?.length>105?'finale-long-question':''}">${esc(q.text)}</h2><ol class="finale-options">${(q.options??[]).map((o,i)=>`<li><b>${letters[i]??i+1}</b><span>${esc(o.label??o)}</span></li>`).join('')}</ol><div class="finale-paper-foot">${answerCount(s)}${clock(s)}</div>`,'finale-question-paper');
}
function paperIntro(s,storyCaption,nextHint){
 return paper(`<div class="finale-paper-head"><span>31 ДЕКАБРЯ</span><strong>23:59</strong></div><h1>Последний путь</h1>${storyCaption(s)}<p class="finale-rule"><b>+2 шага</b> за верный ответ. К старту уже учтена фора за очки и тепло.</p><p class="finale-rule">${s.automatic?'До ворот: '+raceGoal(s)+' шагов. Если никто не дошёл, побеждает тот, кто дальше всех.':'Пять вопросов. Побеждает тот, кто дальше всех.'} При равенстве — очки, верные ответы, затем тай-брейк.</p>${nextHint()}`,'finale-intro-paper');
}
function paperResult(s,nextHint){
 const r=s.result??{},good=(r.entries??[]).filter(p=>p.good).length;
 return paper(`<div class="finale-paper-head"><span>ВОПРОС ${s.finalRound}</span><strong>Ответ раскрыт</strong></div><p class="finale-answer-prompt">${esc(r.text??'')}</p><h2 class="finale-answer">${esc(r.correct??'')}</h2>${r.note?`<p class="finale-note">${esc(r.note)}</p>`:''}<div class="finale-move-summary"><b>${good}</b><span>из ${s.players.length} сделали<br>два шага вперёд</span></div>${nextHint()}`,'finale-result-paper');
}
export function renderFinalStage(s,{avatar,clock,answerCount,storyCaption,nextHint}){
 const size=s.phase==='finalQuestion'?(s.question?.text?.length??0)+(s.question?.options??[]).reduce((a,o)=>a+String(o.label??o).length,0):s.phase==='finalResult'?(s.result?.text?.length??0)+(s.result?.correct?.length??0)+(s.result?.note?.length??0):0;
 const dense=size>245;
 const body=s.phase==='finalIntro'?paperIntro(s,storyCaption,nextHint):s.phase==='finalQuestion'?paperQuestion(s,clock,answerCount):paperResult(s,nextHint);
 return `<section class="stage finale-stage ${dense?'finale-dense':''}" style="--race-offset:-${Math.max(0,finite(s.serverNow)-finite(s.phaseStarted,s.serverNow))}ms" data-phase="${s.phase}" aria-label="Финал, общий двор"><div class="finale-stage-content">${renderRace(s,avatar)}${body}</div></section>`;
}
export function renderTieStage(s,{avatar,clock,answerCount,storyCaption,nextHint}){
 const tie=s.tie??{},leaders=s.players.filter(p=>tie.leaders?.includes(p.id));
 const r=s.result??{},entries=r.entries??[];
 let body='';
 if(s.phase==='tieIntro')body=`<div class="finale-paper-head"><span>СЧЁТ СОВПАЛ</span><strong>Последний шанс</strong></div><h1>На пороге</h1>${storyCaption(s)}<p class="finale-rule">Лидеры отвечают числом. Побеждает ближайший к истине.</p><ul class="tie-names">${leaders.map(p=>`<li>${esc(p.name)}</li>`).join('')}</ul>${nextHint()}`;
 else if(s.phase==='tieQuestion')body=`<div class="finale-paper-head"><span>ПОСЛЕДНИЙ ШАНС</span><strong>${tie.attempt} / 3</strong></div><h2 class="finale-question">${esc(tie.prompt)}</h2><p class="finale-rule">Число от <b>${tie.min}</b> до <b>${tie.max}</b></p><div class="finale-paper-foot">${answerCount(s)}${clock(s)}</div>`;
 else body=`<div class="finale-paper-head"><span>ПОСЛЕДНИЙ ШАНС</span><strong>Ответ раскрыт</strong></div><h2 class="finale-answer">${esc(r.correct??'')}</h2><p class="finale-note">${esc(r.note??'')}</p><ul class="tie-values">${entries.map(e=>`<li><span>${esc(e.name)}</span><b>${esc(e.answer??'Нет ответа')}</b></li>`).join('')}</ul>${nextHint()}`;
 return `<section class="stage finale-stage tie-finale" data-phase="${s.phase}" aria-label="Дополнительное испытание"><div class="finale-stage-content">${renderRace({...s,players:s.players.map(p=>({...p,answered:p.answered}))},avatar)}${paper(body,'finale-tie-paper')}</div></section>`;
}
// On the TV the host can submit while other players wait. Their readiness
// updates in place, avoiding a re-render that restarts step/reveal animation.
export function syncRaceReady(s,doc=globalThis.document){
 if(!doc||!['finalQuestion','tieQuestion'].includes(s.phase))return;
 for(const p of s.players){
  const node=Array.from(doc.querySelectorAll('.shared-race .road-marker[data-player]')).find(e=>e.dataset.player===String(p.id));
  if(!node)continue;
  const was=node.dataset.answered==='true';node.dataset.answered=String(Boolean(p.answered));
  if(was===Boolean(p.answered))continue;
  for(const im of node.querySelectorAll('img.race-avatar')){
   const mood=p.answered?'answered':'thinking',id=String(p.avatar).padStart(2,'0');
   im.src='/art/avatar-'+id+'-'+mood+'.webp';setPuppetMood(im,mood);
  }
 }
}
export function renderWinner(s,{avatar,storyCaption}){
 const entries=s.result?.entries??[],winner=entries.find(e=>e.id===s.winner);
 if(!winner)return '<section class="stage winner-scene"><p>Подводим итоги…</p></section>';
 const p=s.players.find(x=>x.id===winner.id)??winner,escapedFrozen=p.sparks===0,released=escapedFrozen?{...p,sparks:1}:p,elapsed=Math.max(0,finite(s.serverNow)-finite(s.phaseStarted,s.serverNow));
 return `<section class="stage winner-scene finale-credits-stage" data-phase="complete" style="--credits-offset:-${elapsed}ms"><div class="finale-credits-layout"><div class="winner-closeup"><div class="winner-title"><small>РЫБИНСК · 1 ЯНВАРЯ</small><h1>На свободе!</h1></div><div class="winner-doll-stage" data-escaped-frozen="${escapedFrozen}"><span class="winner-shadow"></span><span class="winner-pose winner-pose-one">${avatar(p,'calm','final-winner-avatar')}</span><span class="winner-pose winner-pose-two">${avatar(released,'happy','final-winner-avatar')}</span></div><div class="winner-name"><span>Победитель</span><strong>${esc(winner.name)}</strong><small>${winner.race} шагов · ${winner.score} очков</small></div></div><aside class="finale-credits-paper">${pic('prop-final-telegram','finale-paper-art')}<div class="finale-credits-text"><h2>Последняя запись</h2><span class="credits-kicker">Журнал «Метель» · состояние до выхода</span><ol class="finale-cast-credits">${entries.map((e,i)=>{const a=s.players.find(x=>x.id===e.id)??e;return `<li style="--credit-i:${i}" data-rank="${e.rank}" class="${e.id===winner.id?'credit-winner':''}"><b class="credit-rank">${e.rank}.</b>${avatar(a,e.id===winner.id?'happy':'calm','credit-avatar')}<span class="credit-name" title="${esc(e.name)}">${esc(e.name)}</span><span class="credit-score">${e.race} шаг. · ${e.score} оч.</span></li>`;}).join('')}</ol>${storyCaption(s)}<p class="advance-hint">Новая ночь — с телефона ведущего.</p></div></aside></div></section>`;
}
