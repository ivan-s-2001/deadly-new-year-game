import test from 'node:test';
import assert from 'node:assert/strict';
import {KEYLOCK_ROOM,KEYLOCK_VARIANTS,createKeyLock,keyLockPublic,keyFits,validateKeyLockAnswer,evaluateKeyLock,resolveKeyLock,solveKeyLock} from '../src/keylock-room.mjs';
let n=301979;const rng=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/2**32);
function solutions(c){const found=[];function dfs(i,a,used){if(i===4){found.push(a);return;}for(const k of c.keys)if(!used.has(k.id)&&keyFits(k,c.locks[i]))dfs(i+1,[...a,k.id],new Set([...used,k.id]));}dfs(0,[],new Set());return found;}
test('twelve distinct deduction graphs each have one complete public assignment, real ambiguity and plausible decoy',()=>{
 assert.equal(KEYLOCK_VARIANTS.length,12);const graphPatterns=new Set();
 const perms=a=>!a.length?[[]]:a.flatMap((x,i)=>perms(a.filter((_,j)=>i!==j)).map(p=>[x,...p]));
 for(const v of KEYLOCK_VARIANTS)for(let i=0;i<100;i++){
   const d=createKeyLock(v,rng),c=keyLockPublic(d),sol=solutions(c);
   assert.equal(sol.length,1,v.id);assert.equal(c.keys.length,5);assert.equal(c.locks.length,4);assert(!('correct' in c)&&!('solution' in c));
   const degree=c.locks.map(l=>c.keys.filter(k=>keyFits(k,l)).length);
   assert(degree.filter(x=>x>1).length>=2&&degree.includes(1),v.id);
   const remaining=[...c.locks],used=new Set();while(remaining.length){const forced=remaining.find(l=>c.keys.filter(k=>!used.has(k.id)&&keyFits(k,l)).length===1);assert(forced,'deduction requires a guess '+v.id);used.add(c.keys.find(k=>!used.has(k.id)&&keyFits(k,forced)).id);remaining.splice(remaining.indexOf(forced),1);}
   const spare=c.keys.find(k=>!sol[0].includes(k.id));assert(c.locks.filter(l=>l.rules.some(([f,a])=>spare.shape[f]===a)).length>=2);
   assert.equal(evaluateKeyLock(d,sol[0]).points,240);assert.deepEqual(solveKeyLock(d),sol[0]);
   if(i===0){const mat=c.locks.map(l=>sol[0].map(id=>Number(keyFits(c.keys.find(k=>k.id===id),l))));graphPatterns.add(perms([0,1,2,3]).map(p=>p.flatMap(a=>p.map(b=>mat[a][b])).join('')).sort()[0]);}
 }
 assert.equal(graphPatterns.size,12);
});
test('all legal partial assignments score only real matched locks and never double-use a key',()=>{
 const d=createKeyLock(KEYLOCK_VARIANTS[0],rng),sol=solutions(d)[0],partial=[sol[0],sol[1],null,null];
 assert.deepEqual(validateKeyLockAnswer(d,partial),partial);assert.equal(evaluateKeyLock(d,partial).points,120);assert.equal(evaluateKeyLock(d,partial).good,false);
 for(const bad of [null,[],[sol[0],sol[0],null,null],['fake',null,null,null],[sol[0],undefined,null,null],[sol[0],,null,null],{slots:sol}])assert.throws(()=>validateKeyLockAnswer(d,bad));
 // Exhaustive assignments for all variants; injective combinations incl null.
 for(const v of KEYLOCK_VARIANTS){const c=createKeyLock(v,rng);function walk(a){if(a.length===4){const e=evaluateKeyLock(c,a),expected=a.reduce((n,id,i)=>n+Number(keyFits(c.keys.find(k=>k.id===id),c.locks[i])),0);assert.equal(e.points,expected*60);assert.equal(e.good,expected===4);return;}for(const k of [null,...c.keys.map(x=>x.id)])if(k===null||!a.includes(k))walk([...a,k]);}walk([]);}
});
test('2–8 guests score independently, actual best witness, stable tie, frozen not penalized, no-answer not invented',()=>{
 for(let n=2;n<=8;n++)for(const v of KEYLOCK_VARIANTS){const d=createKeyLock(v,rng),sol=solutions(d)[0],p=Array.from({length:n},(_,i)=>({id:'p'+i,sparks:i%3===0?0:3,atRisk:i%2===0}));
 const map=new Map(p.slice(0,-1).map((x,i)=>[x.id,sol.map((k,j)=>j<i%4?k:null)]));const r=resolveKeyLock(d,map,p);assert.equal(r.entries.length,n);assert.equal(r.entries.at(-1).answer,null);assert.equal(r.entries.at(-1).points,0);
 const max=Math.max(...r.entries.map(x=>x.points));assert.equal(r.witness?.points??r.meta.witness.points,max);const w=r.meta.witness;assert(map.has(w.id));assert.deepEqual(w.slots.map(x=>x.keyId),map.get(w.id));assert.equal(w.id,r.entries.find(x=>x.points===max&&x.answer!==null).id);
 const nobody=resolveKeyLock(d,new Map(),p);assert.equal(nobody.meta.witness,null);assert(nobody.entries.every(x=>x.points===0&&!x.good&&x.answer===null));
 const everybody=resolveKeyLock(d,new Map(p.map(x=>[x.id,sol])),p);assert(everybody.entries.every(x=>x.good&&x.points===240));assert.equal(everybody.meta.witness.id,p[0].id);
 }
});

