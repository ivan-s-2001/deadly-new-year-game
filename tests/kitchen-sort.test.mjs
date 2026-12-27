import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createKitchenSort,kitchenSortPublic,validateKitchenSort,resolveKitchenSort,KITCHEN_SORT_VARIANTS} from '../src/kitchen-sort-room.mjs';
const random=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
test('all 12 situations have 10 unique visible stock items; both rules are sufficient, no key leaks',()=>{
 for(const v of KITCHEN_SORT_VARIANTS)for(let seed=1;seed<=15;seed++){
  const d=createKitchenSort(v,random(seed)),p=kitchenSortPublic(d,'challenge');
  assert.equal(p.items.length,10); assert.equal(new Set(p.items.map(i=>i.art)).size,10);
  assert.deepEqual(p.items.filter(i=>{const n=i.tags.filter((t,j)=>t===p.rules[j]).length;return p.mode==='one'?n===1:p.mode==='either'?n>=1:n===2}).map(i=>i.id),d.correct);
  assert.ok(d.correct.length>=4&&d.correct.length<=6);
  assert.deepEqual(Object.keys(p).sort(),['kind','variantId','label','prompt','rule','mode','rules','items'].sort());
  assert.ok(p.items.every(i=>Object.keys(i).sort().join()==='art,id,label,tags'));
  assert.ok(!JSON.stringify(p).includes('"correct"'));
 }
});
test('selection validation and all combinations, 2/5/8 players, no-answer distinct from all-false',()=>{
 for(const v of KITCHEN_SORT_VARIANTS)for(const n of [2,5,8]){
  const d=createKitchenSort(v,random(n));const players=Array.from({length:n},(_,i)=>({id:'p'+i}));
  assert.deepEqual(validateKitchenSort(d,[]),[]);
  for(const bad of [null,undefined,'',[d.items[0].id,d.items[0].id],['no'],[{}]])assert.throws(()=>validateKitchenSort(d,bad),{status:400});
  const r=resolveKitchenSort(d,new Map([[players[0].id,d.correct]]),players);
  assert.equal(r.entries[0].points,250);assert.equal(r.entries[0].good,true);assert.equal(r.entries[1].points,0);assert.equal(r.entries[1].answer,null);
  for(const selection of [[],d.items.map(x=>x.id)]){
   const r=resolveKitchenSort(d,new Map(players.map(p=>[p.id,selection])),players);
   assert.ok(r.entries.every(x=>!x.good&&x.points>0&&x.points<=150));
  }
  for(let m=0;m<1024;m++){
   const selection=d.items.filter((_,i)=>m&(1<<i)).map(i=>i.id);
   const expected=d.items.filter(i=>d.correct.includes(i.id)===selection.includes(i.id)).length;
   const r=resolveKitchenSort(d,new Map(players.map(p=>[p.id,selection])),players);
   assert.ok(r.entries.every(x=>x.points===expected*25&&x.good===(expected>=8&&selection.some(i=>d.correct.includes(i)))));
  }
 }
});
