import {RADIO_BROADCAST_MS,RADIO_LEAD_MS,RADIO_INTERVAL_MS,RADIO_DURATION_SECONDS,radioCorrect} from '../src/radio-room-v2.mjs';
import {KITCHEN_SORT_SECONDS,createKitchenSort,KITCHEN_SORT_VARIANTS} from '../src/kitchen-sort-room.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {speechPlan,directedAdvance,BEAT_PAUSE,revealLead} from '../public/director.js';
import {resultBanter,addressedGuest} from '../public/banter.js';
import {Game} from '../src/game.mjs';
import {rooms,ornamentNames,words,estimates,logic,orders,sequences,DYNAMIC_VARIANTS,makeConfiguredChallenge} from '../src/content.mjs';
import {voiceId} from '../src/question-pack.mjs';
import {LINES} from '../public/story-lines.js';
const p=(id,good,sparks=3,other={})=>({id,good,sparks,answer:'ответ',...other});
test('режиссура: конкретный игрок только в его конкретном событии, никакого группового обращения',()=>{
 const players=[{id:'p1',name:'А',nameVoice:'/art/question-voice/n-00000000000000000000.ogg'},{id:'p2',name:'Б'},{id:'p3',name:'В'}];
 const s={phase:'questionResult',round:2,turn:5,players,result:{entries:[p('p1',true),p('p2',false),p('p3',false)]}};
 assert.equal(resultBanter(s),'banter-only-right');
 assert.equal(addressedGuest(s,null,resultBanter(s)).id,'p1');
 assert.deepEqual(speechPlan(s),[players[0].nameVoice,'banter-only-right']);
 const all={...s,result:{entries:players.map(x=>p(x.id,true))}};
 assert.equal(addressedGuest(all,null,resultBanter(all)),null);
 assert.deepEqual(speechPlan(all),['banter-all-safe']);
 const final={...s,phase:'finalResult',finalRound:1};assert.deepEqual(speechPlan(final),['banter-final-right']);assert.deepEqual(speechPlan({...final,finalRound:2}),[]);
 const tie={...s,phase:'tieResult'};assert.deepEqual(speechPlan(tie),['banter-tie-result']);
});
test('очередь: сначала раскрытие и крик, потом выверенная реакция, улика; защита учитывает длительность речи',()=>{
 const s={phase:'challengeResult',round:2,turn:7,phaseStarted:1000,players:[],challenge:{room:{id:'boxes'}},result:{meta:{room:'boxes'},entries:[p('p1',false,0,{sparkDelta:-1}),p('p2',true)]}};
 assert.ok(revealLead(s)>3000);
 const ids=speechPlan(s);assert.equal(ids.length,2);assert.match(ids[0],/freeze/);assert.equal(ids[1],'clue-boxes');
 assert.equal(directedAdvance(s,()=>2),1000+revealLead(s)+4000+BEAT_PAUSE+750);
 const early={phase:'finalIntro',round:3,finalReason:'one',automatic:true};
 assert.deepEqual(speechPlan(early),['rule-final-one','final-revelation','rule-final-race']);
 assert.deepEqual(speechPlan({...early,round:6}),['rule-final-one','rule-final-race']);
});
test('хост не может оборвать реплику переходом, а после паузы может; чтение не отнимает время ответа',()=>{
 let now=1000;const storyVoices=new Map([['prologue',2],['rule-prologue-adaptive',3]]);const g=new Game({now:()=>now,storyVoices});
 const a=g.join({name:'А'}),b=g.join({name:'Б'});g.start(a.token);
 let s=g.publicState(a.token);assert.ok(s.advanceAfter>now+5000);assert.throws(()=>g.next(a.token),/реплики/);
 now=s.advanceAfter-1;assert.throws(()=>g.next(a.token),/реплики/);now=s.advanceAfter;g.next(a.token);assert.equal(g.phase,'question');
});
test('память: шесть исходных украшений, ровно одно исчезло, три отсутствовали с самого начала',()=>{
 const g=new Game({seed:'memory-audit'}),a=g.join({name:'А'});g.join({name:'Б'});g.start(a.token);g.roomPlan[0]=rooms.find(r=>r.id==='memory');
 for(let i=0;i<200;i++){g.newChallenge();const d=g.currentChallenge.data;assert.equal(d.preview.length,6);assert.equal(d.remaining.length,5);assert.ok(d.preview.includes(d.correct));assert.ok(!d.remaining.includes(d.correct));assert.equal(d.choices.filter(x=>d.preview.includes(x)).length,1);assert.equal(new Set(d.choices).size,4);assert.ok(d.choices.every(x=>ornamentNames.includes(x)));g.setPhase('challenge',35);const pub=g.publicState();assert.equal(pub.challenge.preview,undefined);assert.equal(pub.challenge.correct,undefined);assert.equal(pub.challenge.remaining.length,5);}
});
test('каждая подготовленная реплика имеет содержание; задания не повторяются, ответы в диапазонах',()=>{
 assert.ok(Object.values(LINES).every(x=>x.length>3&&x.length<280));
 for(const q of [...logic,...sequences]){assert.ok(q.options[q.correct]);assert.equal(new Set(q.options).size,q.options.length);}
 for(const e of estimates)assert.ok(Number.isInteger(e.target)&&e.min<=e.target&&e.target<=e.max);
 for(const o of orders)assert.equal(new Set(o.items).size,o.items.length);
 for(const w of words)assert.ok(w.accept.includes(w.answer.toLowerCase().replace(/ё/g,'е')));
});
test('озвучка настоящего задания не сокращает игровой таймер и не раскрывает ответ',()=>{
 let now=1000;const voices=new Map(KITCHEN_SORT_VARIANTS.map(v=>{const d=createKitchenSort(v,()=>.5),id=voiceId(d.prompt);return [id,{url:'/art/question-voice/'+id+'.ogg',seconds:4}]}));
 const g=new Game({now:()=>now,questionVoices:voices,seed:'room-voice'}),a=g.join({name:'А'}),b=g.join({name:'Б'});
 g.start(a.token);g.roomPlan[0]=rooms.find(r=>r.id==='order');g.newChallenge();g.setPhase('challengeIntro');g.next(a.token);
 let s=g.publicState();assert.equal(s.phase,'challenge');assert.ok(s.challenge.voice);assert.equal(s.challenge.correct,undefined);assert.equal(s.deadline-s.readUntil,KITCHEN_SORT_SECONDS*1000);
 const d=g.currentChallenge.data;g.answer(a.token,{turn:s.turn,value:d.correct});g.answer(b.token,{turn:s.turn,value:d.correct});assert.equal(g.phase,'challenge');
 now=s.readUntil;g.tick();assert.equal(g.phase,'challengeResult');assert.ok(g.result.entries.every(x=>x.good));
});

