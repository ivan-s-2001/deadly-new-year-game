import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {StageAudio,cueFor,ambientFor,dramaticFor} from '../public/stage-audio.js';
import {roomMaterialEvent,keyLockMaterialEvents} from '../public/room-foley.js';
import {revealDelay} from '../public/cinema.js';
import {createInventoryChallenge,inventoryDuration,inventoryPublicData,INVENTORY_VARIANTS,INVENTORY_LEAD_MS} from '../src/inventory-room.mjs';
import {radioState} from '../src/radio-room-v2.mjs';
const epoch=100000;
const t=(turn,phase,elapsed=0,extra={})=>({turn,phase,phaseStarted:epoch,serverNow:epoch+elapsed,players:[],answered:0,...extra});
test('inventory sounds follow each public tray batch, never item identity, duplicate or missed batches',()=>{
 const d=createInventoryChallenge(INVENTORY_VARIANTS[0],()=>.42),seconds=inventoryDuration(d);
 const at=i=>INVENTORY_LEAD_MS+i*(seconds*1000-INVENTORY_LEAD_MS)/d.batches.length+125;
 const snap=i=>t(2,'preview',at(i),{challenge:inventoryPublicData(d,'preview',at(i),seconds,true)});
 let previous=t(2,'preview',100,{challenge:inventoryPublicData(d,'preview',100,seconds,true)});assert.equal(roomMaterialEvent(t(1,'transition'),previous),null);const keys=[];
 for(let i=0;i<d.batches.length;i++){const s=snap(i),e=roomMaterialEvent(previous,s);assert.equal(e.name,'inventory-pass');keys.push(e.key);assert.equal(roomMaterialEvent(s,s),null);assert.equal(roomMaterialEvent(null,s),null);previous=s;}
 assert.equal(new Set(keys).size,d.batches.length);
 assert.equal(roomMaterialEvent(snap(0),snap(2)),null);
 const s=snap(1);assert.equal(roomMaterialEvent(snap(0),{...s,serverNow:s.serverNow+900}),null);
});
test('radio has one neutral relay per observed symbol, one ending, no clue or replay',()=>{
 const d={signals:['Ключ','Фонарь','Колокол','Звезда','Шар'],target:'Колокол'};
 const snap=elapsed=>t(3,'challenge',elapsed+5000,{readUntil:epoch+5000,challenge:{kind:'radio-v2',signal:radioState(d,elapsed),room:{id:'signal'}}});
 let p=snap(0);const keys=[];
 for(let i=0;i<5;i++){const s=snap(1200+i*2200+90),e=roomMaterialEvent(p,s);assert.equal(e.name,'radio-step');keys.push(e.key);assert.equal(cueFor(p,s),null);assert.equal(roomMaterialEvent(s,s),null);p=s;}
 const ready=snap(12200+90);assert.equal(roomMaterialEvent(p,ready).name,'radio-ready');assert.equal(roomMaterialEvent(ready,ready),null);assert.equal(new Set(keys).size,5);assert.equal(roomMaterialEvent(null,ready),null);
 assert.equal(roomMaterialEvent(snap(1200),snap(5600)),null);
});
test('new result events exact physical material/timing; dramatic reaction follows snow impact',()=>{
 const names={order:'kitchen-sort',estimate:'inventory-stamp',dial:'rotary-result',signal:'radio-result',garland:'garland-lit',snowball:'snowball-hit',route:'route-steps',receipt:'receipt-print',sequence:'train-stop'};
 for(const [room,name] of Object.entries(names)){
   const prev=t(3,'challenge'),s=t(4,'challengeResult',100,{result:{meta:{room,witness:{good:true}}}}),e=roomMaterialEvent(prev,s);
   assert.equal(e.name,name);assert.equal(cueFor(prev,s),null);
   assert.equal(e.delay,(room==='snowball'?620:room==='sequence'?4900:revealDelay(s.phase,room))-100);
   assert.equal(roomMaterialEvent(prev,{...s,serverNow:epoch+9000}),null);
   assert.equal(roomMaterialEvent(t(1,'questionIntro'),s),null);
 }
 const prev=t(3,'challenge',0,{players:[{id:'p1',sparks:1}]}),s=t(4,'challengeResult',100,{players:[{id:'p1',sparks:0}],result:{entries:[{id:'p1',sparkDelta:-1,sparks:0}],meta:{room:'snowball'}}});
 assert.equal(cueFor(prev,s),'freeze');assert.equal(dramaticFor(prev,s).delay,1200);assert.equal(roomMaterialEvent(prev,s).delay,520);
 assert.equal(roomMaterialEvent(t(3,'challenge'),t(4,'challengeResult',0,{result:{meta:{room:'garland',witness:{good:false}}}})).name,'garland-open');
 const stamp=roomMaterialEvent(t(3,'challenge'),t(4,'challengeResult',100,{result:{meta:{room:'estimate',kind:'inventory'}}}));assert.equal(stamp.name,'inventory-stamp');assert.equal(stamp.delay,274);
 assert.equal(ambientFor({phase:'challenge',challenge:{room:{id:'snowball'}}}),'memory');assert.equal(ambientFor({phase:'challenge',challenge:{room:{id:'garland'}}}),'logic');
});
test('frozen winner crack is a once-only event at the first cracked pose, no warm/reload replay',()=>{
 const prev=t(8,'transition'),s=t(9,'complete',100,{winner:'p1',players:[{id:'p1',sparks:0}]});
 assert.equal(roomMaterialEvent(prev,s).name,'winner-thaw');assert.equal(roomMaterialEvent(prev,s).delay,360);
 assert.equal(roomMaterialEvent(s,s),null);assert.equal(roomMaterialEvent(null,s),null);assert.equal(roomMaterialEvent(prev,{...s,serverNow:epoch+2000}),null);
 assert.equal(roomMaterialEvent(prev,{...s,players:[{id:'p1',sparks:3}]}),null);
});
test('StageAudio plays actual material clip once, cancels stale timers, and stops all foley before speech',()=>{
 let now=0,id=0;const queue=[],played=[],active=new Set();
 const audio=new StageAudio({now:()=>now,frame:()=>{},schedule:(fn,ms)=>{queue.push({id:++id,fn,at:now+ms,dead:false});return id;},cancel:i=>{const x=queue.find(y=>y.id===i);if(x)x.dead=true;},makeAudio:src=>({src,play(){if(src.includes('/voice/'))assert.ok([...active].every(x=>!x.includes('/sfx-')),'foley overlapped narration');active.add(src);played.push(src);return Promise.resolve();},pause(){active.delete(src);}})});
 audio.sfxOn=true;audio.voiceOn=true;
 const a=t(1,'transition'),b=t(2,'preview',100,{challenge:{kind:'inventory',batch:{index:0,duration:1500}}});audio.update(a,b);audio.update(b,b);
 assert.equal(played.filter(x=>x.endsWith('inventory-pass.ogg')).length,1);
 audio.playVoiceIds(['prologue'],'primary',2);assert.equal(audio.voiceSpeaking,true);assert.equal(audio.effect('correct'),false);audio.countdown(2,3,true);assert.equal(played.filter(x=>x.endsWith('tick.ogg')).length,0);
 const b2=t(2,'preview',1600,{challenge:{kind:'inventory',batch:{index:1,duration:1500}}});audio.update(b,b2);assert.equal(played.filter(x=>x.endsWith('inventory-pass.ogg')).length,1);
 audio.stopVoice();const result=t(3,'challengeResult',100,{result:{meta:{room:'snowball'}}});audio.update(b2,result);const old=queue.find(x=>x.at===520);assert.ok(old);
 audio.update(result,t(4,'transition'));now=600;old.fn();assert.equal(played.filter(x=>x.endsWith('snowball-hit.ogg')).length,0);
 const p=t(5,'challenge'),r=t(6,'challengeResult',100,{result:{meta:{room:'snowball'}}});audio.update(p,r);const late=queue.findLast(x=>x.at===now+520);now+=1900;late.fn();assert.equal(played.filter(x=>x.endsWith('snowball-hit.ogg')).length,0);
});
test('all original material OGGs match reproducible manifest hash and short duration',async()=>{
 const root=new URL('../public/art/audio/',import.meta.url),m=JSON.parse(await readFile(new URL('room-foley-manifest.json',root),'utf8'));
 assert.equal(m.length,17);const hashes=new Set();for(const x of m){assert.equal(x.license,'CC0-1.0');assert.ok(x.seconds>0&&x.seconds<1);const b=await readFile(new URL(x.file,root));assert.equal(b.subarray(0,4).toString('ascii'),'OggS');assert.equal(createHash('sha256').update(b).digest('hex'),x.sha256);hashes.add(x.sha256);}assert.equal(hashes.size,17);
});
test('all seventeen real rooms resolve to an available result foley and unchanged soundtrack',async()=>{
 const {rooms}=await import('../src/content.mjs');assert.equal(rooms.length,17);
 const root=new URL('../public/art/audio/',import.meta.url),{access}=await import('node:fs/promises');
 for(const {id:room} of rooms){
   const prev=t(3,'challenge'),s=t(4,'challengeResult',100,{challenge:{room:{id:room}},result:{meta:{room,witness:{good:true}}}}),material=room==='logic'?keyLockMaterialEvents(prev,{...s,result:{meta:{room,kind:'keylock',witness:{slots:[{keyId:'k0',fits:true}]}}}})[0]:roomMaterialEvent(prev,s),cue=cueFor(prev,s);
   assert.ok(material||cue,room);await access(new URL('sfx-'+(material?'room-'+material.name:cue)+'.ogg',root));
   await access(new URL('amb-'+ambientFor(s)+'.ogg',root));
 }
});

