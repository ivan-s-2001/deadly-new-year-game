import {train,keylock} from './visible-playtest.mjs';
/* MODEL playtest, not the live TestBots policy. In this explicit statistical
 * experiment a stated percentage knows trivia/anagrams. Physical room inputs
 * still use real public observations/visible rules and the real Game API.
 * The 100-room censor is a measurement only; it never completes a game.
 * Run: node scripts/audit-heat-progression.mjs [200] */
import assert from 'node:assert/strict';
import {Game} from '../src/game.mjs';
import {rooms} from '../src/content.mjs';
import {INVENTORY_LEAD_MS} from '../src/inventory-room.mjs';
import {maxAuctionBid} from '../public/auction-rules.js';
import {solveVisibleGarland,radioVisibleAnswer} from '../src/test-bots.mjs';
let rs=1234567;const rnd=()=>((rs=(1664525*rs+1013904223)>>>0)/2**32),pick=a=>a[Math.floor(rnd()*a.length)],int=(a,b)=>a+Math.floor(rnd()*(b-a+1));
function shuffle(xs){const a=[...xs];for(let i=a.length-1;i>0;i--){const j=int(0,i);[a[i],a[j]]=[a[j],a[i]];}return a;}
const knowledge=(policy,mixed,high)=>policy==='cooperate'||policy==='mixed'&&rnd()<mixed||policy==='high'&&rnd()<high;
function route(d,smart){let cells=new Map(d.cells.map(x=>[x.id,x])),p=[d.start],neighbors=a=>d.cells.filter(b=>b.type!=='blocked'&&Math.abs(cells.get(a).row-b.row)+Math.abs(cells.get(a).col-b.col)===1).map(b=>b.id);if(smart){let q=[p];while(q.length){p=q.shift();if(p.at(-1)===d.goal)return p;if(p.length>d.maxSteps)continue;for(let x of neighbors(p.at(-1)))if(!p.includes(x))q.push([...p,x]);}}else{while(p.length<=d.maxSteps&&p.at(-1)!==d.goal){let choices=neighbors(p.at(-1)).filter(x=>!p.includes(x));if(!choices.length)break;p.push(pick(choices))}return p}throw Error('no route')}
function receipt(d,smart){if(smart){for(let i=1;i<2**d.items.length;i++){let vals=d.items.filter((_,k)=>i&(1<<k));if(vals.reduce((a,b)=>a+b.value,0)===d.target)return vals.map(x=>x.id)}}return d.items.filter(()=>rnd()<.5).map(x=>x.id)}
function bestBoxes(d,n){let vals=[];for(let b of d.choices)for(let k=0;k<Math.floor(b.value/120);k++)vals.push(b.id);return vals.slice(0,n)}
function kitchen(d,smart){return d.items.filter(item=>{const tags=d.rules.map(x=>item.tags.includes(x));const good=d.mode==='either'?tags.some(Boolean):d.mode==='one'?tags.filter(Boolean).length===1:tags.every(Boolean);return smart?good:rnd()<.5;}).map(x=>x.id)}
function choose(g,i,policy,observed){const d=g.currentChallenge.data,r=g.currentChallenge.room.id,p=g.players[i],expert=knowledge(policy,.72,.90),smart=policy==='cooperate',c=g.publicState(p.token).challenge;
 switch(r){
 case'memory':{const gone=observed.preview?.find(x=>!c.remaining.includes(x));return expert&&gone?gone:pick(c.choices);}
 case'boxes':return smart?bestBoxes(c,g.players.length)[i]:pick(c.choices).id;
 case'risk':return expert?1:pick(c.choices);
 case'order':return kitchen(c,expert);
 case'word':return expert?d.correct:'не знаю'; // declared knowledge-policy oracle only
 case'bluff':return 'Версия '+i;
 case'sequence':return expert?train(c):c.trains.map(t=>int(0,c.slots-t.length));
 case'logic':return expert?keylock(c):shuffle(c.keys.map(k=>k.id)).slice(0,4);
 case'auction':return smart?(i===0?1:0):int(1,maxAuctionBid(p.score));
 case'unique':return smart?c.choices[i]:pick(c.choices);
 case'estimate':return policy==='blind'?int(c.min,c.max):Math.min(c.max,observed.inventory[i]??0);
 case'dial':return expert&&observed.preview?observed.preview.join(''):Array.from({length:c.digits},()=>int(0,9)).join('');
 case'route':return route(c,expert);
 case'receipt':{let v=receipt(c,expert);return v.length?v:[c.items[0].id];}
 case'snowball':{const bank=pick(c.banks).id;if(c.role==='throw')return {type:'throw',bank};return {type:'hide',bank,cover:smart||rnd()<(policy==='high'?.85:policy==='mixed'?.73:.5)};}
 case'garland':return expert?solveVisibleGarland(c,rnd):c.tiles.map(()=>int(0,3));
 }throw Error(r);
}
function doRoom(g,users,getTime,setTime,policy){let r=g.currentChallenge.room.id;g.startChallenge();const observed={preview:null,inventory:Array(users.length).fill(0)};
 if(g.phase==='preview'){
  if(r==='estimate'){
   const start=g.phaseStarted,seen=new Set();while(g.phase==='preview'){
    const c=g.publicState().challenge,b=c.batch;if(!b){if(c.lead){setTime(start+INVENTORY_LEAD_MS);g.tick();continue;}break;}
    if(!seen.has(b.index)){seen.add(b.index);for(let i=0;i<users.length;i++)for(const item of b.items){const yes=item.name===c.targetItem.name;const counted=policy==='cooperate'?yes:yes?rnd()<(policy==='high'?.94:.85):rnd()<(policy==='high'?.02:.06);if(counted)observed.inventory[i]++;}}
    setTime(Math.min(g.deadline+1,start+INVENTORY_LEAD_MS+(b.index+1)*b.duration+1));g.tick();
   }
  }else{observed.preview=g.publicState().challenge.preview;setTime(g.deadline+1);g.tick();}
 }
 if(r==='signal'){
  const seen=new Map(),start=g.phaseStarted;let signal;
  for(let offset=0;offset<33000;offset+=200){setTime(start+offset);signal=g.publicState().challenge.signal;if(signal.active)seen.set(signal.step,signal.current);if(signal.ready)break;}
  assert.ok(signal?.ready,'radio not ready');
  for(let i=0;i<users.length;i++){
   let v;
   if(policy==='cooperate'){const target=[...seen].find(([,x])=>x===signal.target)[0];v=[seen.get(target-1),seen.get(target+1)];}
   else v=radioVisibleAnswer(rnd,signal,policy==='blind'?new Map():seen,policy==='high'?.8:.65);
   g.answer(users[i].token,{turn:g.turn,value:v});
  }
 }else for(let i=0;i<users.length;i++)g.answer(users[i].token,{turn:g.turn,value:choose(g,i,policy,observed)});
 if(r==='bluff'){const d=g.currentChallenge.data;for(let i=0;i<users.length;i++){let c=g.publicState(users[i].token).challenge,opts=c.choices.filter(x=>x.id!==c.own),v=knowledge(policy,.6,.85)?d.trueVote:pick(opts).id;assert.notEqual(v,c.own);g.answer(users[i].token,{turn:g.turn,value:v})}}
 assert.equal(g.phase,'challengeResult',r);assert.equal(g.result.entries.length,users.length);for(const e of g.result.entries){assert.ok(e.sparks>=0&&e.sparks<=3);assert.ok(!(e.good&&e.sparkDelta<0),'success lost warmth');assert.ok(!(e.sparkDelta<0&&!e.wasRisk),'safe guest lost warmth');}
 return g.result.entries;
}
function finish(g,users,host,policy){assert.ok(g.players.filter(p=>p.sparks>0).length<=1,'premature finale');let guard=0;while(g.phase!=='complete'){
 assert.ok(++guard<60,'stalled finale '+g.phase);
 if(['finalIntro','finalResult','tieIntro','tieResult'].includes(g.phase)){g.next(host);continue;}
 if(g.phase==='finalQuestion'){const q=g.finalPlan[g.finalIndex];for(const u of users)g.answer(u.token,{turn:g.turn,value:knowledge(policy,.65,.85)?q.correct:pick(q.options).id});continue;}
 if(g.phase==='tieQuestion'){for(const u of users){if(g.phase!=='tieQuestion')break;if(g.tieLeaders.includes(u.playerId))g.answer(u.token,{turn:g.turn,value:int(g.tieData.min,g.tieData.max)});}continue;}
 throw Error('unexpected finale '+g.phase);
 }assert.equal(g.result.entries.length,users.length);assert.equal(g.result.entries.filter(x=>x.rank===1).length,1);assert.equal(g.result.entries[0].id,g.winner);}
