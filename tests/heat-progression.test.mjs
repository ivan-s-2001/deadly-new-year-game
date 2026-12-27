import {test} from 'node:test';import assert from 'node:assert/strict';
import {HEAT_RULES,newHeatLedger,initialHeat,canEarnShield,newStorm,advanceStorm,stormLoss,stormTrial,stormTrialForRoom,stormRoomIndex,heatOutcome,heatStatus} from '../src/heat-progression.mjs';
const run=(p,more={})=>heatOutcome({...p,...more});
test('верный опасный или безопасный ответ никогда не уменьшает и не восстанавливает тепло живого',()=>{
 for(let sparks=1;sparks<=3;sparks++)for(let level=0;level<=2;level++)for(const atRisk of [true,false]){
  const r=run({sparks,atRisk,good:true,rawPoints:220,storm:{level}});assert.equal(r.sparks,sparks);assert.equal(r.delta,0);
  assert.equal(run({sparks,atRisk:false,good:false,storm:{level}}).sparks,sparks);
 }
});
test('метель начинается после трёх комнат без отсева, а настоящая буря сохраняется до явно объявленного снижения числа тёплых',()=>{
 let st=newStorm();for(let i=0;i<HEAT_RULES.trialAfter;i++)st=advanceStorm(st,8,8);assert.equal(st.level,1);assert.equal(stormLoss(st),2);assert.ok(stormTrial(st));assert.equal(heatStatus(st).trialTarget,4);
 st=advanceStorm(st,8,7);assert.equal(st.level,2);assert.ok(stormTrial(st));assert.equal(stormLoss(st),3);
 st=advanceStorm(st,7,5);assert.ok(stormTrial(st));st=advanceStorm(st,5,4);assert.deepEqual(st,{level:2,stalled:0,trialActive:false,trialStartWarm:null,trialGoal:null});
 assert.equal(heatStatus(st).loss,3);assert.equal(run({sparks:3,atRisk:true,good:false,storm:st}).sparks,0);
 assert.equal(run({sparks:3,atRisk:true,good:true,rawPoints:220,storm:st}).sparks,3);
});
test('буря не назначает неизбежный провал в торгах, а предпочитаемые комнаты берутся только из остатка цикла',()=>{
 let st=newStorm();for(let i=0;i<3;i++)st=advanceStorm(st,5,5);
 assert.ok(stormTrialForRoom(st,'unique'));assert.ok(!stormTrialForRoom(st,'auction'));
 const cycle=[{id:'memory'},{id:'boxes'},{id:'unique'}];assert.equal(stormRoomIndex(cycle,'boxes',st),2);assert.equal(stormRoomIndex(cycle,'word',st),1);assert.equal(stormRoomIndex([{id:'memory'}],'boxes',st),0);assert.equal(cycle.length,3);
});
test('замёрзший возвращается ровно один раз после подлинных успехов, затем остаётся участником без тепла',()=>{
 let p={sparks:0,ledger:newHeatLedger()};
 let bad=run(p,{good:true,rawPoints:0});assert.equal(bad.sparks,0);assert.equal(bad.ledger.reviveProgress,0);
 let r=run(p,{good:true,rawPoints:220});assert.equal(r.sparks,0);assert.equal(r.ledger.reviveProgress,1);
 r=run(r,{good:true,rawPoints:220});assert.equal(r.sparks,1);assert.equal(r.rejoined,true);assert.ok(r.ledger.reviveUsed);
 r=run(r,{atRisk:true,good:false});assert.equal(r.sparks,0);
 for(let i=0;i<8;i++){r=run(r,{good:true,rawPoints:250});assert.equal(r.sparks,0);assert.ok(r.ledger.reviveUsed);}
});
test('единственная редкая варежка спасает один провал и не может появиться снова; пара получает её при старте',()=>{
 assert.equal(initialHeat(2).shield,true);assert.ok(initialHeat(2).ledger.shieldGranted);assert.equal(initialHeat(5).shield,false);assert.equal(canEarnShield('auction'),false);assert.equal(canEarnShield('memory'),true);
 let r=run({sparks:1,atRisk:true,good:true,rawPoints:220,roomId:'auction'});assert.equal(r.shieldEarned,false);
 r=run({sparks:1,atRisk:true,good:true,rawPoints:220,roomId:'memory'});assert.ok(r.shieldEarned&&r.shield);assert.ok(r.ledger.shieldGranted);
 r=run(r,{atRisk:true,good:false,storm:{level:2}});assert.equal(r.sparks,1);assert.ok(r.shieldUsed);assert.equal(r.shield,false);
 r=run(r,{atRisk:true,good:true,rawPoints:220,roomId:'word'});assert.equal(r.shieldEarned,false);
 r=run(r,{atRisk:true,good:false,storm:{level:2}});assert.equal(r.sparks,0);
});
test('идеальная группа может продолжаться бесконечно, никакого скрытого капа или принудительного ущерба',()=>{
 let storm=newStorm(),players=Array.from({length:8},()=>initialHeat(8));
 for(let room=0;room<1000;room++){players=players.map(p=>heatOutcome({...p,atRisk:true,good:true,rawPoints:220,storm}));storm=advanceStorm(storm,8,8);assert.ok(players.every(p=>p.sparks===3));}
 assert.equal(storm.level,2);assert.ok(stormTrial(storm));
});
