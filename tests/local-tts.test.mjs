import test from 'node:test';
import assert from 'node:assert/strict';
import {speechTask,LocalTTS} from '../src/local-tts.mjs';
import {fullVoiceId,nameVoiceId,voiceId} from '../src/question-pack.mjs';
import {Game,seeded} from '../src/game.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
test('локальная генерация привязана к тексту и порядку вариантов, не содержит правильный ответ',()=>{
 const q={text:'Сколько минут?',options:['Один','Два','Три'],correct:1};
 const t=speechTask({kind:'full',...q});
 assert.equal(t.id,fullVoiceId(q.text,q.options));
 assert.deepEqual(t.segments,['Сколько минут?','Первый вариант. Один','Второй вариант. Два','Третий вариант. Три']);
 assert.notEqual(t.id,voiceId(q.text));
 assert.notEqual(t.id,speechTask({kind:'full',...q,options:['Два','Один','Три']}).id);
 assert.equal(t.id,speechTask({kind:'full',...q,correct:2}).id);
 assert.equal(speechTask({kind:'name',text:'Тестостерон300х'}).id,nameVoiceId('тестостерон300х'));
 assert.throws(()=>speechTask({kind:'full',text:'Вопрос',options:['','Ответ']}));
 assert.throws(()=>speechTask({kind:'name',text:'x'.repeat(25)}));
});
test('озвученные варианты отображаются в прочитанном порядке; смена ответа инвалидирует полную запись',()=>{
 const q={text:'Сколько?',options:['Один','Два','Три'],correct:1};
 const voices=new Map([[fullVoiceId(q.text,q.options),{url:'/question-voice/full.ogg',seconds:23}],[voiceId(q.text),{url:'/question-voice/short.ogg',seconds:4}]]);
 const g=new Game({questionVoices:voices});g.rng=seeded('order');
 const a=g.shuffledQuestion(q);assert.deepEqual(a.options.map(o=>o.label),q.options);assert.equal(a.correct,1);assert.equal(a.voiceSeconds,23);
 assert.equal(g.shuffledQuestion({...q,options:['Один','Два','Четыре']}).voiceSeconds,4);
});
test('без установленной модели генератор не скачивает ничего и остаётся доступен импорт',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'deadly-tts-'));try{const tts=new LocalTTS(dir,new Map());assert.equal((await tts.status()).ready,false);await assert.rejects(tts.begin('render',{text:'Вопрос'}),{status:409});assert.equal((await tts.status()).status,'idle');}finally{await rm(dir,{recursive:true,force:true});}
});
