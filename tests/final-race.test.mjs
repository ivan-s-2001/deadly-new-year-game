import {test} from 'node:test';
import assert from 'node:assert/strict';
import {raceCoordinates,racePosition,renderRace,renderWinner} from '../public/final-race.js';

const make=(n,positions,phase='finalQuestion',good=[])=>({phase,raceGoal:10,finalTotal:8,phaseStarted:1000,serverNow:1000,players:Array.from({length:n},(_,i)=>({id:'p'+i,avatar:i+1,name:'Гость '+i,race:positions[i]??0,sparks:i%2?0:3})),result:{entries:good.map(i=>({id:'p'+i,good:true}))}});
const avatar=(p,m,c)=>`<img class="${c}" src="/art/avatar-${p.avatar}-${m}.webp">`;

test('exact horizontal equality for equal distances, even with 8 guests',()=>{
 const s=make(8,Array(8).fill(10)),coords=raceCoordinates(s);
 assert.equal(new Set(coords.map(x=>x.x)).size,1);
 assert.equal(new Set(coords.map(x=>x.y)).size,8);
 assert.equal(coords.length,8);
 assert.equal(coords[0].drawn,10);
 assert.ok(coords.every(x=>x.actual===10));
});
test('depth blocking is stable across a change of position and phase',()=>{
 for(const n of [2,3,5,8]){
  const a=raceCoordinates(make(n,Array(n).fill(0))),b=raceCoordinates(make(n,Array.from({length:n},(_,i)=>i*2),'finalResult',[0,2,4,6]));
  assert.deepEqual(a.map(x=>[x.id,x.y,x.slot]),b.map(x=>[x.id,x.y,x.slot]));
  for(let i=1;i<b.length;i++)assert.ok(b[i].x>=b[i-1].x);
 }
});
test('result progression reads actual authoritative outcome, overshooting stays visible as number',()=>{
 const s=make(8,[0,3,10,12,11,7,9,13],'finalResult',[2,3,4,7]);
 assert.deepEqual(racePosition(s,s.players[3]),{goal:10,actual:12,drawn:10,from:10,advance:2});
 assert.deepEqual(racePosition(s,s.players[1]),{goal:10,actual:3,drawn:3,from:3,advance:0});
 assert.deepEqual(racePosition(s,s.players[4]),{goal:10,actual:11,drawn:10,from:9,advance:2});
 const html=renderRace(s,avatar);
 assert.match(html,/data-position="10" data-actual-position="12"/);
 assert.match(html,/data-position="10" data-actual-position="13"/);
 assert.match(html,/12\/10/);
 assert.equal((html.match(/class="road-lane /g)||[]).length,8);
});
test('winner tableau is only the actual announced winner; order and ranks remain server-authored',()=>{
 const s=make(3,[8,10,9],'complete');s.winner='p2';s.result={entries:[
  {id:'p2',name:'Победитель',rank:1,score:400,race:9,avatar:3},
  {id:'p1',name:'Второй',rank:2,score:500,race:10,avatar:2},
  {id:'p0',name:'Третий',rank:3,score:400,race:8,avatar:1}
 ]};
 const html=renderWinner(s,{avatar,storyCaption:()=>''});
 assert.match(html,/<strong>Победитель<\/strong>/);
 assert.match(html,/data-rank="1" class="credit-winner"/);
 assert.equal((html.match(/class="credit-winner"/g)||[]).length,1);
 assert.ok(html.indexOf('data-rank="1"')<html.indexOf('data-rank="2"'));
});
test('two long aliases with the same abbreviation remain distinguishable on TV',()=>{
 const s=make(3,[0,0,0]);s.players[0].name='Длинное альфа имя';s.players[1].name='Длинное бета имя';s.players[2].name='Длинное альфа имя';
 const labels=[...renderRace(s,avatar).matchAll(/<span class="road-name">([^<]+)<\/span>/g)].map(m=>m[1]);
 assert.equal(new Set(labels).size,3);
});
