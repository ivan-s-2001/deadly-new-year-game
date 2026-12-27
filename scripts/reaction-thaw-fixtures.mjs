import {Game} from '../src/game.mjs';import {rooms} from '../src/content.mjs';import assert from 'node:assert/strict';
const out=[];for(const n of [5,8])for(const kind of ['risk','boxes']){
 let now=Date.now();const g=new Game({now:()=>now,seed:'reaction-thaw-'+n+kind,directingTiming:false,cinematicTransitions:false});const players=Array.from({length:n},(_,i)=>g.join({name:'Guest '+i,avatar:i+1}));g.start(players[0].token);
 g.roomPlan[0]=rooms.find(r=>r.id===kind);g.players[1].sparks=0;g.players[1].heatLedger.reviveProgress=1;g.players[2].sparks=1;g.players[2].atRisk=true;g.newChallenge();g.setPhase('challengeIntro');g.startChallenge();const d=g.currentChallenge.data;
 const best=kind==='boxes'?[...d.choices].sort((a,b)=>b.value-a.value):[];
 for(let i=0;i<n;i++){if(i===2)continue;g.answer(players[i].token,{turn:g.turn,value:kind==='risk'?(i===1?1:3):i===1?best[0].id:best[1].id});}
 g.resolveChallenge();const result=g.publicState();const e=result.result.entries.find(e=>e.id===g.players[1].id);assert.equal(e.sparkDelta,1);assert.equal(e.sparks,1);out.push({id:kind+'-thaw',n,state:result});
}process.stdout.write(JSON.stringify(out));
