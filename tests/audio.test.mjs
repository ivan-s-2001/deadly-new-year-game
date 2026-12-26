import test from 'node:test';import assert from 'node:assert/strict';import {StageAudio,cueFor,ambientFor} from '../public/stage-audio.js';
test('звуки привязаны к событиям, а не к сетевому тику',()=>{const p={turn:2,phase:'challenge',answered:1,players:[]};assert.equal(cueFor(p,{...p}),null);assert.equal(cueFor(p,{...p,answered:2}),'answer');assert.equal(cueFor(p,{...p,turn:3,phase:'challengeResult',result:{meta:{room:'boxes'}}}),'room-boxes');assert.equal(ambientFor({phase:'complete'}),'final');const played=[];let now=0;const audio=new StageAudio({makeAudio:src=>({volume:1,pause(){},play(){played.push(src);return Promise.resolve();}}),now:()=>now,frame:()=>{}});audio.effect('join');assert.equal(played.length,0);audio.toggleEffects();audio.countdown(10,5,true);audio.countdown(10,5,true);audio.countdown(10,4,true);audio.countdown(10,3,false);assert.equal(played.length,3);audio.toggleEffects();audio.effect('correct');assert.equal(played.length,3);});
test('голос звучит один раз на фазу, две реплики очередью, музыка приглушена и возвращается',()=>{
 const played=[],clips=[];
 const a=new StageAudio({makeAudio:src=>{const x={src,volume:0,paused:false,pause(){this.paused=true;},play(){played.push(src);return Promise.resolve()}};clips.push(x);return x},now:()=>0,frame:()=>{}});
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
 const clips=[];const a=new StageAudio({makeAudio:src=>({src,volume:0,play(){clips.push(src);return Promise.resolve()},pause(){}}),now:()=>0,frame:()=>{}});
 a.voiceOn=true;const s={phase:'question',turn:10,round:1,phaseStarted:0,serverNow:3500,deadline:35000,answered:0,required:5,players:[]};
 a.update(null,s);a.update(s,{...s,answered:1});assert.match(a.currentVoice.src,/banter-first/);a.currentVoice.onended();a.update({...s,answered:1},{...s,answered:0,serverNow:15000});assert.equal(clips.filter(s=>s.includes('banter')).length,1);
 a.update(s,{...s,turn:11,phase:'questionResult',result:{entries:[{good:false,answer:'Нет'},{good:false,answer:'Да'}]}});assert.match(a.currentVoice.src,/banter-allwrong/);
});
