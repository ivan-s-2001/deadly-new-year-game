import test from 'node:test';
import assert from 'node:assert/strict';
import {SNOWBALL_ROOM,SNOWBALL_VARIANTS,createSnowballChallenge,snowballPublicData,validateSnowballAnswer,resolveSnowballChallenge} from '../src/snowball-room.mjs';
const seed=initial=>{let s=initial>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)};
const make=(n,w)=>Array.from({length:n},(_,i)=>({id:'p'+i,avatar:i+1,name:'Гость '+i,sparks:i<w?3:i%2?0:1,atRisk:i>=w&&i%2===0}));
const data=(n,w,ix=0,random=seed(12))=>{const players=make(n,w);return {players,d:createSnowballChallenge(SNOWBALL_VARIANTS[ix],random,players)}};
test('snowball metadata, 12 deterministic variants with explicit rule differences',()=>{
 assert.equal(SNOWBALL_ROOM.id,'snowball');assert.equal(SNOWBALL_VARIANTS.length,12);
 assert.equal(new Set(SNOWBALL_VARIANTS.map(v=>v.id)).size,12);
 assert.deepEqual(new Set(SNOWBALL_VARIANTS.map(v=>v.bankKinds.length)),new Set([4,5]));
 assert.deepEqual(new Set(SNOWBALL_VARIANTS.map(v=>v.coverStrength)),new Set([1,2]));
 assert.deepEqual(new Set(SNOWBALL_VARIANTS.map(v=>v.maxHit)),new Set([1,2]));
 for(const v of SNOWBALL_VARIANTS){assert.equal(new Set(v.bankKinds).size,v.bankKinds.length);assert.equal(new Set(v.bankKinds).size,v.bankKinds.length)}
});
test('all role populations 2–8, frozen remain eligible to hide and recover',()=>{
 for(let n=2;n<=8;n++)for(let w=0;w<=n;w++){
  const {players,d}=data(n,w);
  const expected=w===0||w===n?0:w;
  assert.equal(d.throwCount,expected);assert.equal(d.hideCount,n-expected);
  for(const p of players){const role=d.roles[p.id];if(p.sparks===0||p.atRisk)assert.equal(role,'hide');else assert.equal(role,expected?'throw':'hide');}
 }
});
test('public data discloses only own role, never wind or hidden decisions even on late reconnect',()=>{
 const {players,d}=data(8,4);
 for(const phase of ['challengeIntro','challenge','challengeResult'])for(const p of players){
  const pub=snowballPublicData(d,phase,p);assert.equal(pub.role,d.roles[p.id]);assert.equal(pub.banks.length,d.banks.length);
  for(const key of ['roles','windOrder','weather','votes','hitOrder','occupants','throwers','fallbackZone','answers','seed'])assert.equal(Object.hasOwn(pub,key),false,key);
  assert.ok(pub.banks.every(b=>Object.keys(b).sort().join(',')==='id,label,prop'));
 }
 assert.equal(Object.hasOwn(snowballPublicData(d,'challenge'),'role'),false);
});
test('role-specific canonical input validation rejects malformed choices and extra fields',()=>{
 const {players,d}=data(4,2);
 assert.deepEqual(validateSnowballAnswer(d,{type:'throw',bank:'b0'},players[0]),{type:'throw',bank:'b0'});
 assert.deepEqual(validateSnowballAnswer(d,{type:'hide',bank:'b1',cover:false},players[2]),{type:'hide',bank:'b1',cover:false});
 for(const v of [{type:'hide',bank:'b0',cover:true},{type:'throw',bank:'b9'},{type:'throw',bank:'b0',force:999},'b0',null])assert.throws(()=>validateSnowballAnswer(d,v,players[0]),{status:400});
 for(const v of [{type:'throw',bank:'b0'},{type:'hide',bank:'b1',cover:'true'},{type:'hide',bank:'b1'},{type:'hide',bank:'b1',cover:true,speed:9}])assert.throws(()=>validateSnowballAnswer(d,v,players[2]),{status:400});
 assert.throws(()=>validateSnowballAnswer(d,{type:'throw',bank:'b0'},'stranger'),{status:400});
});
test('only actual caught hide player gives warm thrower points; cover blocks one hit',()=>{
 const {players,d}=data(4,2);
 const a=new Map([['p0',{type:'throw',bank:'b0'}],['p1',{type:'throw',bank:'b1'}],
 ['p2',{type:'hide',bank:'b0',cover:false}],['p3',{type:'hide',bank:'b0',cover:true}]]);
 // Force explicit known tie order in test only.
 d.windOrder=['b0','b1','b2','b3'];
 const r=resolveSnowballChallenge(d,a,players),p=Object.fromEntries(r.entries.map(e=>[e.id,e]));
 assert.equal(p.p0.points,160);assert.equal(p.p1.points,0);assert.equal(p.p2.points,0);assert.equal(p.p3.points,100);
 assert.deepEqual(r.meta.hitOrder,['b0']);
 assert.equal(r.meta.banks[0].occupants.length,2);
});
test('cover strength, cap and deterministic weather, no response never earns points',()=>{
 for(const strength of [1,2]){
  const ix=strength===1?0:2,{players,d}=data(4,2,ix);const a=new Map([['p0',{type:'throw',bank:'b0'}],['p1',{type:'throw',bank:'b0'}],['p2',{type:'hide',bank:'b0',cover:true}]]);
  const r=resolveSnowballChallenge(d,a,players);assert.equal(r.entries[2].good,strength===2);assert.equal(r.entries[3].points,0);
  assert.equal(r.entries[0].good,strength===1);
 }
 const {players,d}=data(5,5);const first=resolveSnowballChallenge(d,new Map(),players),second=resolveSnowballChallenge(d,new Map(),players);assert.deepEqual(first,second);assert.equal(first.meta.weather,true);assert.equal(first.meta.hitOrder.length,1);assert.ok(first.entries.every(e=>e.points===0&&!e.good));
});
test('randomized role/population/variant simulations: deterministic and no impossible output',()=>{
 let attempts=0;
 for(let n=2;n<=8;n++)for(let w=0;w<=n;w++)for(let i=0;i<12;i++){
  const random=seed(12345+n*100+w*10+i),{players,d}=data(n,w,i,random);
  for(let trial=0;trial<20;trial++){
   const a=new Map();for(const p of players){if(random()<.12)continue;const bank=d.banks[Math.floor(random()*d.banks.length)].id,role=d.roles[p.id];a.set(p.id,role==='hide'?{type:role,bank,cover:random()<.5}:{type:role,bank})}
   const r=resolveSnowballChallenge(d,a,players),reverse=resolveSnowballChallenge(d,new Map([...a].reverse()),players);assert.deepEqual(r,reverse);
   assert.equal(r.entries.length,n);assert.equal(new Set(r.entries.map(e=>e.id)).size,n);assert.ok(r.meta.hitOrder.length>=1&&r.meta.hitOrder.length<=d.maxHit);
   for(const e of r.entries){assert.ok([0,100,140,160,220].includes(e.points));assert.equal(e.good,e.points>0);if(!a.has(e.id))assert.equal(e.points,0);if(d.roles[e.id]==='throw'&&e.good){const zone=r.meta.banks.find(b=>b.throwers.includes(e.id));assert.ok(zone.hit&&zone.occupants.some(o=>!o.good))}}
   attempts++;
  }
 }
 assert.equal(attempts,10080);
});

import {snowballNicknames} from '../public/snowball-ui.js';
test('dense snowball cast retains distinguishing suffixes, even if names have identical start/end',()=>{
 const players=Array.from({length:8},(_,i)=>({name:'Длинное одинаковое имя '+i}));
 const names=snowballNicknames(players);assert.equal(new Set(names).size,8);
 assert.ok(names.every((x,i)=>x.endsWith(String(i))));
 const collisions=snowballNicknames([{name:'Длинное одинаковое имя'},{name:'Длинное одинаковое имя'}]);assert.equal(new Set(collisions).size,2);
});
