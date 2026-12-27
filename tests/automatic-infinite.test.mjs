import {perfectRoomChoice,BROADCAST_WAIT} from './room-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../src/game.mjs';
import {quizBank,ROOM_VARIANTS} from '../src/content.mjs';
import {voiceId} from '../src/question-pack.mjs';
import {storyFor} from '../public/story.js';
import {hostControls,phoneScene,tvScene} from '../public/app.js';

const advancePhases=new Set(['questionIntro','questionResult','challengeIntro','challengeResult','finalIntro','finalResult','tieIntro','tieResult']);
function fixture(n,options={}){
 let time=1000;
 const g=new Game({now:()=>time,seed:'unlimited-'+n,seconds:{question:3,challenge:3,bluffVote:3,preview:1,finalQuestion:2},...options});
 const guests=Array.from({length:n},(_,i)=>g.join({name:'Длинное имя '+(i+1),avatar:i+1})),host=guests[0].token;
 const advance=()=>{assert.ok(g.deadline!=null,'нет серверного дедлайна '+g.phase);time=g.deadline+1;g.tick();};
 const bump=(ms)=>{time+=ms;g.tick();};
 g.start(host);
 return {g,guests,host,advance,bump};
}
function playWarmRound(f,questions,rooms,intros,variants){
 const {g,guests,host,advance,bump}=f;
 let completed=false;
 for(let guard=0;guard<25&&!completed;guard++){
  const s=g.publicState(),turn=s.turn;
  assert.equal(s.finalReason,null);assert.equal(s.alive,guests.length);
  assert.equal(s.round,g.index+1);
  assert.equal(g.roomPlan.length,g.index+1);
  assert.equal(g.quizPlan.length,g.index+1);
  assert.equal(g.finalPlan.length,0);
  assert.equal(s.roomPlan.length,g.index+1);
  assert.ok(s.roomPlan.every(r=>g.roomPlan.some(x=>x.id===r.id)));
  assert.doesNotMatch(hostControls(g.publicState(host)),/В финал →/);
  if(s.phase==='questionIntro'){
   const intro=storyFor(s).id;
   if(['prologue','chapter-two','chapter-three'].includes(intro))intros.push(intro);
   assert.doesNotMatch(tvScene(s),/Комната \d+ из \d+/);
  }
  if(s.phase==='question'){
   const q=g.quizPlan[g.index];
   assert.ok(q&&q.options.length>=2);
   assert.equal(s.question.correct,undefined);
   assert.equal(s.result,null);
   assert.notEqual(q.text,questions.at(-1),'немедленный повтор вопроса');
   questions.push(q.text);
   for(const p of guests)g.answer(p.token,{turn,value:q.correct});
   assert.equal(g.phase,'questionResult');
   // Rejected late answer cannot mutate the next retry or its tally.
   assert.throws(()=>g.answer(guests[0].token,{turn,value:q.correct}),/раунд уже закончился/);
  }else if(s.phase==='challenge'){
   const d=s.challenge,r=d.room.id;
   if(rooms.length&&g.enabledRoomIds.length>1)assert.notEqual(r,rooms.at(-1),'немедленный повтор комнаты');
   rooms.push(r);
   const v=variants.get(r)??[];v.push(d.variantId);variants.set(r,v);
   assert.equal(s.result,null);
   assert.equal(s.challenge.correct,undefined);
   // During storm, all must actually clear the room. Cooperative solutions verify feasibility.
   if(r==='signal')bump(BROADCAST_WAIT);
   for(let i=0;i<guests.length;i++)g.answer(guests[i].token,{turn,value:perfectRoomChoice(g,i)});
   if(g.turn===turn)advance();
  }else if(s.phase==='bluffVote'){for(const p of guests)g.answer(p.token,{turn,value:g.currentChallenge.data.trueVote});if(g.turn===turn)advance();}
  else if(['preview','transition'].includes(s.phase))advance();
  else if(advancePhases.has(s.phase)){
   completed=s.phase==='challengeResult';g.next(host);
  }else throw Error(s.phase);
 }
 assert.ok(completed,'раунд не завершился');
 assert.equal(g.players.filter(p=>p.sparks>0).length,guests.length);
 assert.ok(g.phase==='questionIntro'||g.phase==='transition');
}
function finish(f,{allFrozen=false}={}){
 const {g,guests,host,advance,bump}=f;
 for(let guard=0;guard<80&&g.phase!=='complete';guard++){
  const s=g.publicState(),turn=s.turn;
  if(s.phase==='question'){
   if(!allFrozen)g.answer(guests[0].token,{turn,value:g.quizPlan[g.index].correct});
   advance();
  }else if(s.phase==='finalQuestion'){
   // A formerly frozen guest answers correctly; all others time out.
   g.answer(guests.at(-1).token,{turn,value:g.finalPlan[g.finalIndex].correct});
   advance();
  }else if(s.phase==='challenge'&&!allFrozen){if(s.challenge.room.id==='signal')bump(BROADCAST_WAIT);g.answer(guests[0].token,{turn,value:perfectRoomChoice(g,0)});advance();}
  else if(s.phase==='bluffVote'&&!allFrozen){g.answer(guests[0].token,{turn,value:g.currentChallenge.data.trueVote});advance();}
  else if(s.phase==='tieQuestion'||s.phase==='challenge'||s.phase==='bluffVote'||s.phase==='preview'||s.phase==='transition')advance();
  else if(advancePhases.has(s.phase))g.next(host);
  else throw Error(s.phase);
 }
 assert.equal(g.phase,'complete');
 assert.equal(g.finalReason,allFrozen?'none':'one');
 assert.equal(g.result.entries.length,guests.length);
 assert.equal(g.result.entries.filter(x=>x.rank===1).length,1);
 assert.equal(g.result.entries[0].id,g.winner);
 assert.equal(g.winner,guests.at(-1).playerId,'замёрзший гость может догнать и победить');
}
for(const n of [2,5,8])test('автоматическая партия '+n+' гостей: 65 раундов без числа комнат, потом финал и повтор',()=>{
 const f=fixture(n,{questions:quizBank.slice(0,12),cinematicTransitions:n===8}),{g,guests,host,advance}=f;
 const questions=[],rooms=[],intros=[],variants=new Map();
 for(let i=0;i<65;i++)playWarmRound(f,questions,rooms,intros,variants);
 assert.equal(rooms.length,65);
 assert.ok(questions.length>=65&&questions.length<=130,'шторм меняет число дополнительных вопросов');assert.ok(questions.length<130,'буря убирает повторный вопрос');
 for(let i=0;i+17<=rooms.length;i+=17)assert.equal(new Set(rooms.slice(i,i+17)).size,17);
 for(let i=0;i+12<=questions.length;i+=12)assert.equal(new Set(questions.slice(i,i+12)).size,12,'банк проходит полный круг до повторов');
 assert.deepEqual(intros,['prologue','chapter-two','chapter-three']);
 assert.equal(g.finalReason,null);assert.equal(g.finalPlan.length,0);
 finish(f,{allFrozen:n===8});
 const ids=guests.map(p=>p.playerId),lastQ=g.lastAutomaticQuestion,lastRoom=g.lastRoom;
 g.reset(host);g.start(host);
 assert.deepEqual(g.players.map(p=>p.id),ids);
 assert.equal(g.roomPlan.length,1);assert.equal(g.quizPlan.length,1);
 assert.notEqual(g.quizPlan[0].text,lastQ);assert.notEqual(g.roomPlan[0].id,lastRoom);
 assert.equal(g.finalPlan.length,0);assert.equal(g.winner,null);
 assert.ok(g.players.every(p=>p.sparks===3&&p.score===0&&p.race===0));
});

