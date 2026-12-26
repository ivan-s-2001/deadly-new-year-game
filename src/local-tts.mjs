import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {voiceId,nameVoiceId,fullVoiceId,saveQuestionVoice} from './question-pack.mjs';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const resource=fileURLToPath(new URL('../',import.meta.url));
export function speechTask(body){
 const kind=body?.kind==='name'?'name':body?.kind==='full'?'full':'question';
 const text=typeof body?.text==='string'?body.text.trim():'';
 if(!text||text.length>(kind==='name'?24:260)||/[\u0000-\u001f]/u.test(text))throw fail('Введите корректный текст.');
 if(kind==='full'){
  if(!Array.isArray(body.options)||body.options.length<2||body.options.length>6||body.options.some(x=>typeof x!=='string'||!x.trim()||x.length>100||/[\u0000-\u001f]/u.test(x)))throw fail('Заполните все варианты ответов.');
  const options=body.options.map(x=>x.trim());
  return {id:fullVoiceId(text,options),segments:[text,...options.map((x,i)=>['Первый вариант. ','Второй вариант. ','Третий вариант. ','Четвёртый вариант. ','Пятый вариант. ','Шестой вариант. '][i]+x)]};
 }
 return {id:kind==='name'?nameVoiceId(text):voiceId(text),segments:[text]};
}
export class LocalTTS{
 constructor(dir,voices){this.dir=path.join(dir,'voice-engine');this.voices=voices;this.job={status:'idle',message:''};this.worker=null;}
 async ready(){try{const m=JSON.parse(await fs.readFile(path.join(this.dir,'ready.json'),'utf8'));return m.revision==='fd4b254389122332181a7c3db7f27e918eec64e3';}catch{return false;}}
 async status(){return {...this.job,ready:await this.ready()};}
 async command(bin,args,timeout=60*60*1000){return new Promise((ok,reject)=>{let tail='';const p=spawn(bin,args,{cwd:this.dir,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PYTHONUTF8:'1',PYTHONUNBUFFERED:'1'}});this.worker=p;const timer=setTimeout(()=>p.kill(),timeout);p.stdout.on('data',d=>{tail=(tail+d).slice(-2000);const line=d.toString().trim().split(/\r?\n/).at(-1);if(line&&this.job.status==='running')this.job.message=line.slice(0,200);});p.stderr.on('data',d=>{tail=(tail+d).slice(-2000)});p.once('error',e=>{clearTimeout(timer);this.worker=null;reject(e)});p.once('exit',code=>{clearTimeout(timer);this.worker=null;code===0?ok():reject(new Error(tail.split(/\r?\n/).filter(Boolean).at(-1)||'Процесс остановлен.'));});});}
 get python(){return path.join(this.dir,'venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');}
 async begin(kind,body={}){if(this.job.status==='running')throw fail('Дождитесь текущей операции.',409);const task=kind==='render'?speechTask(body):null;if(kind==='render'&&!await this.ready())throw fail('Сначала установите локальный голос.',409);if(this.job.status==='running')throw fail('Дождитесь текущей операции.',409);this.job={status:'running',message:kind==='setup'?'Подготовка локального движка…':'Подготовка озвучки…',id:task?.id??null};this.run(kind,task).catch(e=>{this.job={status:'error',message:('Не удалось завершить: '+String(e.message)).slice(0,260),id:task?.id??null}});return this.status();}
 async run(kind,task){
  await fs.mkdir(this.dir,{recursive:true});
  for(const [from,to] of [['src/tts-worker.py','tts-worker.py'],['narration/qwen-reference.mp3','qwen-reference.mp3'],['narration/qwen-reference.json','qwen-reference.json']])await fs.writeFile(path.join(this.dir,to),await fs.readFile(path.join(resource,from)));
  if(kind==='setup'){
   const bin=process.platform==='win32'?'py':'python3';const args=process.platform==='win32'?['-3.12','-m','venv','venv']:['-m','venv','venv'];
   try{await this.command(bin,args,5*60*1000);}catch{throw new Error('Для установки нужен Python 3.12 (python.org). Установите его и повторите.');}
   this.job.message='Устанавливаем библиотеки синтеза…';
   await this.command(this.python,['-m','pip','install','torch==2.8.0','torchaudio==2.8.0','--index-url','https://download.pytorch.org/whl/cpu']);
   await this.command(this.python,['-m','pip','install','qwen-tts','scipy','numpy','huggingface_hub','librosa','soundfile','imageio-ffmpeg']);
   await this.command(this.python,['tts-worker.py','prepare']);
   this.job={status:'done',message:'Локальный голос установлен. Интернет для озвучки больше не нужен.'};return;
  }
  const work=path.join(this.dir,'job-'+randomBytes(8).toString('hex'));await fs.mkdir(work);
  try{
   const spec=path.join(work,'task.json');await fs.writeFile(spec,JSON.stringify(task),{mode:0o600});
   await this.command(this.python,['tts-worker.py','render',spec]);
   const result=JSON.parse(await fs.readFile(path.join(work,'result.json'),'utf8'));
   const buf=await fs.readFile(path.join(work,'out.ogg'));
   if(!Number.isFinite(result.seconds)||result.seconds<=.2||result.seconds>(task.id.startsWith('n-')?8:60))throw new Error('Некорректная длительность.');
   const asset=await saveQuestionVoice(path.dirname(this.dir),task.id,'ogg',buf.toString('base64'),result.seconds);
   this.voices.set(task.id,asset);this.job={status:'done',message:'Озвучка готова.',id:task.id,url:asset.url};
  }finally{await fs.rm(work,{recursive:true,force:true});}
 }
 close(){this.worker?.kill();}
}
