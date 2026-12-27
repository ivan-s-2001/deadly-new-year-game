import test from 'node:test';import assert from 'node:assert/strict';import {StageAudio,cueFor,ambientFor} from '../public/stage-audio.js';
test('звуки привязаны к событиям, а не к сетевому тику',()=>{const p={turn:2,phase:'challenge',answered:1,players:[]};assert.equal(cueFor(p,{...p}),null);assert.equal(cueFor(p,{...p,answered:2}),'answer');assert.equal(cueFor(p,{...p,turn:3,phase:'challengeResult',result:{meta:{room:'boxes'}}}),'room-boxes');assert.equal(ambientFor({phase:'complete'}),'final');const played=[];let now=0;const audio=new StageAudio({makeAudio:src=>({volume:1,pause(){},play(){played.push(src);return Promise.resolve();}}),now:()=>now,frame:()=>{}});audio.effect('join');assert.equal(played.length,0);audio.toggleEffects();audio.countdown(10,5,true);audio.countdown(10,5,true);audio.countdown(10,4,true);audio.countdown(10,3,false);assert.equal(played.length,3);audio.toggleEffects();audio.effect('correct');assert.equal(played.length,3);});
test('голос звучит один раз на фазу, две реплики очередью, музыка приглушена и возвращается',()=>{
 const played=[],clips=[];
 const a=new StageAudio({makeAudio:src=>{const x={src,volume:0,paused:false,pause(){this.paused=true;},play(){played.push(src);return Promise.resolve()}};clips.push(x);return x},now:()=>0,frame:()=>{},schedule:fn=>{fn();return 0;}});
 const s={turn:1,phase:'questionIntro',round:1,total:12,players:[]};
 a.update(null,s);a.toggleMusic();a.toggleVoice();assert.ok(a.voiceSpeaking);assert.equal(a.currentMusic.volume,a.musicVolume*.30);
 assert.equal(played.filter(p=>p.endsWith('/prologue.ogg')).length,1);
 a.update(s,{...s});assert.equal(played.filter(p=>p.endsWith('/prologue.ogg')).length,1);
 a.currentVoice.onended();assert.match(a.currentVoice.src,/prologue-rules/);a.currentVoice.onended();assert.equal(a.voiceSpeaking,false);
 assert.equal(a.currentMusic.volume,a.musicVolume);
 a.update(s,{...s,turn:2,phase:'challengeIntro',challenge:{room:{id:'memory'}}});let voice=a.currentVoice;assert.ok(voice);
 a.update({...s,turn:2},{...s,turn:3,phase:'challenge'});assert.equal(voice.paused,true);assert.equal(a.voiceSpeaking,false);
});
test('один комментарий за ход; смена фазы отменяет ожидание, результат реагирует на ответы',()=>{
 const clips=[];const a=new StageAudio({makeAudio:src=>({src,volume:0,play(){clips.push(src);return Promise.resolve()},pause(){}}),now:()=>0,frame:()=>{},schedule:fn=>{fn();return 0;}});
 a.voiceOn=true;const s={phase:'question',turn:10,round:1,phaseStarted:0,serverNow:3500,deadline:35000,answered:0,required:5,players:[]};
 a.update(null,s);a.update(s,{...s,answered:1});assert.match(a.currentVoice.src,/banter-first/);a.currentVoice.onended();a.update({...s,answered:1},{...s,answered:0,serverNow:15000});assert.equal(clips.filter(s=>s.includes('banter')).length,1);
 a.update(s,{...s,turn:11,phase:'questionResult',result:{entries:[{good:false,answer:'Нет'},{good:false,answer:'Да'}]}});assert.match(a.currentVoice.src,/banter-allwrong/);
});
test('крик привязан к замерзанию, после него ведущий говорит, при переходе устаревшие эффекты не звучат',()=>{
 const pending=[],played=[];let id=0;
 const a=new StageAudio({makeAudio:src=>({src,volume:0,play(){played.push(src);return Promise.resolve()},pause(){}}),now:()=>0,frame:()=>{},schedule:(fn,ms)=>{const item={fn,ms,id:++id,dead:false};pending.push(item);return item.id;},cancel:i=>{const x=pending.find(x=>x.id===i);if(x)x.dead=true;}});
 a.sfxOn=true;a.voiceOn=true;const p={turn:3,phase:'challenge',round:1,players:[{id:'p1',sparks:1}],challenge:{room:{id:'boxes'}}};
 const s={...p,turn:4,phase:'challengeResult',players:[{id:'p1',sparks:0}],result:{entries:[{id:'p1',good:false,sparkDelta:-1,sparks:0}],meta:{room:'boxes'}}};
 a.update(p,s);assert.equal(played.length,0);assert.equal(pending[0].ms,1300);assert.ok(pending[1].ms>pending[0].ms);
 pending[0].fn();assert.ok(played.some(x=>x.includes('horror-scream-male')));assert.ok(!played.some(x=>x.includes('/voice/')));pending[1].fn();assert.ok(played.some(x=>x.includes('/voice/')));
 const before=played.length;a.update(s,{...p,turn:5,phase:'questionIntro'});pending[0].fn();assert.equal(played.filter(x=>x.includes('horror-scream')).length,1);assert.ok(played.length>before);
});
test('все эмоциональные эффекты содержат реальные аудиофайлы с указанной лицензией и хэшем',async()=>{
 const {readFile}=await import('node:fs/promises');const {createHash}=await import('node:crypto');const root=new URL('../public/art/audio/',import.meta.url),m=JSON.parse(await readFile(new URL('horror-manifest.json',root),'utf8'));
 assert.equal(m.clips.length,5);for(const c of m.clips){assert.equal(c.license,'CC0-1.0');assert.ok(c.source.startsWith('https://freesound.org/'));const b=await readFile(new URL(c.file,root));assert.equal(b.subarray(0,4).toString('ascii'),'OggS');assert.equal(createHash('sha256').update(b).digest('hex'),c.sha256);}
});
test('повторное включение звука не проигрывает инструкцию поверх начавшегося радиоэфира',()=>{
 const played=[];const a=new StageAudio({makeAudio:src=>({src,play(){played.push(src);return Promise.resolve()},pause(){}}),now:()=>0,frame:()=>{},schedule:fn=>{fn();return 0;}});
 a.voiceOn=true;const s={phase:'challenge',turn:10,readUntil:5000,serverNow:8000,challenge:{room:{id:'signal'},voice:'/art/question-voice/q-00000000000000000000.ogg'}};
 a.speakStory(s,true);assert.equal(played.length,0);a.speakStory({...s,serverNow:1000},true);assert.equal(played.length,1);
});
