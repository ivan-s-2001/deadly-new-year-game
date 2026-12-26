import test from 'node:test';
import assert from 'node:assert/strict';
import {resultBanter,midRoundBanter,BANTER_IDS,banterLine} from '../public/banter.js';
const q=(entries,extra={})=>({phase:'questionResult',turn:5,round:2,players:[],result:{entries,...extra}});
const p=(good,answer='Да',more={})=>({good,answer,...more});
test('короткие реплики привязаны к реальному исходу и не повторяют друг друга',()=>{
 assert.equal(resultBanter(q([p(true),p(true)])),'banter-all-safe');
 assert.match(resultBanter(q([p(false),p(false)])),/allwrong/);
 assert.match(resultBanter(q([p(false,null),p(false,null)])),/timeout/);
 assert.equal(resultBanter(q([p(true),p(false)])),'banter-only-right');
 assert.equal(resultBanter(q([p(true),p(true),p(false)])),'banter-only-wrong');
 assert.match(resultBanter({...q([p(false,'Да',{sparkDelta:-1,sparks:0})]),phase:'challengeResult'}),/freeze/);
 assert.match(resultBanter({...q([p(false)],{meta:{room:'risk',safe:false}}),phase:'challengeResult'}),/risk/);
 assert.equal(new Set(BANTER_IDS).size,BANTER_IDS.length);
 assert.ok(BANTER_IDS.every(id=>banterLine(id).length>3&&banterLine(id).length<120));
});
test('живой комментарий только в подходящий момент и только на обычном вопросе',()=>{
 const s={phase:'question',turn:5,round:1,phaseStarted:0,serverNow:4000,deadline:35000,answered:1,required:5};
 assert.match(midRoundBanter({...s,answered:0},s),/first/);
 assert.equal(midRoundBanter({...s,answered:1},s),null);
 assert.equal(midRoundBanter({...s,answered:0},{...s,phase:'challenge'}),null);
 assert.match(midRoundBanter({...s,answered:0},{...s,answered:0,serverNow:15000}),/wait/);
 assert.equal(midRoundBanter({...s,answered:0},{...s,answered:0,serverNow:28000}),null);
});
test('на озвученном вопросе реакция на первый ответ отсчитывается после чтения',()=>{
 const state={phase:'question',turn:5,round:1,phaseStarted:0,readUntil:10000,deadline:45000,serverNow:12000,answered:1,required:5};
 assert.match(midRoundBanter({...state,answered:0},state),/first/);
 assert.equal(midRoundBanter({...state,answered:0},{...state,serverNow:5000}),null);
});
