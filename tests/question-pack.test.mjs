import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Game} from '../src/game.mjs';
import http from 'node:http';
import {builtinPack,normalizePack,saveQuestionPack,loadQuestionPack,voiceId,nameVoiceId} from '../src/question-pack.mjs';
import {createServer} from '../src/server.mjs';
test('редактор проверяет реальные обычные и финальные вопросы',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ny-questions-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const pack=normalizePack(builtinPack());assert.ok(pack.quiz.length>=12);assert.ok(pack.final.length>=5);
 assert.throws(()=>normalizePack({...pack,quiz:pack.quiz.slice(0,1)}));
 assert.throws(()=>normalizePack({...pack,final:[...pack.final,{...pack.quiz[0],category:'x'}]}),/повторяться/);
 pack.quiz[0].text='Личный вопрос 2027';await saveQuestionPack(dir,pack);const loaded=await loadQuestionPack(dir);assert.equal(loaded.custom,true);assert.equal(loaded.pack.quiz[0].text,'Личный вопрос 2027');
 const s=await createServer({host:'127.0.0.1',port:0,contentDir:dir});t.after(()=>s.close());const base='http://127.0.0.1:'+s.port;
 const response=await fetch(base+'/api/editor/bank');assert.equal(response.status,200);assert.equal((await response.json()).pack.quiz[0].text,'Личный вопрос 2027');
 assert.equal((await fetch(base+'/editor')).status,200);
 const post=(url,body,origin)=>fetch(base+url,{method:'POST',headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{})},body:JSON.stringify(body)});
 assert.equal((await post('/api/editor/save',pack,'https://other.invalid')).status,403);
 assert.equal((await post('/api/editor/save',pack)).status,200);
 const a=s.game.join({name:'Первый'}),b=s.game.join({name:'Второй'});s.game.start(a.token);
 assert.equal((await post('/api/editor/save',pack)).status,409);
 assert.ok(!JSON.stringify(s.game.publicState(b.token)).includes('"correct":'));
});
test('ведущий читает вопрос, время ответа не уменьшается, быстрые игроки не обрывают реплику',()=>{
 let time=1000;const pack=builtinPack(),q=pack.quiz[0],id=voiceId(q.text),url='/art/question-voice/'+id+'.ogg',g=new Game({now:()=>time,questionVoices:new Map([[id,{url,seconds:4}],[nameVoiceId('Саша'),{url:'/art/question-voice/'+nameVoiceId('Саша')+'.ogg'}]])});
 const a=g.join({name:'Саша'}),b=g.join({name:'Второй'});g.start(a.token);g.quizPlan[0]=g.shuffledQuestion(q);g.next(a.token);
 const state=g.publicState();assert.equal(state.question.voice,url);assert.equal(state.readUntil,time+6400);assert.equal(state.deadline,time+41400);assert.ok(state.players[0].nameVoice);
 g.answer(a.token,{turn:g.turn,value:q.correct});g.answer(b.token,{turn:g.turn,value:q.correct});assert.equal(g.phase,'question');time+=6401;g.tick();assert.equal(g.phase,'questionResult');
});
test('даже с локального соединения чужой Host не получит ответы редактора',async t=>{
 const s=await createServer({host:'127.0.0.1',port:0});t.after(()=>s.close());
 const status=await new Promise((ok,fail)=>{http.get({host:'127.0.0.1',port:s.port,path:'/api/editor/bank',headers:{Host:'other.invalid:'+s.port}},r=>{r.resume();ok(r.statusCode);}).on('error',fail);});assert.equal(status,403);
});
test('голос правила голосования не обрывается при мгновенных ответах',()=>{
 let time=0;const g=new Game({now:()=>time,storyVoices:new Map([['rule-bluff-vote',4]])});
 const a=g.join({name:'Первый'}),b=g.join({name:'Второй'});
 g.start(a.token);g.currentChallenge={room:{id:'bluff'},data:{term:'Слово',truth:'Правда',note:'',votes:[],authorship:new Map()}};
 g.answers.set(a.playerId,'Ложь первая');g.answers.set(b.playerId,'Ложь вторая');g.openBluffVote();
 assert.equal(g.readUntil,6400);assert.equal(g.deadline,36400);
 const trueVote=g.currentChallenge.data.trueVote;g.answer(a.token,{turn:g.turn,value:trueVote});g.answer(b.token,{turn:g.turn,value:trueVote});assert.equal(g.phase,'bluffVote');
 time=6401;g.tick();assert.equal(g.phase,'challengeResult');
});