test('единственная разрешённая комната: 26 раундов, каждый цикл вариантов без повтора на шве',()=>{
 const f=fixture(5,{enabledRoomIds:['dial'],questions:quizBank.slice(0,12)}),{g}=f;
 const questions=[],rooms=[],intros=[],variants=new Map();
 for(let i=0;i<26;i++)playWarmRound(f,questions,rooms,intros,variants);
 assert.ok(rooms.every(r=>r==='dial'));
 const v=variants.get('dial'),n=ROOM_VARIANTS.dial.length;
 for(let i=0;i+1<v.length;i++)assert.notEqual(v[i],v[i+1]);
 for(let i=0;i+n<=v.length;i+=n)assert.equal(new Set(v.slice(i,i+n)).size,n);
 assert.equal(g.finalReason,null);
});

test('один вариант вопроса прямого API, таймаут и отклонение устаревшего ответа',()=>{
 const f=fixture(2,{questions:[quizBank[0]]}),{g,guests,host,advance}=f;
 g.next(host);const old=g.turn;
 g.answer(guests[0].token,{turn:old,value:g.quizPlan[0].correct});
 advance();
 assert.equal(g.phase,'questionResult');
 assert.equal(g.skipRoom,false);
 assert.equal(g.result.entries.find(p=>p.id===guests[1].playerId).answer,null);
 g.next(host);assert.equal(g.phase,'challengeIntro');
 assert.throws(()=>g.answer(guests[1].token,{turn:old,value:g.quizPlan[0].correct}),/раунд уже закончился/);
});

