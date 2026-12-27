import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {ROOM_LAYOUT,roomSetup,roomOutcome,roomSurface,roomBackdrop,physicalClock} from '../public/room-theatre.js';
import {roomReveal} from '../public/room-motion.js';
const art=(name,cls)=>`<img class="${cls}" src="/art/${name}.webp">`;
const ornament=x=>`<em>${x}</em>`;
const options={art,ornament,esc:String};
test('all 15 room sets have an independent layout and escaped prompt',()=>{
 assert.equal(Object.keys(ROOM_LAYOUT).length,15);
 for(const id of Object.keys(ROOM_LAYOUT)){
  const html=roomSetup({phase:'challenge',challenge:{room:{id,name:'не повторять заголовок'}}},'предмет','<script>evil()</script>','таймер','готовность',art);
  assert.match(html,new RegExp(`data-room="${id}"`));
  assert.match(html,/room-action/);assert.match(html,/room-time/);assert.match(html,/room-readiness/);
  assert.doesNotMatch(html,/<script>/);assert.doesNotMatch(html,/не повторять заголовок/);
 }
 assert.equal(roomSurface('order',art),'');assert.equal(roomSurface('bluff',art),'');
 assert.match(roomSurface('signal',art),/prop-room-worktable/);
});
test('missing ornament is revealed at its original slot while remaining five stay on the tree',()=>{
 const s={challenge:{remainingSlots:[0,1,3,4,5].map(index=>({index,label:'Игрушка '+index}))}};
 const html=roomReveal(s,{meta:{room:'memory',ornament:'Звезда'}},options);
 assert.equal((html.match(/data-slot/g)||[]).length,6);assert.match(html,/restored-ornament" data-slot="2"/);
 assert.match(html,/Звезда · пропало/);
});
test('unique doors reveal true opened states and attach only matching player groups',()=>{
 const calls=[];const m={room:'unique',doors:[{number:1,count:1,open:true},{number:2,count:2,open:false},{number:3,count:0,open:false}]};
 const html=roomReveal({},{meta:m},{...options,actorsFor:choice=>{calls.push(choice);return `<div data-choice="${choice}"></div>`;}});
 assert.deepEqual(calls,['1','2','3']);assert.match(html,/Открыта/);assert.match(html,/Занята/);assert.match(html,/Пустая/);
 assert.equal((html.match(/door-closed/g)||[]).length,1);
});
test('each updated generated scene and independent room prop is an offline WebP',async()=>{
 const names=[...Object.keys(ROOM_LAYOUT).map(id=>'scene-'+id),'prop-boiler',...['radio','dial','clock','tree','book','register','shelf','worktable','lock','mask','key','gavel','gavel-hammer','gavel-block'].map(n=>'prop-room-'+n),...Array.from({length:12},(_,i)=>'ornament-'+String(i+1).padStart(2,'0')),...['blue','gold','red'].flatMap(c=>['','-open','-base','-lid','-display'].map(s=>'prop-box-'+c+s))];
 for(const name of names){const bytes=await fs.readFile(new URL('../public/art/'+name+'.webp',import.meta.url));assert.equal(bytes.subarray(8,12).toString(),'WEBP',name);assert.ok(bytes.length>100,name);}
});

test('all abstentions are staged as a real separate ensemble, not assigned to a door or box',()=>{
 const base={meta:{room:'boxes'},entries:[{answer:null},{answer:null}]};
 const render=result=>roomOutcome({result},'Итоги','', '', '',art,true);
 assert.match(render(base),/data-no-choice="true"/);
 assert.doesNotMatch(render({...base,entries:[{answer:'Синяя'},{answer:null}]}),/data-no-choice/);
});

test('four outdoor challenges use their verified city plates, all other rooms keep local closeups',async()=>{
 const exterior={route:'location-volga',boxes:'location-arcades',auction:'location-exchange',sequence:'location-station'};
 for(const id of Object.keys(ROOM_LAYOUT)){assert.equal(roomBackdrop(id),exterior[id]??id);if(exterior[id])await fs.access(new URL('../public/art/scene-'+exterior[id]+'.webp',import.meta.url));}
 assert.match(physicalClock(art),/clock-hand-minute/);
});
test('physical solution is registered to the lock and the actual radio log remains present',()=>{
 const key=roomReveal({},{correct:'4',meta:{room:'logic'}},options);assert.match(key,/key-pivot/);assert.match(key,/lock-action/);assert.match(key,/logic-answer-slip numeric-answer/);
 const signal=roomReveal({},{meta:{room:'signal',target:'Ключ',sequence:['Шар','Ключ']}},options);assert.match(signal,/ЖУРНАЛ ЭФИРА/);assert.match(signal,/class="caught"/);assert.match(signal,/prop-room-radio/);
});
test('an identical shared choice has one real ensemble outside the physical object columns',()=>{
 const entries=[{answer:'Синяя'},{answer:'Синяя'}];let calls=[];const m={room:'boxes',boxes:[{label:'Синяя',count:2,share:100},{label:'Золотая',count:0,share:0},{label:'Красная',count:0,share:0}]};
 const scene=roomReveal({},{entries,meta:m},{...options,actorsFor:choice=>{calls.push(choice);return `<div data-choice="${choice}"></div>`;}});
 assert.deepEqual(calls,['Синяя']);assert.match(scene,/scene-actors-common/);assert.match(roomOutcome({result:{entries,meta:m}},'Результат',scene,'','',art,true),/data-all-same="true"/);
});
