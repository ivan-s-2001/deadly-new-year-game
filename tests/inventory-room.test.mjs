import test from 'node:test';
import assert from 'node:assert/strict';
import {INVENTORY_LEAD_MS,INVENTORY_VARIANTS,createInventoryChallenge,inventoryDuration,inventoryPublicData,validateInventoryAnswer,resolveInventory} from '../src/inventory-room.mjs';
import {Game,seeded} from '../src/game.mjs';
import {inventoryTV,inventoryPhone,inventoryReveal} from '../public/inventory-ui.js';
test('all twelve visual inventory variants count actual streamed objects, and reveal no private target',()=>{
 for(const v of INVENTORY_VARIANTS)for(let seed=0;seed<30;seed++){
  const d=createInventoryChallenge(v,seeded(seed)),seconds=inventoryDuration(d),interval=(seconds*1000-INVENTORY_LEAD_MS)/d.batches.length;
  assert.equal(d.batches.flat().filter(x=>x===d.targetItem).length,d.target);
  const target=d.targetItem;const observed=[];
  for(const ms of [0,INVENTORY_LEAD_MS-.1]){const lead=inventoryPublicData(d,'preview',ms,seconds,true);assert.equal(lead.lead,true);assert.equal(lead.batch,null);assert.equal(lead.batches,undefined);assert.equal(lead.target,undefined);assert.doesNotMatch(inventoryTV(lead,'preview'),/class="inventory-item/);assert.match(inventoryTV(lead,'preview'),/Опись сейчас начнётся/);}
  for(let i=0;i<d.batches.length;i++){const c=inventoryPublicData(d,'preview',INVENTORY_LEAD_MS+interval*i+.1,seconds,true);assert.equal(c.batch.index,i);assert.ok(c.batch.items.length>=1&&c.batch.items.length<=3);assert.equal(c.target,undefined);observed.push(...c.batch.items);assert.match(inventoryTV(c,'preview'),/inventory-item/);}
  const c=inventoryPublicData(d,'preview',0,seconds,false);assert.equal(c.batch,undefined);assert.equal(c.batches,undefined);assert.equal(c.target,undefined);assert.match(inventoryPhone(c,'preview'),/inventory-plus/);assert.doesNotMatch(inventoryPhone(c,'preview'),/inventory-send/);
  const a=inventoryPublicData(d,'challenge',0,seconds,true);assert.equal(a.batch,undefined);assert.equal(a.target,undefined);assert.match(inventoryPhone(a,'challenge'),/inventory-send/);
  assert.equal(observed.filter(x=>x.art===c.targetItem.art).length,d.target);
  const p=Array.from({length:5},(_,i)=>({id:String(i)})),r=resolveInventory(d,new Map(p.slice(0,4).map((x,i)=>[x.id,d.target+i])),p);
  assert.deepEqual(r.entries.map(x=>[x.points,x.good]),[[250,true],[180,true],[80,false],[0,false],[0,false]]);
  assert.equal(r.meta.count,d.target);assert.equal((inventoryReveal(r.meta).match(/inventory-result-item/g)||[]).length,d.target);
  assert.throws(()=>validateInventoryAnswer(d,-1));assert.throws(()=>validateInventoryAnswer(d,1.5));assert.throws(()=>validateInventoryAnswer(d,'2'));assert.equal(validateInventoryAnswer(d,0),0);
 }
});
test('real game preview reveals batch to TV only; transition hides items and correct answer until resolve',()=>{
 let time=1000;const g=new Game({now:()=>time,seed:'inventory',enabledRoomIds:['estimate'],directingTiming:false});const a=g.join({name:'A'}),b=g.join({name:'B'});
 g.setConfig(a.token,{rounds:1});g.start(a.token);g.next(a.token);
 for(const p of [a,b])g.answer(p.token,{turn:g.turn,value:g.quizPlan[0].correct});
 g.next(a.token);g.next(a.token);assert.equal(g.phase,'preview');
 assert.equal(g.publicState().challenge.batch,null);assert.equal(g.publicState(a.token).challenge.lead,true);time+=INVENTORY_LEAD_MS;assert.ok(g.publicState().challenge.batch);assert.equal(g.publicState(a.token).challenge.batch,undefined);assert.equal(g.publicState().challenge.target,undefined);assert.equal(g.publicState().challenge.preview,undefined);
 time=g.deadline+1;g.tick();assert.equal(g.phase,'challenge');assert.equal(g.publicState().challenge.batch,undefined);
 g.answer(a.token,{turn:g.turn,value:g.currentChallenge.data.target});g.answer(b.token,{turn:g.turn,value:g.currentChallenge.data.target+1});
 assert.equal(g.result.meta.kind,'inventory');assert.ok(g.result.entries.every(x=>x.good));assert.equal(g.result.entries[0].delta,250);
});
