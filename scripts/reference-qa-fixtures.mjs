import {train,keylock} from './visible-playtest.mjs';
/* Independent visual fixtures: the same Game class and public state as the
 * production entry point. Controlled clock and deterministic choices. No
 * private solution is added to the browser state. Not a real phone playtest. */
import {Game} from '../src/game.mjs';
import {rooms,quizBank} from '../src/content.mjs';
import {RADIO_LEAD_MS,RADIO_INTERVAL_MS,RADIO_BROADCAST_MS,radioCorrect} from '../src/radio-room-v2.mjs';
import assert from 'node:assert/strict';
import {INVENTORY_LEAD_MS} from '../src/inventory-room.mjs';
const result=[];
const names=['Александр-Длинное-Имя','Наталья Морозова','Серёжа','Полина','Ваня','Дедушка Мороз','Очень Длинный Гость','Гость из Рыбинска'];
const hats=[1,2,3,4,8,0,1,2],details=[5,6,7,0,5,6,7,0];
function game(n,seed) {
 let time=Date.now();
 const g=new Game({now:()=>time,seed:'independent-reference-'+seed,cinematicTransitions:false,directingTiming:false});
 const users=Array.from({length:n},(_,i)=>g.join({name:names[i],avatar:i+1}));
 users.forEach((u,i)=>g.edit(u.token,{hat:hats[i],detail:details[i]}));
 const sample=(id,extra={})=>result.push({id,n,phase:g.phase,room:g.currentChallenge?.room.id??null,state:g.publicState(),phone:g.publicState(users[0].token),...extra});
 function advance(ms){time+=ms;}
 return {g,users,sample,advance,now:()=>time};
}
function question(n){
 const {g,users,sample}=game(n,'quiz');
 sample('lobby');
 g.start(users[0].token);
 g.quizPlan[0]=g.shuffledQuestion([...quizBank].sort((a,b)=>b.text.length-a.text.length)[0]);
 g.setPhase('question',35);g.players[1].sparks=0;g.players[4].sparks=1;sample('quiz-question');
 const q=g.quizPlan[0];g.answer(users[0].token,{turn:g.turn,value:q.correct});sample('quiz-one-answered');
 users.slice(1).forEach((u,i)=>g.answer(u.token,{turn:g.turn,value:i%2?q.correct:q.options.find(x=>x.id!==q.correct).id}));
 sample('quiz-result');
}
function routeSolve(d){
 let queue=[[d.start]];const byId=new Map(d.cells.map(v=>[v.id,v]));
 while(queue.length){const p=queue.shift(),a=byId.get(p.at(-1));if(a.id===d.goal)return p;if(p.length>d.maxSteps)continue;
 for(const b of d.cells)if(b.type!=='blocked'&&!p.includes(b.id)&&Math.abs(a.row-b.row)+Math.abs(a.col-b.col)===1)queue.push([...p,b.id]);}
 throw Error('route has no answer')
}
function receiptSolve(d){
 for(let mask=1;mask<2**d.items.length;mask++){const items=d.items.filter((_,i)=>mask&(1<<i));if(items.reduce((a,b)=>a+b.value,0)===d.target)return items.map(x=>x.id);}throw Error('receipt has no answer');
}
function choice(room,d,p,i){
 const good=i%2===0;
 if(room==='memory')return good?d.correct:d.choices.find(x=>x!==d.correct);
 if(room==='boxes')return d.choices[i%3].id;
 if(room==='risk')return good?1:3;
 if(room==='auction')return i%3;
 if(room==='unique')return d.choices[i===0?0:1+i%(d.choices.length-1)];
 if(room==='order')return good?d.correct:d.items.filter(x=>!d.correct.includes(x.id)).map(x=>x.id);
 if(room==='word')return good?d.correct:'не то слово';
 if(room==='bluff')return 'Версия '+(i%4)+' с очень длинным пояснением для проверки читаемости на большом экране';
 if(room==='estimate')return good?d.target:Math.min(d.max,d.target+1+i);
 if(room==='dial')return good?d.correct:'9'.repeat(d.digits);
 if(room==='route')return good?routeSolve(d):[d.start];
 if(room==='receipt')return good?receiptSolve(d):[d.items[0].id];
 if(room==='signal'){const pair=radioCorrect(d);return good?pair:[...pair].reverse();}
 if(room==='snowball')return d.roles[p.id]==='hide'?{type:'hide',bank:d.banks[i%d.banks.length].id,cover:good}:{type:'throw',bank:d.banks[0].id};
 if(room==='garland')return good?d.solution:d.tiles.map(t=>t.rotation);
 if(room==='logic')return good?keylock(d):keylock(d).map((id,j)=>j<2?id:null);
 if(room==='sequence')return good?train(d):[0,0,null];
 return good?d.correct:d.choices.find(x=>x.id!==d.correct).id;
}
function challenge(n,room){
 let {g,users,sample,advance}=game(n,room.id);
 g.start(users[0].token);g.roomPlan[0]=room;g.players.forEach((p,i)=>{p.sparks=[2,0,1,3,1,2,3,0][i];p.atRisk=p.sparks>0&&i!==0&&i%3!==0;p.score=[1200,1200,980,550,550,180,90,90][i]});g.newChallenge();
 const d=g.currentChallenge.data;
 g.setPhase('challengeIntro');sample(room.id+'-intro');
 g.startChallenge();if(g.phase==='preview'){if(room.id==='estimate'){sample(room.id+'-lead');advance(INVENTORY_LEAD_MS+100);}sample(room.id+'-preview');g.startChallenge(true);}
 if(room.id==='signal'){
  const targetTime=RADIO_LEAD_MS+d.signals.indexOf(d.target)*RADIO_INTERVAL_MS+200;
  advance(targetTime);assert.equal(g.signalNow().current,d.target);assert.equal(g.signalNow().ready,false);sample('signal-active-target');
  advance(RADIO_BROADCAST_MS-targetTime+100);assert.equal(g.signalNow().ready,true);sample('signal-active-ready');
 }
 else sample(room.id+'-active');
 for(let i=0;i<n;i++){
   // Leave one at-risk user unanswered and one frozen user successful to test
   // state-sensitive reaction rather than marking all as the same "death".
   if(i===2)continue;
   if(g.phase!=='challenge')throw Error('unexpected phase '+room.id);
   let v=choice(room.id,d,g.players[i],i);
   if(room.id==='auction'&&v>0&&v===2&&g.players[i].score<40)v=1;
   g.answer(users[i].token,{turn:g.turn,value:v});
 }
 if(room.id==='bluff'){
   g.openBluffVote();sample('bluff-vote');
   for(let i=0;i<n;i++){
    if(i===2)continue;
    const valid=d.votes.filter(v=>!d.authorship.get(v.id).includes(g.players[i].id));
    const v=i%2===0?d.trueVote:valid.find(x=>x.id!==d.trueVote)?.id??d.trueVote;
    g.answer(users[i].token,{turn:g.turn,value:v});
   }
 }
 if(['challenge','bluffVote'].includes(g.phase))g.resolveChallenge();assert.equal(g.phase,'challengeResult');sample(room.id+'-result');
 // Real server transition payload including tally, not hand-crafted scores.
 if(room.id==='boxes') {g.cinematicTransitions=true;g.travel('return','questionIntro',()=>g.setPhase('questionIntro'),{fromRoom:room});sample('room-score');}
}
function final(n){
 const {g,users,sample}=game(n,'final');
 g.start(users[0].token);g.players.forEach((p,i)=>{p.score=(i%3)*400;p.sparks=i%2===0?1:0;});
 // Automatic mode now lazily creates the final plan only at final entry.
 if(!g.finalPlan.length)g.finalPlan=g.takeFinals(Math.min(8,g.finalBank.length)).map(q=>g.shuffledQuestion(q));
 g.prepareFinal();g.setPhase('finalIntro');sample('final-initial');
 g.startQuestion(true);g.players.forEach((p,i)=>p.race=i%3===0?g.raceGoal-2:i%3===1?2:0);sample('final-question-ties');
 const q=g.finalPlan[0];users.forEach((u,i)=>g.answer(u.token,{turn:g.turn,value:i%3===0?q.correct:q.options.find(x=>x.id!==q.correct).id}));sample('final-reveal');
 g.complete(g.players[0].id);sample('complete');
}
function entry(n,room){
 const {g,users,sample}=game(n,'entry-'+room.id);g.start(users[0].token);g.roomPlan[0]=room;g.newChallenge();g.cinematicTransitions=true;
 g.travel('corridor','challengeIntro',()=>g.setPhase('challengeIntro'),{room});
 sample('entry-'+room.id);
}
function bluffDense(){
 const {g,users,sample}=game(8,'bluff-dense');
 g.start(users[0].token);g.roomPlan[0]=rooms.find(r=>r.id==='bluff');g.newChallenge();g.setPhase('challengeIntro');g.startChallenge();
 users.forEach((u,i)=>g.answer(u.token,{turn:g.turn,value:`Версия номер ${i+1}: объяснение настолько длинное, что приходится проверить каждую строку на телевизоре.`.slice(0,100)}));
 if(g.phase==='challenge')g.openBluffVote();sample('bluff-dense-vote');
}
for(const n of [5,8]){question(n);for(const r of rooms){challenge(n,r);entry(n,r);}final(n);}bluffDense();
process.stdout.write(JSON.stringify(result));