test('toy train neutral clockwork release follows visible flags, is fresh and once-only, and never gives a private clue',async()=>{
 const css=await readFile(new URL('../public/train-dispatch.css',import.meta.url),'utf8');
 assert.match(css,/train-show-result[^}]*animation-delay:calc\(4900ms/);
 assert.match(css,/train-clock-stop[^}]*animation-delay:calc\(4900ms/);
 const prev=t(10,'challenge'),result=t(11,'challengeResult',100,{result:{meta:{room:'sequence',kind:'train-dispatch',reports:[]}}});
 const e=roomMaterialEvent(prev,result);assert.equal(e.name,'train-stop');assert.equal(e.delay,4800);
 assert.equal(e.window,300);assert.equal(cueFor(prev,result),null);
 assert.deepEqual(roomMaterialEvent(prev,{...result,result:{meta:{room:'sequence',kind:'train-dispatch',reports:[{delivered:3}]}}}),e);
 assert.equal(roomMaterialEvent(result,result),null);assert.equal(roomMaterialEvent(null,result),null);
 assert.equal(roomMaterialEvent(prev,{...result,serverNow:epoch+5201}),null);
 let now=0,id=0;const queue=[],played=[],active=new Set();
 const audio=new StageAudio({now:()=>now,frame:()=>{},schedule:(fn,ms)=>{queue.push({id:++id,fn,at:now+ms,dead:false});return id;},cancel:i=>{const x=queue.find(y=>y.id===i);if(x)x.dead=true;},makeAudio:src=>({src,play(){if(src.includes('/voice/'))assert.ok([...active].every(x=>!x.includes('/sfx-')));active.add(src);played.push(src);return Promise.resolve();},pause(){active.delete(src);}})});
 audio.sfxOn=true;audio.voiceOn=true;audio.update(prev,result);audio.update(result,result);
 assert.equal(played.filter(x=>x.endsWith('train-stop.ogg')).length,0);
 const cue=queue.find(x=>x.at===4800);assert.ok(cue);now=4800;cue.fn();
 assert.equal(played.filter(x=>x.endsWith('train-stop.ogg')).length,1);
 audio.playVoiceIds(['prologue'],'primary',11);assert.ok(![...active].some(x=>x.endsWith('train-stop.ogg')));
 audio.update(result,t(12,'transition'));assert.equal(played.filter(x=>x.endsWith('train-stop.ogg')).length,1);
});

test('only actual key insertions make short separate sounds, no replay or private puzzle leak',()=>{
 const prev=t(6,'challenge'),s=t(7,'challengeResult',100,{result:{meta:{room:'logic',kind:'keylock',witness:{slots:[{keyId:'k0',fits:true},{keyId:null,fits:false},{keyId:'k2',fits:false},{keyId:null,fits:false}]}}}});
 const events=keyLockMaterialEvents(prev,s);assert.deepEqual(events.map(x=>[x.name,x.delay]),[['keylock-turn',394],['keylock-jam',884]]);
 assert.deepEqual(keyLockMaterialEvents(s,s),[]);assert.deepEqual(keyLockMaterialEvents(null,s),[]);
 assert.deepEqual(keyLockMaterialEvents(prev,{...s,serverNow:epoch+1500}),[]);
 assert.deepEqual(keyLockMaterialEvents(prev,{...s,result:{meta:{room:'logic',kind:'keylock'}}}),[]);
 assert.equal(cueFor(prev,s),null);
});
