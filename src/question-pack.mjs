import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {quizBank,finals,rooms} from './content.mjs';
const fail=message=>Object.assign(new Error(message),{status:400});
const clean=(value,max,name,min=1)=>{if(typeof value!=='string')throw fail(name+': требуется текст.');const s=value.trim();if(s.length<min||s.length>max||/[\u0000-\u001f]/u.test(s))throw fail(name+': от '+min+' до '+max+' символов.');return s;};
export const nameVoiceId=name=>'n-'+createHash('sha256').update(String(name).trim().normalize('NFC').toLowerCase().replace(/ё/g,'е')).digest('hex').slice(0,20);
export const voiceId=text=>'q-'+createHash('sha256').update(text.trim().normalize('NFC')).digest('hex').slice(0,20);
export const fullVoiceId=(text,options)=>voiceId(JSON.stringify([String(text).trim(),...options.map(x=>String(x).trim())]));
function normalizeQuestion(q,final=false){
 const text=clean(q?.text,260,'Вопрос');
 if(!Array.isArray(q.options)||q.options.length<2||q.options.length>6)throw fail('У вопроса должно быть 2–6 вариантов.');
 const options=q.options.map(x=>clean(x,100,'Ответ'));
 if(new Set(options.map(x=>x.toLowerCase())).size!==options.length)throw fail('Варианты ответа не должны повторяться.');
 if(!Number.isInteger(q.correct)||q.correct<0||q.correct>=options.length)throw fail('Отметьте один верный ответ.');
 return {text,options,correct:q.correct,note:clean(q.note??'',260,'Пояснение',0),seasonal:q.seasonal===true,curated:true,difficulty:'medium',...(final?{category:clean(q.category??'Разное',32,'Категория')}:{}),...(typeof q.source==='string'&&q.source.length<=300&&/^https?:\/\//.test(q.source)?{source:q.source}:{})};
}
export function normalizeRoomIds(value){
 const known=rooms.map(r=>r.id);
 if(value===undefined)return known;
 if(!Array.isArray(value)||!value.length||value.length>known.length||value.some(id=>typeof id!=='string'||!known.includes(id))||new Set(value).size!==value.length)throw fail('Выберите хотя бы одну комнату из списка без повторов.');
 return known.filter(id=>value.includes(id));
}
export function normalizePack(pack){
 if(pack?.version!==1||!Array.isArray(pack.quiz)||!Array.isArray(pack.final))throw fail('Неверный формат набора.');
 if(pack.quiz.length<12||pack.quiz.length>500||pack.final.length<5||pack.final.length>100)throw fail('Нужно не менее 12 обычных и 5 финальных вопросов.');
 const quiz=pack.quiz.map(q=>normalizeQuestion(q)),final=pack.final.map(q=>normalizeQuestion(q,true)),keys=[...quiz,...final].map(q=>q.text.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' '));
 if(new Set(keys).size!==keys.length)throw fail('Вопросы не должны повторяться, включая финал.');
 return {version:1,quiz,final,enabledRoomIds:normalizeRoomIds(pack.enabledRoomIds)};
}
export function builtinPack(){return {version:1,quiz:quizBank.map(q=>({...q})),final:finals.map(q=>({...q})),enabledRoomIds:normalizeRoomIds()};}
export async function loadQuestionPack(dir){try{const file=path.join(dir,'questions.json');if((await fs.stat(file)).size>1024*1024)throw fail('Файл слишком большой.');return {pack:normalizePack(JSON.parse(await fs.readFile(file,'utf8'))),custom:true};}catch(e){return {pack:builtinPack(),custom:false,warning:e.code==='ENOENT'?null:'Личный набор не загружен: '+e.message};}}
export async function saveQuestionPack(dir,data){
 const pack=normalizePack(data),tmp=path.join(dir,'.questions-'+randomBytes(8).toString('hex')+'.tmp'),file=path.join(dir,'questions.json');
 await fs.mkdir(dir,{recursive:true});
 try{await fs.writeFile(tmp,JSON.stringify(pack,null,2),{flag:'wx',mode:0o600});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
 return pack;
}
export async function loadQuestionVoices(publicDir,privateDir){
 const index=new Map(),builtin=path.join(publicDir,'art/question-voice');
 try{
  const m=JSON.parse(await fs.readFile(path.join(builtin,'manifest.json'),'utf8'));
  for(const c of m.clips??[])if(/^[qn]-[a-f0-9]{20}$/.test(c.id)&&c.file===c.id+'.ogg'&&Number.isFinite(c.seconds)&&c.seconds>0&&c.seconds<30){const file=path.join(builtin,c.file);if((await fs.stat(file)).isFile())index.set(c.id,{file,url:'/art/question-voice/'+c.file,seconds:c.seconds});}
 }catch{}
 try{
  const dir=path.join(privateDir,'question-voice');
  for(const f of await fs.readdir(dir)){const match=/^([qn]-[a-f0-9]{20})\.(ogg|mp3)$/.exec(f);if(!match)continue;const file=path.join(dir,f),stat=await fs.lstat(file);if(stat.isFile()&&stat.size>10&&stat.size<=6*1024*1024){let seconds=0;try{const m=JSON.parse(await fs.readFile(file+'.json','utf8'));seconds=Number.isFinite(m.seconds)?Math.max(0,Math.min(60,m.seconds)):0;}catch{}index.set(match[1],{file,url:'/question-voice/'+f,seconds});}}
 }catch{}
 return index;
}
export async function saveQuestionVoice(dir,id,ext,encoded,duration=0){
 if(!/^[qn]-[a-f0-9]{20}$/.test(id)||!['ogg','mp3'].includes(ext)||typeof encoded!=='string'||encoded.length>8*1024*1024)throw fail('Допустимы MP3 или OGG до 6 МБ.');
 const data=Buffer.from(encoded,'base64');
 if(data.length<16||data.length>6*1024*1024)throw fail('Неверный размер аудио.');
 const ogg=data.toString('ascii',0,4)==='OggS',mp3=data.toString('ascii',0,3)==='ID3'||(data[0]===0xff&&(data[1]&0xe0)===0xe0);
 if(!(ext==='ogg'?ogg:mp3))throw fail('Формат файла не соответствует расширению.');
 const folder=path.join(dir,'question-voice');await fs.mkdir(folder,{recursive:true});
 const file=path.join(folder,id+'.'+ext);await fs.writeFile(file,data,{mode:0o600});
 const seconds=Number.isFinite(duration)?Math.max(0,Math.min(60,duration)):0;await fs.writeFile(file+'.json',JSON.stringify({seconds}),{mode:0o600});
 return {file,url:'/question-voice/'+id+'.'+ext,seconds};
}