test('live bots reason from public lock marks with varied skill, not the hidden solution',async()=>{
 const {keyLockVisibleAnswer}=await import('../src/test-bots.mjs');
 let seed=73;const rng=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
 const marks=new Set();
 for(const v of KEYLOCK_VARIANTS){const d=createKeyLock(v,rng),c=keyLockPublic(d);for(let i=0;i<30;i++){const a=keyLockVisibleAnswer(rng,c,i%2?.64:.36);assert.deepEqual(validateKeyLockAnswer(d,a),a);marks.add(evaluateKeyLock(d,a).matched);}}
 assert.ok(marks.has(4)&&marks.has(3)&&marks.has(2)&&marks.has(1));
});
test('new recorded prompt preserves all response time and defers score until narration ends',async()=>{
 const {Game}=await import('../src/game.mjs'),{voiceId}=await import('../src/question-pack.mjs');
 const {readFileSync}=await import('node:fs');const m=JSON.parse(readFileSync(new URL('../public/art/question-voice/manifest.json',import.meta.url)));
 const d=createKeyLock(KEYLOCK_VARIANTS[0],()=>.4),id=voiceId(d.prompt),clip=m.clips.find(x=>x.id===id);assert.ok(clip);
 let now=1000;const g=new Game({now:()=>now,seed:'voiced-lock',questionVoices:new Map([[id,{url:'/art/question-voice/'+clip.file,seconds:clip.seconds}]])});
 const a=g.join({name:'А'}),b=g.join({name:'Б'});g.start(a.token);g.roomPlan[0]=KEYLOCK_ROOM;g.newChallenge();g.setPhase('challengeIntro');g.next(a.token);
 const s=g.publicState();assert.ok(s.challenge.voice);assert.equal(s.challenge.correct,undefined);assert.equal(s.challenge.solution,undefined);assert.ok(s.readUntil>now);assert.equal(s.deadline-s.readUntil,g.seconds.challenge*1000);
 for(const p of [a,b])g.answer(p.token,{turn:s.turn,value:solveKeyLock(g.currentChallenge.data)});
 assert.equal(g.phase,'challenge');now=s.readUntil;g.tick();assert.equal(g.phase,'challengeResult');assert.ok(g.result.entries.every(e=>e.good));
});
