import fs from 'node:fs/promises';
import path from 'node:path';
export const DEFAULT_AVATARS=Object.freeze(Array.from({length:8},(_,i)=>Object.freeze({id:i+1,label:['Капля','Пышка','Ёлочка','Кубик','Ушастик','Снежок','Рыжик','Клевер'][i]})));
export const MOODS=['calm','thinking','answered','happy','sad'];
// Optional local folder, never downloaded or uploaded by the app.
export async function loadAvatarPack(dir){
 const avatars=[...DEFAULT_AVATARS],files=new Map();
 if(!dir)return {avatars,files};
 try{
  const manifestPath=path.join(dir,'manifest.json');
  if((await fs.stat(manifestPath)).size>32768)return {avatars,files};
  const manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'));
  if(manifest.version!==1||!Array.isArray(manifest.characters))return {avatars,files};
  for(const entry of manifest.characters.slice(0,16)){
   const id=entry?.id,label=typeof entry?.label==='string'?entry.label.trim():'';
   if(!Number.isInteger(id)||id<9||id>24||!label||label.length>24||avatars.some(x=>x.id===id)||/[\u0000-\u001f]/u.test(label))continue;
   const sprites=new Map();
   for(const mood of MOODS){
    const name='avatar-'+String(id).padStart(2,'0')+'-'+mood+'.webp',filename=path.join(dir,name);
    try{
     const stat=await fs.lstat(filename);
     if(!stat.isFile()||stat.size<12||stat.size>2*1024*1024)continue;
     const data=await fs.readFile(filename);
     if(data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP')sprites.set(name,data);
    }catch{}
   }
   const calm=sprites.get('avatar-'+String(id).padStart(2,'0')+'-calm.webp');
   if(!calm)continue;
   for(const mood of MOODS){const name='avatar-'+String(id).padStart(2,'0')+'-'+mood+'.webp';files.set(name,sprites.get(name)??calm);}
   avatars.push({id,label});
  }
 }catch{}
 return {avatars,files};
}
