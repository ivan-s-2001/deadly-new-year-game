import test from 'node:test';
import assert from 'node:assert/strict';
import {Cinema,revealDelay,worldMood,clueCount} from '../public/cinema.js';
test('смена комнаты не снимает фон до загрузки и игнорирует медленный устаревший запрос',async()=>{
 const pending=new Map(),events=[];const d=new Cinema({makeLayer:i=>i,load:name=>new Promise(resolve=>pending.set(name,resolve)),apply:(change,mood)=>events.push({change,mood}),reduce:()=>false});
 let a=d.show('lobby','lobby');pending.get('lobby')('/lobby.webp');await a;
 assert.equal(events.at(-1).change.instant,true);
 const b=d.show('risk','challenge'),c=d.show('boxes','challenge');pending.get('boxes')('/boxes.webp');await c;pending.get('risk')('/risk.webp');await b;
 assert.equal(events.at(-1).change.url,'/boxes.webp');assert.equal(events.filter(x=>x.change?.url==='/risk.webp').length,0);
 const current=events.length;await d.show('boxes','challengeResult');assert.equal(events.length,current+1);assert.equal(events.at(-1).change,null);
});
test('улики, свет и постановочные задержки связаны с этапом сюжета',()=>{
 assert.equal(clueCount({phase:'lobby',total:12,round:1}),0);assert.equal(clueCount({phase:'challengeResult',total:12,round:1}),1);assert.equal(clueCount({phase:'questionIntro',total:12,round:2}),1);assert.equal(clueCount({phase:'complete',total:12}),12);
 assert.equal(worldMood('final-open','complete'),'release');assert.equal(worldMood('risk','challenge'),'boiler');assert.ok(revealDelay('challengeResult','boxes')>revealDelay('questionResult'));
});
