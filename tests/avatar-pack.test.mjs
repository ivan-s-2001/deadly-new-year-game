import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DEFAULT_AVATARS,loadAvatarPack} from '../src/avatar-pack.mjs';
import {createServer} from '../src/server.mjs';

test('локальные персонажи опциональны, без папки доступны восемь стандартных',async()=>{
 const p=await loadAvatarPack('/not/a/real/avatar/folder');
 assert.equal(p.avatars.length,8);assert.equal(p.files.size,0);
});
test('личный комплект: выбор, занятые герои, безопасная выдача и запасная реакция',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'avatar-pack-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const bytes=await readFile(new URL('../public/art/avatar-01-calm.webp',import.meta.url));
 await writeFile(path.join(dir,'manifest.json'),JSON.stringify({version:1,characters:[{id:9,label:'Личный герой'},{id:10,label:'Без картинки'},{id:8,label:'Подмена'},{id:9,label:'Дубликат'},{id:25,label:'Вне диапазона'}]}));
 await writeFile(path.join(dir,'avatar-09-calm.webp'),bytes);
 await writeFile(path.join(dir,'secret.txt'),'не выдавать');
 const pack=await loadAvatarPack(dir);
 assert.deepEqual(pack.avatars,[...DEFAULT_AVATARS,{id:9,label:'Личный герой'}]);assert.equal(pack.files.size,5);
 const svc=await createServer({host:'127.0.0.1',port:0,avatarDir:dir});
 t.after(()=>svc.close());
 const url='http://127.0.0.1:'+svc.port;
 const state=await fetch(url+'/api/state').then(r=>r.json());
 assert.equal(state.avatars.length,9);
 assert.deepEqual(Buffer.from(await fetch(url+'/art/avatar-09-happy.webp').then(r=>r.arrayBuffer())),bytes);
 assert.equal((await fetch(url+'/secret.txt')).status,404);
 assert.equal((await fetch(url+'/art/avatar-10-calm.webp')).status,404);
 const a=svc.game.join({name:'Первый',avatar:9}),b=svc.game.join({name:'Второй',avatar:9});
 assert.equal(svc.game.who(a.token).avatar,9);
 assert.equal(svc.game.who(b.token).avatar,1);
 assert.throws(()=>svc.game.edit(b.token,{avatar:9}));
 assert.throws(()=>svc.game.edit(b.token,{avatar:10}));
 svc.game.edit(b.token,{avatar:2});
 assert.equal(svc.game.who(b.token).avatar,2);
});