const seeds=Number(process.argv[2]??200);assert.ok(Number.isInteger(seeds)&&seeds>0);const out=[],roomTotals=new Map();let totalFinished=0,totalRooms=0;
for(let n of [2,5,8])for(let policy of ['blind','mixed','high','cooperate']){
 let rounds=[],noEnd=0,minAlive=n,finished=0;for(let k=0;k<seeds;k++){let now=1000;let g=new Game({now:()=>now,seed:'adaptive-qc-'+n+'-'+k,directingTiming:false,cinematicTransitions:false});let users=Array.from({length:n},(_,i)=>g.join({name:'Игрок '+i})),ht=users[0].token;g.start(ht);assert.ok(g.storm&&g.players[0].heatLedger);let count=0,guard=0,last=new Map(g.players.map(p=>[p.id,Boolean(p.heatLedger.reviveUsed)]));
 while(g.phase!=='finalIntro'&&count<100&&guard++<1000){
  if(g.phase==='questionIntro'){g.next(ht);continue;}
  if(g.phase==='question'){let q=g.quizPlan[g.index];for(let i=0;i<n;i++)g.answer(users[i].token,{turn:g.turn,value:knowledge(policy,.65,.85)?q.correct:pick(q.options).id});continue;}
  if(g.phase==='questionResult'){g.next(ht);continue;}
  if(g.phase==='challengeIntro'){const room=g.currentChallenge.room.id;const entries=doRoom(g,users,()=>now,x=>now=x,policy);for(const e of entries){assert.ok(!(last.get(e.id)&&e.sparkDelta>0),'second thaw');if(e.reviveUsed)last.set(e.id,true);}count++;totalRooms++;roomTotals.set(room,(roomTotals.get(room)??0)+1);minAlive=Math.min(minAlive,g.players.filter(p=>p.sparks>0).length);continue;}
  if(g.phase==='challengeResult'){g.next(ht);continue;}
  throw Error('phase '+g.phase);
 }
 rounds.push(count);if(g.phase!=='finalIntro')noEnd++;else{finish(g,users,ht,policy);finished++;totalFinished++;}
 }
 rounds.sort((a,b)=>a-b);const q=p=>rounds[Math.min(seeds-1,Math.floor(seeds*p))];out.push({n,policy,middle:q(.5),p90:q(.9),p95:q(.95),p99:q(.99),longest:rounds.at(-1),min:rounds[0],notDoneBy100:noEnd,minAlive,finished});
}
assert.equal(roomTotals.size,rooms.length);console.log(JSON.stringify({seeds,parties:seeds*12,totalFinished,totalRooms,roomTotals:Object.fromEntries(roomTotals),results:out}));
