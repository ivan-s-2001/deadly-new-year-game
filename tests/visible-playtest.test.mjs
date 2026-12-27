import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGarlandChallenge,garlandPublicData,GARLAND_VARIANTS,evaluateGarland} from '../src/garland-room.mjs';
import {createKitchenSort,kitchenSortPublic,KITCHEN_SORT_VARIANTS,resolveKitchenSort} from '../src/kitchen-sort-room.mjs';
import {kitchen,garland,radio,snowball} from '../scripts/visible-playtest.mjs';
import {createSnowballChallenge,snowballPublicData,validateSnowballAnswer} from '../src/snowball-room.mjs';
const rng=(()=>{let n=1234;return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/2**32)})();
test('recording solves 1200 visible garland boards without authored path',()=>{
 for(const v of GARLAND_VARIANTS)for(let i=0;i<100;i++){const d=createGarlandChallenge(v,rng),c=garlandPublicData(d);assert(!('solution' in c));assert(evaluateGarland(d,garland(c)).good);}
});
test('recording classifies 1200 visible kitchen label sets without key',()=>{
 for(const v of KITCHEN_SORT_VARIANTS)for(let i=0;i<100;i++){const d=createKitchenSort(v,rng),c=kitchenSortPublic(d);assert(!('correct' in c));assert(resolveKitchenSort(d,new Map([['p1',kitchen(c)]]),[{id:'p1'}]).entries[0].good);}
});
test('observing all five symbols is required for playback answer',()=>{
 assert.deepEqual(radio(['a','b','c','d','e'],'c'),['b','d']);
 assert.throws(()=>radio(['a',,'c','d','e'],'c'));
 assert.throws(()=>radio(['a','b','c','d','e'],'a'));
});
test('snowball recorder takes only the role provided to each phone',()=>{
 for(let n=2;n<=8;n++)for(let count=0;count<=n;count++){
 const players=Array.from({length:n},(_,i)=>({id:'p'+i,atRisk:i<count,sparks:2}));
 const d=createSnowballChallenge(undefined,rng,players);
 players.forEach((p,i)=>{const c=snowballPublicData(d,'challenge',p),v=snowball(c,i);assert.equal(v.type,c.role);assert.deepEqual(validateSnowballAnswer(d,v,p),v);});
 }
});
