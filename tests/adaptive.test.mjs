import {perfectRoomChoice,BROADCAST_WAIT} from './room-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,seeded} from '../src/game.mjs';
import {rooms} from '../src/content.mjs';
import {tvScene,hostControls,phoneScene} from '../public/app.js';
import {adaptivePlan,storyFor} from '../public/story.js';
function setup(n=5){let now=1000;const g=new Game({now:()=>now,seed:'adaptive-test'});const guests=Array.from({length:n},(_,i)=>g.join({name:'Гость '+i})),host=guests[0].token;const wait=()=>{now=g.deadline+2;g.tick()},bump=ms=>{now+=ms;g.tick()};g.start(host);return {g,guests,host,wait,bump};}
function toFinal({g,guests,host,wait},quiz){
 const rounds=[];
 for(let step=0;step<150&&g.phase!=='finalIntro';step++){
  if(g.phase==='question'){const q=g.quizPlan[g.index],turn=g.turn;for(let i=0;i<guests.length&&g.turn===turn;i++)if(quiz(i))g.answer(guests[i].token,{turn,value:q.correct});if(g.turn===turn)wait();}
  else if(g.phase==='challenge'){rounds.push(g.currentChallenge.room.id);wait();}
  else if(['preview','bluffVote'].includes(g.phase))wait();
  else if(['questionIntro','questionResult','challengeIntro','challengeResult'].includes(g.phase))g.next(host);
  else throw Error(g.phase);
 }
 assert.equal(g.phase,'finalIntro');return rounds;
}
test('адаптивная партия по умолчанию: комнаты не повторяются, в интерфейсе нет заданного числа',()=>{
 const {g,host}=setup();assert.equal(g.config.automatic,true);assert.equal(new Set(adaptivePlan(rooms,x=>x).map(r=>r.id)).size,17);
 const s=g.publicState();assert.equal(s.roomPlan.length,1);assert.equal(storyFor(s).follow,'rule-prologue-adaptive');assert.doesNotMatch(tvScene(s),/Комната 1 из 17/);assert.doesNotMatch(phoneScene(g.publicState(host)),/Комната 1 из 17/);
});
test('один сохранил тепло: после третьей комнаты финал, замёрзший может догнать и выиграть',()=>{
 const f=setup(5),{g,host,guests,wait}=f;const rounds=toFinal(f,i=>i===0);assert.equal(rounds.length,3);assert.equal(g.finalReason,'one');assert.equal(g.roomPlan.length,3);assert.equal(g.players[0].sparks,3);assert.equal(g.players[0].race,3);assert.ok(g.players.slice(1).every(p=>p.sparks===0));const ghost=g.players.slice(1).sort((a,b)=>b.race-a.race)[0];const token=guests.find(x=>x.playerId===ghost.id).token;g.next(host);
 while(g.phase!=='complete'){
  if(g.phase==='finalQuestion'){const q=g.finalPlan[g.finalIndex];g.answer(token,{turn:g.turn,value:q.correct});wait();}
  else if(g.phase==='finalResult')g.next(host);else throw Error(g.phase);
 }
 assert.equal(g.winner,ghost.id);assert.ok(g.finalPlan.length<8);assert.ok(ghost.race>=g.raceGoal);assert.equal(g.result.entries.length,5);
});
test('все замёрзли одновременно — финал начинается, никто не исключён',()=>{
 const f=setup(8),{g}=f;assert.equal(toFinal(f,()=>false).length,3);assert.equal(g.finalReason,'none');assert.ok(g.players.every(p=>p.sparks===0));assert.equal(g.publicState().alive,0);assert.equal(storyFor(g.publicState()).id,'rule-final-none');
});
test('все удерживают тепло: после 17 разных комнат партия продолжается',()=>{
 const {g,guests,host,wait,bump}=setup(3),rounds=[];
 while(rounds.length<18){
  if(g.phase==='question'){const q=g.quizPlan[g.index],turn=g.turn;for(const p of guests)g.answer(p.token,{turn,value:q.correct});}
  else if(g.phase==='challenge'){rounds.push(g.currentChallenge.room.id);if(g.currentChallenge.room.id==='signal')bump(BROADCAST_WAIT);const turn=g.turn;for(let i=0;i<guests.length;i++)g.answer(guests[i].token,{turn,value:perfectRoomChoice(g,i)});if(g.turn===turn)wait();}
  else if(g.phase==='bluffVote'){const turn=g.turn;for(const p of guests)g.answer(p.token,{turn,value:g.currentChallenge.data.trueVote});}
  else if(g.phase==='preview')wait();
  else if(['questionIntro','questionResult','challengeIntro','challengeResult'].includes(g.phase))g.next(host);
  else throw Error(g.phase);
 }
 assert.equal(new Set(rounds.slice(0,17)).size,17);assert.notEqual(rounds[16],rounds[17]);
 assert.equal(g.finalReason,null);assert.ok(g.players.every(p=>p.sparks===3));
});
test('явная тестовая длина сохраняет старый режим и настройка доступна только хосту',()=>{
 const g=new Game();const a=g.join({name:'А'}),b=g.join({name:'Б'});assert.match(hostControls(g.publicState(a.token)),/Обычная · до выжившего/);assert.throws(()=>g.setConfig(b.token,{rounds:4}));g.setConfig(a.token,{rounds:4});assert.equal(g.config.automatic,false);g.setConfig(a.token,{automatic:true});assert.equal(g.config.rounds,17);assert.equal(g.config.automatic,true);
});
