import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as C from '../src/content.mjs';
import {newWords} from '../src/additional-prompts.mjs';
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};}
const players=n=>Array.from({length:n},(_,i)=>({id:'p'+i,score:1000}));
const flatPrompts=()=>[...C.orders.map(x=>x.prompt),...C.words.map(x=>x.clue),...C.bluffs.map(x=>'Что означает «'+x.term+'» в архиве пансионата? Придумайте убедительную ложную версию.'),...C.logic.map(x=>x.text),...C.estimates.map(x=>x.prompt),...C.sequences.map(x=>x.text)];
test('15 rooms, 12 stable uniquely named variants each; public catalog no raw item/correct',()=>{
 const catalog=C.roomCatalog();assert.equal(catalog.length,15);
 const ids=new Set();
 for(const room of catalog){assert.equal(room.variants.length,12);assert.equal(new Set(room.variants.map(x=>x.label)).size,12);for(const v of room.variants){assert.deepEqual(Object.keys(v).sort(),['id','label']);assert.match(v.id,new RegExp('^'+room.id+'-\\d{2}$'));assert.ok(!ids.has(v.id));ids.add(v.id);}}
 assert.equal(ids.size,180);
});
test('all 53 previously recorded narration prompts and hashes unchanged',()=>{
 const old=JSON.parse(readFileSync(new URL('../narration/room-voice-plan.json',import.meta.url))).lines;
 assert.equal(old.length,53);assert.equal(new Set(flatPrompts()).size,72);
 for(const x of old){assert.ok(flatPrompts().includes(x.text));assert.equal(x.id,'q-'+createHash('sha256').update(x.text.trim().normalize('NFC')).digest('hex').slice(0,20));}
});
test('new word scrambles match exact answer letters',()=>{
 const norm=s=>[...s.toLowerCase().replace(/ё/g,'е')].sort().join('');
 for(const word of newWords){const cipher=word.clue.match(/[А-ЯЁ]{3,}/)[0];assert.equal(norm(cipher),norm(word.answer));}
});
test('dynamic configurations have valid public choices and are distinguishable for 2–8 players',()=>{
 for(let n=2;n<=8;n++)for(const [id,variants] of Object.entries(C.DYNAMIC_VARIANTS)){
   const seen=new Set();
   for(const v of variants){const d=C.makeConfiguredChallenge(id,v,rng(1),players(n));assert.equal(d.variantId,v.id);
     if(id==='memory'){assert.equal(d.preview.length,6);assert.equal(new Set(d.preview).size,6);assert.equal(d.remaining.length,5);assert.ok(d.preview.includes(d.correct));assert.equal(d.choices.filter(x=>d.preview.includes(x)).length,1);assert.equal(d.choices.length,4);}
     if(id==='boxes'){assert.equal(d.choices.length,3);assert.ok(d.choices.reduce((s,x)=>s+Math.floor(x.value/120),0)>=n,'все могут спастись при идеальном распределении');}
     if(id==='risk'){assert.ok(d.capacity>n&&d.capacity<3*n);}
     if(id==='signal'){assert.equal(d.signals.length,5);assert.equal(new Set(d.signals).size,5);assert.ok(d.signals.slice(1,-1).includes(d.target));}
     if(id==='auction'){assert.ok(d.prize>200);assert.deepEqual(d.choices,[0,1,2,3,4,5]);}
     if(id==='unique'){assert.ok(d.choices.length>=n&&d.choices.length<=8);assert.equal(new Set(d.choices).size,d.choices.length);}
     delete d.variantId;assert.ok(!seen.has(JSON.stringify(d)));seen.add(JSON.stringify(d));
   }
 }
});
function shortest(d){
 const cells=new Map(d.cells.map(c=>[c.id,c])),seen=new Set(),queue=[[d.start]];
 while(queue.length){const path=queue.shift(),last=cells.get(path.at(-1));if(last.id===d.goal)return path;if(seen.has(last.id))continue;seen.add(last.id);for(const c of d.cells)if(c.type!=='blocked'&&Math.abs(c.row-last.row)+Math.abs(c.col-last.col)===1)queue.push([...path,c.id]);}
}
function receipt(d){
 for(let mask=1;mask<2**d.items.length;mask++){const chosen=d.items.filter((_,i)=>mask&(1<<i));if(chosen.reduce((t,i)=>t+i.value,0)===d.target)return chosen.map(x=>x.id);}
}
test('all 36 extra variants solve, score fairly for 2–8 and no secret in challenge',()=>{
 for(const r of C.EXTRA_ROOMS)for(const v of C.EXTRA_VARIANTS[r.id])for(let n=2;n<=8;n++){
   const ps=players(n),d=C.createExtraChallenge(r.id,v,rng(1),ps),a=C.extraPublicData(d,'challenge');
   assert.equal(a.kind,r.id);assert.ok(!('correct'in a));assert.ok(!('preview'in a));
   let ok,wrong,bad;
   if(r.id==='dial'){ok=d.correct;wrong=ok.replace(/^./,x=>x==='9'?'0':'9');bad=Number(ok);assert.equal(C.extraPublicData(d,'preview').preview.join(''),ok);}
   if(r.id==='route'){ok=shortest(d);assert.ok(ok.length-1<=d.maxSteps);wrong=[d.start];bad=[d.goal];}
   if(r.id==='receipt'){ok=receipt(d);assert.ok(ok.length);wrong=[d.items.find(x=>x.value!==d.target).id];bad=[d.items[0].id,d.items[0].id];}
   assert.throws(()=>C.validateExtraAnswer(d,bad,ps[0]));assert.deepEqual(C.validateExtraAnswer(d,ok,ps[0]),ok);
   const ans=new Map([[ps[0].id,ok],[ps[1].id,wrong]]),result=C.resolveExtraChallenge(d,ans,ps);
   if(r.id==='route'){assert.equal(result.meta.rows,d.rows);assert.equal(result.meta.cols,d.cols);}
   assert.equal(result.entries.length,n);assert.equal(result.entries[0].good,true);assert.ok(result.entries[0].points>0);assert.equal(result.entries[1].good,false);assert.equal(result.entries[1].points,0);if(n>2){assert.equal(result.entries[2].good,false);assert.equal(result.entries[2].points,0);}
 }
});

import {fitGiftValues} from '../src/room-variants.mjs';
test('ценность подарков неизменна для малой компании; невозможные варианты получают минимальную надбавку до начала комнаты',()=>{assert.deepEqual(fitGiftValues([100,220,420],4),[100,220,420]);assert.deepEqual(fitGiftValues([100,220,420],5),[120,220,420]);for(let n=2;n<=8;n++){const initial=[100,220,420],v=fitGiftValues(initial,n);assert.ok(v.reduce((s,x)=>s+Math.floor(x/120),0)>=n);assert.ok(v.every((x,i)=>x>=initial[i]));assert.ok(v.some(x=>Math.floor(x/n)<120));} });
