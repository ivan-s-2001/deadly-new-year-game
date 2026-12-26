import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../src/game.mjs';
import {TestBots} from '../src/test-bots.mjs';
import {SHOTS} from '../public/cutscene.js';
import {tvScene,phoneScene,hostControls} from '../public/app.js';
import {ambientFor,cueFor} from '../public/stage-audio.js';
import fs from 'node:fs/promises';
test('переходы между сценами защищают таймер, ответы и последовательность',()=>{
 let now=1000;const g=new Game({now:()=>now,seed:'cinema',cinematicTransitions:true,enabledRoomIds:['dial']});
 const a=g.join({name:'Первый'}),b=g.join({name:'Второй'}),host=a.token;
 g.setConfig(host,{rounds:1});g.start(host);
 const wait=()=>{now=g.deadline+1;g.tick();};
 const shot=(kind,to)=>{
  const s=g.publicState(a.token);assert.equal(s.phase,'transition');assert.equal(s.transition.kind,kind);assert.equal(s.transition.to,to);assert.equal(s.deadline-s.phaseStarted,SHOTS[kind].seconds*1000);assert.equal(s.question,null);assert.equal(s.challenge,null);assert.equal(s.result,null);assert.equal(s.winner,null);assert.match(tvScene(s),/shot-/);assert.match(phoneScene(s),/Переход/);assert.doesNotMatch(hostControls(s),/data-act="next"/);
  assert.throws(()=>g.answer(b.token,{turn:s.turn,value:1}),{status:409});assert.throws(()=>g.next(host,s.turn),{status:409});now=s.deadline-1;g.tick();assert.equal(g.phase,'transition');wait();assert.equal(g.phase,to);
 };
 shot('arrival','questionIntro');const turn=g.turn;g.next(host,turn);shot('question','question');assert.throws(()=>g.next(host,turn),{status:409});assert.equal(g.deadline-g.phaseStarted,g.seconds.question*1000);
 const q=g.quizPlan[0];for(const p of [a,b])g.answer(p.token,{turn:g.turn,value:q.correct});g.next(host);shot('corridor','challengeIntro');g.next(host);shot('ready','preview');assert.ok(g.publicState().challenge.preview.length>=4);wait();shot('blackout','challenge');assert.equal(g.publicState().challenge.preview,undefined);assert.equal(g.publicState().challenge.correct,undefined);
 for(const p of [a,b])g.answer(p.token,{turn:g.turn,value:g.currentChallenge.data.correct});assert.equal(g.publicState().evidenceCount,1);g.next(host);shot('finale','finalIntro');
});
test('редактор: одна комната, двенадцать вариантов до повтора и только одна улика',()=>{
 let now=1000;const g=new Game({now:()=>now,seed:'one-room',enabledRoomIds:['dial']});const a=g.join({name:'А'}),b=g.join({name:'Б'});g.setConfig(a.token,{rounds:15});g.start(a.token);
 const seen=[];for(let i=0;i<15;i++){g.next(a.token);const q=g.quizPlan[g.index];for(const p of [a,b])g.answer(p.token,{turn:g.turn,value:q.correct});g.next(a.token);assert.equal(g.currentChallenge.room.id,'dial');seen.push(g.currentChallenge.data.variantId);g.next(a.token);now=g.deadline+1;g.tick();for(const p of [a,b])g.answer(p.token,{turn:g.turn,value:g.currentChallenge.data.correct});assert.equal(g.publicState().evidenceCount,1);assert.equal(g.result.newClue,i===0);g.next(a.token);}
 assert.equal(new Set(seen.slice(0,12)).size,12);assert.equal(new Set(seen.slice(12)).size,3);
});
test('каждый кинематографический эффект и все три новые фоновые дорожки существуют',async()=>{
 for(const [kind,shot] of Object.entries(SHOTS)){
  const s={phase:'transition',transition:{kind,room:{id:'dial'}},players:[],turn:2};const prev={turn:1,players:[]};await fs.access(new URL('../public/art/audio/sfx-'+cueFor(prev,s)+'.ogg',import.meta.url));
 }
 for(const id of ['dial','route','receipt'])await fs.access(new URL('../public/art/audio/amb-'+ambientFor({phase:'challenge',challenge:{room:{id}}})+'.ogg',import.meta.url));
});
