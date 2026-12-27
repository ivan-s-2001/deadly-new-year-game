import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {rybinskWinterQuiz as quiz,rybinskWinterFinals as localFinals} from '../src/rybinsk-winter-questions.mjs';
import {quizBank,finals} from '../src/content.mjs';import {normalizePack,voiceId,fullVoiceId} from '../src/question-pack.mjs';import {Game} from '../src/game.mjs';
const norm=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const plan=JSON.parse(fs.readFileSync(new URL('../narration/rybinsk-winter-voice-plan.json',import.meta.url),'utf8'));
test('original local bank: exact format, readable bounds, no duplicate prompt/option/answer; balanced author positions',()=>{
 assert.equal(quiz.length,16);assert.equal(localFinals.length,6);assert.equal(quiz.filter(q=>q.difficulty==='easy').length,8);
 const originals=new Set([...quizBank,...finals].filter(q=>q.local!=='rybinsk').map(q=>norm(q.text))),seen=new Set();
 for(const q of [...quiz,...localFinals]){assert.ok(q.curated&&q.seasonal&&q.local==='rybinsk');assert.ok(q.text.length>=30&&q.text.length<=150,q.text);assert.equal(q.options.length,4);assert.equal(new Set(q.options.map(norm)).size,4);assert.ok(q.options.every(o=>o.length<=38));assert.ok(q.correct>=0&&q.correct<=3);assert.ok(q.note.length<200);assert.match(q.source,/^https:\/\//);assert.ok(q.source.length<300);assert.ok(!originals.has(norm(q.text)),q.text);assert.ok(!seen.has(norm(q.text)),q.text);seen.add(norm(q.text));}
 assert.deepEqual([0,1,2,3].map(i=>quiz.filter(q=>q.correct===i).length),[4,4,4,4]);assert.deepEqual([0,1,2,3].map(i=>localFinals.filter(q=>q.correct===i).length),[2,2,1,1]);
 assert.ok(localFinals.every(q=>q.category==='Рыбинск'));
 const normalized=normalizePack({version:1,quiz:quizBank,final:finals});assert.equal(normalized.quiz.length,quizBank.length);assert.equal(normalized.final.length,finals.length);assert.equal(quizBank.filter(q=>q.local==='rybinsk').length,16);assert.equal(finals.filter(q=>q.local==='rybinsk').length,6);
});
test('voice plan keys exact; normal question-only clips preserve answer shuffle, optional full clips preserve spoken order',()=>{
 const entries=[...quiz,...localFinals];assert.equal(plan.lines.length,entries.length);assert.equal(plan.fullLines.length,entries.length);assert.equal(new Set([...plan.lines,...plan.fullLines].map(x=>x.id)).size,entries.length*2);
 const existingVoicePlan=JSON.parse(fs.readFileSync(new URL('../narration/question-voice-plan.json',import.meta.url),'utf8'));const oldIds=new Set(existingVoicePlan.lines.map(x=>x.id));
 const g=new Game({seed:'local-voice'});g.rng=()=>.4;
 for(const [i,q] of entries.entries()){assert.equal(plan.lines[i].canonicalText,q.text);assert.equal(plan.lines[i].id,voiceId(q.text));assert.equal(plan.fullLines[i].id,fullVoiceId(q.text,q.options));assert.ok(!oldIds.has(plan.lines[i].id)&&!oldIds.has(plan.fullLines[i].id));g.questionVoices.set(plan.lines[i].id,{url:'/local.ogg',seconds:3});const shuffled=g.shuffledQuestion(q);assert.ok(shuffled.options.some(o=>o.id===q.correct&&o.label===q.options[q.correct]));assert.equal(shuffled.voice,'/local.ogg');g.questionVoices.set(plan.fullLines[i].id,{url:'/full.ogg',seconds:5});const ordered=g.shuffledQuestion(q);assert.equal(ordered.voice,'/full.ogg');assert.deepEqual(ordered.options.map(x=>x.label),q.options);}
});
test('fifth final category guarantees one local question in fixed 5-question final',()=>{
 const combined=finals;assert.equal(new Set(combined.map(x=>x.category)).size,5);const counts=Array(6).fill(0);let qTotal=0;
 for(let i=0;i<100;i++){const g=new Game({seed:`ryb-quiz-${i}`,questions:quizBank,finalQuestions:combined});const host=g.join({name:'Гость'});g.join({name:'Друг'});g.setConfig(host.token,{rounds:17});g.start(host.token);assert.equal(g.finalPlan.filter(q=>localFinals.some(x=>x.text===q.text)).length,1);const local=g.finalPlan.find(q=>localFinals.some(x=>x.text===q.text));counts[localFinals.findIndex(q=>q.text===local.text)]++;qTotal+=g.quizPlan.filter(q=>quiz.some(x=>x.text===q.text)).length;}
 assert.ok(counts.every(n=>n>0));console.log('Current unmodified Game: average local ordinary count in 17 rounds:',qTotal/100,'final coverage',counts);
});