test('fixed 17-room mode remains complete and host label distinguishes both modes',()=>{
 const {g,host,guests,advance}=fixture(2);
 g.setPhase('lobby');g.setConfig(host,{rounds:17});g.start(host);
 assert.equal(g.roomPlan.length,17);assert.equal(g.finalPlan.length,5);
 const seen=[];
 for(let guard=0;guard<140&&g.phase!=='complete';guard++){
  const s=g.publicState(host),turn=s.turn;
  if(s.phase==='question'){for(const p of guests)g.answer(p.token,{turn,value:g.quizPlan[g.index].correct});}
  else if(s.phase==='challenge'){seen.push(s.challenge.room.id);advance();}
  else if(['preview','bluffVote','finalQuestion','tieQuestion'].includes(s.phase))advance();
  else if(advancePhases.has(s.phase)){
   if(s.phase==='challengeResult')assert.equal(/В финал →/.test(hostControls(s)),s.round===17);
   g.next(host);
  }else throw Error(s.phase);
 }
 assert.equal(g.phase,'complete');assert.equal(g.finalReason,'limit');assert.equal(new Set(seen).size,17);
 assert.equal(g.result.entries.filter(p=>p.rank===1).length,1);
});

test('новый раунд после 17 сохраняет серверную блокировку ответа до конца чтения',()=>{
 const bank=quizBank.slice(0,12),voice=new Map(bank.map(q=>[voiceId(q.text),{url:'/art/question-voice/'+voiceId(q.text)+'.ogg',seconds:2}]));
 const f=fixture(2,{questions:bank,questionVoices:voice}),{g,guests,host,advance,bump}=f;
 const completed=[];
 // Prefer deadline passage while everyone remains safe on the question.
 while(completed.length<18){
  const turn=g.turn;
  if(g.phase==='question'){
   for(const p of guests)g.answer(p.token,{turn,value:g.quizPlan[g.index].correct});
   assert.equal(g.phase,'question','все ответы не отменяют чтение');
   assert.equal(g.publicState().result,null);
   advance();
  }else if(g.phase==='challenge'){completed.push(g.currentChallenge.room.id);if(g.currentChallenge.room.id==='signal')bump(BROADCAST_WAIT);for(let i=0;i<guests.length;i++)g.answer(guests[i].token,{turn,value:perfectRoomChoice(g,i)});if(g.turn===turn)advance();}
  else if(g.phase==='bluffVote'){for(const p of guests)g.answer(p.token,{turn,value:g.currentChallenge.data.trueVote});if(g.turn===turn)advance();}
  else if(g.phase==='preview')advance();
  else if(advancePhases.has(g.phase))g.next(host);
  else throw Error(g.phase);
 }
 assert.equal(g.finalReason,null);assert.equal(g.index,17);
});