test('идеальная викторина пропускает штрафную комнату, но не повторяет пролог и не создаёт вечный цикл',()=>{
 const g=new Game({seed:'safe-repeat'}),a=g.join({name:'А'}),b=g.join({name:'Б'});g.start(a.token);
 const first=g.quizPlan[0].text;g.next(a.token);for(const x of [a,b])g.answer(x.token,{turn:g.turn,value:g.quizPlan[0].correct});
 assert.equal(g.publicState().skipRoom,true);g.next(a.token);assert.equal(g.phase,'questionIntro');assert.equal(g.publicState().retryQuestion,true);assert.notEqual(first,g.quizPlan[0].text);assert.notEqual(speechPlan(g.publicState())[0],'prologue');
 g.next(a.token);for(const x of [a,b])g.answer(x.token,{turn:g.turn,value:g.quizPlan[0].correct});
 assert.equal(g.publicState().skipRoom,false);g.next(a.token);assert.equal(g.phase,'challengeIntro');assert.equal(g.index,0);
});
test('призрак больше не получает бессмысленную угрозу и сохраняет шанс оттаять',()=>{
 const g=new Game({seed:'ghost'}),a=g.join({name:'А'}),b=g.join({name:'Б'});g.start(a.token);g.players[0].sparks=0;g.next(a.token);
 const q=g.quizPlan[0];g.answer(a.token,{turn:g.turn,value:q.options.find(x=>x.id!==q.correct).id});g.answer(b.token,{turn:g.turn,value:q.correct});
 assert.equal(g.players[0].atRisk,false);assert.match(g.result.entries[0].reason,/замёрз/);assert.doesNotMatch(g.result.entries[0].reason,/угрозой/);
});
test('живой комментарий с сервера нельзя оборвать быстрыми ответами остальных',()=>{
 let now=1000;const storyVoices=new Map([['banter-first-1',3],['banter-first-2',3]]);
 const g=new Game({now:()=>now,seed:'aside',storyVoices}),a=g.join({name:'А'}),b=g.join({name:'Б'});g.start(a.token);
 now=g.publicState().advanceAfter;g.next(a.token);now+=3500;
 const q=g.quizPlan[0];g.answer(a.token,{turn:g.turn,value:q.correct});assert.ok(g.aside?.id.startsWith('banter-first'));
 g.answer(b.token,{turn:g.turn,value:q.correct});assert.equal(g.phase,'question');now=g.aside.until-1;g.tick();assert.equal(g.phase,'question');now++;g.tick();assert.equal(g.phase,'questionResult');
});
test('шифры содержат точные наборы букв ответов, а не случайные перестановки с опечатками',()=>{
 const sorted=s=>[...s.toLowerCase().replace(/ё/g,'е')].sort().join('');
 for(const w of words){let cipher=w.clue.match(/[А-ЯЁ]{4,}/u)?.[0];assert.ok(cipher,w.clue);if(w.clue.includes('Лишняя буква'))cipher=cipher.replace('Т','');assert.equal(sorted(cipher),sorted(w.answer),w.clue);}
});
test('фактическая длительность диктора на ТВ управляет переходом, а не только метаданными OGG',()=>{
 let now=1000;const storyVoices=new Map([['prologue',2],['rule-prologue-adaptive',3]]);const g=new Game({now:()=>now,storyVoices});
 const a=g.join({name:'А'});g.join({name:'Б'});g.start(a.token);
 const estimate=g.publicState().advanceAfter,turn=g.turn;
 g.stageVoice({turn,kind:'primary',event:'start'});assert.ok(g.publicState().advanceAfter>estimate);
 now=estimate+1000;assert.throws(()=>g.next(a.token),/реплики/);
 assert.equal(g.stageVoice({turn:turn-1,kind:'primary',event:'done'}).ignored,true);
 g.stageVoice({turn,kind:'primary',event:'done'});assert.equal(g.publicState().advanceAfter,now+750);
 now+=750;g.next(a.token);assert.equal(g.phase,'question');
});
test('фактическое окончание озвученного задания даёт все 35 секунд, а потеря TV ограничена watchdog',()=>{
 let now=1000;const g=new Game({now:()=>now,storyVoices:new Map([['prologue',2]])});
 const a=g.join({name:'А'}),b=g.join({name:'Б'});g.start(a.token);g.startQuestion(false);
 g.readUntil=now+5000;g.deadline=g.readUntil+35000;const turn=g.turn;
 g.stageVoice({turn,kind:'primary',event:'start'});const held=g.readUntil;assert.ok(held>now+5000);const q=g.quizPlan[0];
 g.answer(a.token,{turn,value:q.correct});g.answer(b.token,{turn,value:q.correct});now+=6500;g.tick();assert.equal(g.phase,'question');
 g.stageVoice({turn,kind:'primary',event:'done'});assert.equal(g.readUntil,now+350);assert.equal(g.deadline-g.readUntil,35000);
 now+=350;g.tick();assert.equal(g.phase,'questionResult');
 // Second run: TV disappears after reporting playback; it cannot stall forever.
 g.setPhase('question',35);g.readUntil=now+4000;g.deadline=g.readUntil+35000;
 g.stageVoice({turn:g.turn,kind:'primary',event:'start'});const limit=g.readUntil;assert.ok(limit<now+90001);now=limit+35001;g.tick();assert.equal(g.phase,'questionResult');
});
test('события фактической озвучки нельзя отправить со стороннего сайта или с телефона по LAN',async()=>{
 const {createServer}=await import('../src/server.mjs');const server=await createServer({host:'127.0.0.1',port:0});try{
   const url='http://127.0.0.1:'+server.port+'/api/stage-voice',body=JSON.stringify({turn:0,kind:'primary',event:'start'});
   assert.equal((await fetch(url,{method:'POST',headers:{'content-type':'application/json','origin':'https://example.invalid'},body})).status,403);
   assert.equal((await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body})).status,200);
 }finally{await server.close();}
});

