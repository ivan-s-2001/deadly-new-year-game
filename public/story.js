import {LINES} from './story-lines.js';
export const ACTS=[{title:'Акт I · Последний рейс',rooms:['memory','boxes','order','word','dial','snowball']},{title:'Акт II · Архив 1979',rooms:['risk','bluff','signal','auction','receipt']},{title:'Акт III · Последняя подпись',rooms:['logic','unique','estimate','sequence','route','garland']}];
export function actLengths(total){const a=Math.ceil(total/3),b=Math.ceil((total-a)/2);return [a,b,total-a-b]}
export function actFor(round,total){const [a,b]=actLengths(total);return round<=a?0:round<=a+b?1:2}
export function storyPlan(rooms,rounds,shuffle){const groups=ACTS.map(act=>shuffle(rooms.filter(r=>act.rooms.includes(r.id))));if(rounds>=rooms.length)return groups.flat();const lengths=actLengths(rounds),chosen=groups.flatMap((g,i)=>g.slice(0,lengths[i]));const remaining=groups.flat().filter(x=>!chosen.includes(x));return [...chosen,...shuffle(remaining).slice(0,Math.max(0,rounds-chosen.length))]}
export function adaptivePlan(rooms,shuffle){
 const groups=ACTS.map(act=>shuffle(rooms.filter(r=>act.rooms.includes(r.id))));
 return [...groups.flatMap(g=>g.slice(0,2)),...shuffle(groups.flatMap(g=>g.slice(2)))];
}
export const EFFECTS={shield:{name:'Варежка',description:'Один раз полностью защищает тепло при провале под угрозой.',asset:'ornament-10',positive:true},boost:{name:'Мандарин',description:'+50 очков за успешное следующее испытание. Затем исчезает.',asset:'ornament-08',positive:true},frost:{name:'Ледышка',description:'−40 из положительных очков следующего испытания. Не ниже нуля.',asset:'prop-frost',positive:false},echo:{name:'Сомнение',description:'Следующий правильный вопрос принесёт на 25 очков меньше. Ответ всё равно верный.',asset:'prop-room-mask',positive:false}};
export const emptyEffects=()=>({shield:false,boost:false,frost:false,echo:false});
export function storyFor(s){const index=s.automatic?((s.round??1)<=2?0:(s.round??1)<=4?1:2):actFor(s.round??1,s.total??12),chapter=s.phase?.startsWith('final')||s.phase?.startsWith('tie')||s.phase==='complete'?'Финал · Ворота':ACTS[index].title;let id=null,follow=null;const room=s.challenge?.room?.id;
 if(s.phase==='questionIntro'){if(s.retryQuestion)id='question-b';else if(s.round===1){id='prologue';follow=s.automatic?'rule-prologue-adaptive':'prologue-rules'}else if(s.round===(s.automatic?3:actLengths(s.total)[0]+1))id='chapter-two';else if(s.round===(s.automatic?5:actLengths(s.total)[0]+actLengths(s.total)[1]+1))id='chapter-three';else id=['question-a','question-b','question-c'][s.round%3]}
 else if(s.phase==='challengeIntro'&&room){id='room-'+room;follow='rule-'+room;}else if(s.phase==='bluffVote')id='rule-bluff-vote';
 else if(s.phase==='challengeResult'&&room){id='clue-'+room;const fallen=s.result?.entries?.filter(x=>x.sparkDelta<0&&x.sparks===0)??[];if(fallen.length)follow=fallen.every(x=>x.reviveUsed)?'freeze-again':'freeze';else if(s.result?.entries?.some(x=>x.sparkDelta>0))follow='thaw'}
 else if(s.phase==='finalIntro'){if(s.automatic){id='rule-final-'+(s.finalReason??'limit');follow='rule-final-race';}else id='final';}else if(s.phase==='tieIntro')id='tie';else if(s.phase==='complete')id='winner';
 return {id:LINES[id]?id:null,follow:LINES[follow]?follow:null,text:LINES[id]??'',chapter};}
