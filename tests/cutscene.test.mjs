import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../src/game.mjs';
import {TestBots} from '../src/test-bots.mjs';
import {SHOTS,shotElapsed,shotMeta} from '../public/cutscene.js';
import {rooms} from '../src/content.mjs';
import {locationForRoom,roomBackdrop} from '../public/locations.js';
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
test('кинопланы синхронизируются с сервером и не закрывают выбор комнаты',async()=>{
 const arrival={phase:'transition',phaseStarted:1000,serverNow:1700,transition:shotMeta('arrival','questionIntro')};
 const arrivalHtml=tvScene(arrival);
 for(const key of ['arrival-new','arrival-dark','arrival-snow','arrival-credit','arrival-title'])assert.ok(arrivalHtml.includes(key),key);
 assert.match(arrivalHtml,/scene-story-exterior-new\.webp/);
 assert.match(arrivalHtml,/title-new\.webp/);
 assert.match(arrivalHtml,/--shot-time:4200ms;--shot-offset:-700ms/);
 assert.doesNotMatch(arrivalHtml,/<video|shot-video-arrival/);
 const s={phase:'transition',phaseStarted:1000,serverNow:1700,transition:shotMeta('corridor','challengeIntro',{room:{id:'boxes',name:'Подарки'}})};
 const html=tvScene(s);
 for(const key of ['location-establishing','hall-door-set','hall-door-world','hall-aperture','hall-door-0','hall-door-1','hall-door-2','hall-destination-plate'])assert.ok(html.includes(key),key);
 assert.ok(html.indexOf('location-establishing')<html.indexOf('hall-door-set'));
 assert.ok(html.indexOf('hall-door-set')<html.indexOf('hall-destination-plate'));
 assert.match(html,/clip-path="url\(#hall-aperture\)"/);
 assert.equal((html.match(/matrix3d\(/g)||[]).length,3);
 assert.match(html,/scene-boxes\.webp/);
 assert.match(html,/scene-location-arcades\.webp/);
 assert.match(html,/--shot-time:3800ms;--shot-offset:-700ms/);
 assert.doesNotMatch(html,/shot-video-corridor|<video|shot-portal-close/);
 assert.equal(shotElapsed({...s,serverNow:999999}),3800);
 for(const id of ['scene-story-exterior-new','title-new','scene-corridor-new','prop-corridor-leaf-new',...new Set(rooms.map(r=>locationForRoom(r)?.asset))])await fs.access(new URL('../public/art/'+id+'.webp',import.meta.url));
});
test('17 испытаний имеют 13 реальных опорных мест; незнакомая комната сохраняет обычный вход',()=>{
 const ids=rooms.map(r=>locationForRoom(r)?.id);
 assert.equal(ids.length,17);assert.ok(ids.every(Boolean));assert.equal(new Set(ids).size,13);
 assert.equal(locationForRoom('boxes').id,'arcades');assert.equal(locationForRoom('dial').id,'station');
 assert.equal(locationForRoom('route').id,'volga');assert.equal(locationForRoom('toString'),null);
 const exterior=rooms.filter(r=>roomBackdrop(r)!==r.id).map(r=>r.id).sort();
 assert.deepEqual(exterior,['auction','boxes','route','sequence']);
 assert.equal(roomBackdrop('boxes'),'location-arcades');assert.equal(roomBackdrop('memory'),'memory');
 for(const kind of ['corridor','ready','blackout']){const shot={phase:'transition',phaseStarted:1000,serverNow:1700,transition:shotMeta(kind,'challengeIntro',{room:{id:'boxes',name:'Подарки'}})};const markup=tvScene(shot);assert.match(markup,/background-image:url\('\/art\/scene-location-arcades\.webp'\),url\('\/art\/scene-boxes\.webp'\)/);}
 const s={phase:'transition',phaseStarted:1000,serverNow:1700,transition:shotMeta('corridor','challengeIntro',{room:{id:'quiz',name:'Вопрос'}})};
 const html=tvScene(s);assert.doesNotMatch(html,/location-establishing/);assert.match(html,/hall-door-world/);
});
import {PRACTICALS,practicalMarkup} from '../public/practical-world.js';
test('локальные источники света совпадают с физическими окнами каждой игровой локации',()=>{
 for(const scene of ['train-station-hall','quiz-new','lobby-new','quiz','boxes','memory','risk','order','word','bluff','logic','signal','auction','unique','estimate','sequence','dial','route','receipt','lobby','corridor','final','final-open','final-race','story-table','story-exterior']){
  assert.ok(PRACTICALS[scene]?.lights.length,scene);
  assert.match(practicalMarkup(scene),/practical-lamp/);
  const expectedWindows=PRACTICALS[scene].outdoor?1:(PRACTICALS[scene].windows??[]).length;
  assert.equal((practicalMarkup(scene).match(/class="practical-window/g)||[]).length,expectedWindows,scene);
 }
 assert.equal(practicalMarkup('missing'),'');
});
import {puppetFrame} from '../public/puppet-motion.js';
test('спрайтовые реакции возвращаются в зафиксированную позу и не перескакивают в чужую эмоцию',async()=>{
 for(let id=1;id<=8;id++){
  await fs.access(new URL('../public/art/motion/puppet-'+String(id).padStart(2,'0')+'.webp',import.meta.url));
  for(const [m,row] of [['calm',0],['thinking',1],['answered',2],['happy',3],['sad',4]]){
   assert.deepEqual(puppetFrame(m,0,id),{row,col:0});
   assert.equal(puppetFrame(m,500,id).row,row);
   if(row>=2)assert.deepEqual(puppetFrame(m,99999,id),{row,col:6});
  }
 }
});
import {gestureFrame,OWL_GESTURE} from '../public/puppet-motion.js';
test('жест совы сохраняет первый и последний кадры и не обрезается в тесной ленте',async()=>{
 await fs.access(new URL('../public/art/motion/owl-happy-gesture.webp',import.meta.url));
 assert.equal(gestureFrame('happy',0,true,240,100),0);
 assert.equal(gestureFrame('happy',17*85,true,240,100),18);
 assert.equal(gestureFrame('happy',7*85,true,240,100),9);
 assert.equal(gestureFrame('happy',OWL_GESTURE.frames*85,true,240,100),null);
 assert.equal(gestureFrame('happy',200,true,140,100),null);
 assert.equal(gestureFrame('thinking',200,true,240,100),null);
});
import {FOX_GESTURE} from '../public/puppet-motion.js';
test('жест лиса независим от совы, с точными крайними позами',async()=>{
 await fs.access(new URL('../public/art/motion/fox-happy-gesture.webp',import.meta.url));
 assert.equal(gestureFrame('happy',0,true,120,100,FOX_GESTURE),0);
 assert.equal(gestureFrame('happy',20*85,true,120,100,FOX_GESTURE),20);
 assert.equal(gestureFrame('happy',21*85,true,120,100,FOX_GESTURE),null);
 assert.equal(gestureFrame('happy',200,true,90,100,FOX_GESTURE),null);
});

test('анимация каждой куклы состоит из трёх выразительных кадров',()=>{ for(const mood of ['calm','thinking','answered','happy','sad']) {const poses=new Set(Array.from({length:500},(_,i)=>puppetFrame(mood,i*10,1).col));assert.deepEqual([...poses].sort(),[0,3,6]);} });
import {doorArt} from '../public/game-ui.js';
test('все три двери имеют открытый и закрытый спрайт',async()=>{for(let i=0;i<6;i++)for(const open of [false,true]) await fs.access(new URL('../public/art/'+doorArt(i,open)+'.webp',import.meta.url));});

test('молоток аукциона имеет отдельный трёхкадровый атлас',async()=>{await fs.access(new URL('../public/art/motion/gavel-strike.webp',import.meta.url));});

import {fitStage} from '../public/stage-fit.js';
test('длинный экран вписывается в выделенную сцену, не сокращая обычный',()=>{let stage={clientHeight:696},box={style:{},offsetHeight:716,scrollHeight:716,closest:()=>stage},doc={querySelector:()=>box};fitStage(doc);assert.ok(Number(box.style.zoom)<1);assert.ok(716*Number(box.style.zoom)<=676.01);box.offsetHeight=box.scrollHeight=400;fitStage(doc);assert.equal(box.style.zoom,'1');});