// The timed radio is unlike other rooms: the target must not advance during
// the spoken instruction, including the actual playback extension.
test('радио: все 12 вариантов начинают эфир после фактического чтения, ранний тап не расходует попытку',()=>{
 for(const variant of DYNAMIC_VARIANTS.signal){
  for(const actual of [false,true]){
   let now=1000;const g=new Game({now:()=>now,seed:'radio-voice'}),a=g.join({name:'А'}),b=g.join({name:'Б'});
   g.start(a.token);const room=rooms.find(r=>r.id==='signal'),d=makeConfiguredChallenge('signal',variant,()=>.5,g.players);
   d.kind='radio-v2';d.voiceSeconds=5;g.currentChallenge={room,data:d};g.startChallenge();const turn=g.turn;
   assert.equal(g.signalNow().active,false);assert.equal(g.publicState().deadline-g.readUntil,RADIO_DURATION_SECONDS*1000);
   if(actual){now+=800;g.stageVoice({turn,kind:'primary',event:'start'});now+=9000;assert.equal(g.signalNow().current,null);g.stageVoice({turn,kind:'primary',event:'done'});}
   assert.throws(()=>g.answer(a.token,{turn,value:radioCorrect(d)}),/Попытка не использована/);assert.equal(g.answers.size,0);
   now=g.readUntil+RADIO_LEAD_MS-1;assert.equal(g.signalNow().current,null);
   now++;assert.equal(g.signalNow().current,d.signals[0]);
   now=g.readUntil+RADIO_LEAD_MS+d.signals.indexOf(d.target)*RADIO_INTERVAL_MS+100;assert.equal(g.signalNow().current,d.target);
   assert.throws(()=>g.answer(a.token,{turn,value:radioCorrect(d)}),/Попытка не использована/);
   now=g.readUntil+RADIO_BROADCAST_MS-1;assert.equal(g.signalNow().ready,false);now++;assert.equal(g.signalNow().ready,true);
   for(const p of [a,b])g.answer(p.token,{turn,value:radioCorrect(d)});assert.equal(g.phase,'challengeResult');assert.ok(g.result.entries.every(x=>x.good));
  }
 }
});
