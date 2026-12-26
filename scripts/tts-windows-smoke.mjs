import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import {LocalTTS} from '../src/local-tts.mjs';
import {fullVoiceId} from '../src/question-pack.mjs';
const output=path.resolve('tts-smoke-output');await fs.mkdir(output,{recursive:true});
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'deadly-tts-')),voices=new Map(),tts=new LocalTTS(dir,voices);
async function wait(){let last='';for(let i=0;i<1800;i++){const s=await tts.status();if(s.message!==last){last=s.message;console.log(s.status,s.message);}if(s.status==='done')return s;if(s.status==='error')throw Error(s.message);await new Promise(r=>setTimeout(r,2000));}throw Error('Превышено время проверки.');}
try{
 await tts.begin('setup');assert.equal((await wait()).ready,true);
 const text='Готовы к следующему испытанию?',options=['Да','Нет'];await tts.begin('render',{kind:'full',text,options});const r=await wait();assert.equal(r.id,fullVoiceId(text,options));const a=voices.get(r.id);assert.ok(a.seconds>2&&a.seconds<25);await fs.copyFile(a.file,path.join(output,'question-with-options.ogg'));
 await tts.begin('render',{kind:'name',text:'Тестостерон300х'});const n=await wait();const b=voices.get(n.id);assert.ok(b.seconds>.3&&b.seconds<8);await fs.copyFile(b.file,path.join(output,'nickname.ogg'));
 console.log('Полностью локальный синтез в Windows проверен.');
}finally{tts.close();await fs.rm(dir,{recursive:true,force:true});}
