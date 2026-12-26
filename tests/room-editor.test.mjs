import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {builtinPack,normalizePack,normalizeRoomIds,saveQuestionPack,loadQuestionPack} from '../src/question-pack.mjs';
import {rooms} from '../src/content.mjs';
test('старый набор версии 1 и стандартные вопросы сохраняют доступ ко всем комнатам',()=>{
 const {enabledRoomIds,...legacy}=builtinPack();
 assert.deepEqual(normalizePack(legacy).enabledRoomIds,rooms.map(r=>r.id));
 assert.deepEqual(enabledRoomIds,normalizeRoomIds());
 assert.deepEqual(normalizePack(legacy).quiz,normalizePack(builtinPack()).quiz);
 assert.deepEqual(normalizePack(legacy).final,normalizePack(builtinPack()).final);
});
test('набор с одной комнатой сохраняется и загружается без восстановления других',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ny-rooms-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const pack={...builtinPack(),enabledRoomIds:[rooms[0].id]};
 await saveQuestionPack(dir,pack);
 const loaded=await loadQuestionPack(dir);
 assert.equal(loaded.custom,true);
 assert.deepEqual(loaded.pack.enabledRoomIds,[rooms[0].id]);
 assert.deepEqual(normalizePack(pack).quiz,loaded.pack.quiz);
});
test('нельзя сохранить пустой, чужой, повторяющийся или невалидный список комнат',()=>{
 for(const bad of [[],['invalid'],[rooms[0].id,rooms[0].id],null,rooms[0].id,{}]){
   assert.throws(()=>normalizePack({...builtinPack(),enabledRoomIds:bad}),{status:400});
 }
 assert.deepEqual(normalizeRoomIds([rooms[1].id,rooms[0].id]),[rooms[0].id,rooms[1].id]);
});
test('локальный редактор возвращает каталог и сохраняет одну комнату через API',async t=>{
 const {createServer}=await import('../src/server.mjs');
 const dir=await mkdtemp(path.join(tmpdir(),'ny-room-editor-api-'));
 const s=await createServer({host:'127.0.0.1',port:0,contentDir:dir});
 t.after(async()=>{await s.close();await rm(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+s.port;
 const editor=await (await fetch(base+'/editor')).text();
 assert.match(editor,/id="rooms-tab"/);
 const data=await (await fetch(base+'/api/editor/bank')).json();
 assert.deepEqual(data.roomCatalog.map(r=>r.id),rooms.map(r=>r.id));
 assert.ok(data.roomCatalog.every(r=>Array.isArray(r.variants)&&r.variants.length>=10&&r.variants.every(v=>v.id&&v.label)));
 assert.deepEqual(data.pack.enabledRoomIds,rooms.map(r=>r.id));
 const post=body=>fetch(base+'/api/editor/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await post({...data.pack,enabledRoomIds:[]})).status,400);
 assert.equal((await post({...data.pack,enabledRoomIds:[rooms[0].id]})).status,200);
 assert.deepEqual((await (await fetch(base+'/api/editor/bank')).json()).pack.enabledRoomIds,[rooms[0].id]);
 assert.ok(s.game.enabledRoomIds.includes(rooms[0].id));
 assert.equal(s.game.enabledRoomIds.length,1);
});
