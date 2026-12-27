import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {Game} from '../src/game.mjs';
import {createServer} from '../src/server.mjs';
import {DEFAULT_AVATARS} from '../src/avatar-pack.mjs';
import {validHat,validDetail,HATS,DETAILS,wardrobeGeometry,wardrobeLayers,wardrobePicker,puppetAnchor} from '../public/wardrobe.js';
import {celSpec} from '../public/puppet-cels.js';
import {EFFECTS} from '../public/story.js';
const moods=['calm','thinking','answered','happy','sad'];
const pathArt=name=>new URL('../public/art/'+name+'.webp',import.meta.url);
const flat=p=>({avatar:p.avatar,hat:p.hat,detail:p.detail,name:p.name});
function rotate(x,y,cx,cy,angle,dy=0){const r=angle*Math.PI/180;return [cx+(x-cx)*Math.cos(r)-(y-cy)*Math.sin(r),cy+(x-cx)*Math.sin(r)+(y-cy)*Math.cos(r)+dy];}
function bounds(v,c){const points=[];for(const x0 of [v.x,v.x+v.width])for(const y0 of[v.y,v.y+v.height]){let x=x0,y=y0;if(v.transform){const [tx,ty,angle]=v.transform.match(/-?[\d.]+/g).map(Number);[x,y]=rotate(x,y,0,0,angle);x+=tx;y+=ty;}points.push(rotate(x,y,180,456,c.angle,c.dy));}return points;}

test('40 новых поз имеют отдельные изображения и общий размер арт-холста',async()=>{
 for(let id=1;id<=8;id++){
  const hashes=new Set();for(const mood of moods){const b=await fs.readFile(pathArt(`avatar-${String(id).padStart(2,'0')}-${mood}`));assert.equal(b.subarray(8,12).toString(),'WEBP');assert.equal(b.subarray(12,16).toString(),'VP8X');assert.equal(b.readUIntLE(24,3)+1,360);assert.equal(b.readUIntLE(27,3)+1,480);hashes.add(crypto.createHash('sha256').update(b).digest('hex'));}
  assert.equal(hashes.size,5,`кукла ${id} должна иметь именно разные позы`);
  const atlas=await fs.readFile(pathArt(`motion/puppet-${String(id).padStart(2,'0')}`));assert.equal(atlas.readUIntLE(24,3)+1,1260);assert.equal(atlas.readUIntLE(27,3)+1,1200);
 }
 for(const a of ['wearable-02-cap','wearable-02-left','wearable-02-right','wearable-08-band','wearable-08-left','wearable-08-right'])assert.ok((await fs.stat(pathArt(a))).size>1000);
});
test('крепление и экипировка внутри игрового холста во всех позах и трёх кадрах',()=>{
 for(let id=1;id<=8;id++)for(const mood of moods)for(const col of[0,3,6]){
  const anchor=puppetAnchor(id,mood,col);assert.ok(anchor.x>20&&anchor.x<340&&anchor.y>10&&anchor.y<430);
  for(const h of HATS)for(const d of DETAILS){const g=wardrobeGeometry({avatar:id,hat:h.id,detail:d.id},mood,col);assert.deepEqual(g.pin,anchor);for(const v of g.items){assert.ok(v.width>0&&v.height>0);for(const [x,y] of bounds(v,celSpec(mood,col)))assert.ok(x>=-1&&x<=361&&y>=-1&&y<=481,`${id} ${mood} cel ${col} gear ${v.id}/${v.slot}: ${x},${y}`);}}
 }
 assert.equal(puppetAnchor(9),null);assert.equal(wardrobeLayers({avatar:9,hat:1,detail:7}),'');
 const markup=wardrobeLayers({avatar:1,hat:8,detail:6},'happy');assert.match(markup,/wearable-back/);assert.match(markup,/wearable-front/);assert.match(markup,/wearable-08-band-body-01\.webp/);assert.match(markup,/wearable-08-left-body-01\.webp/);assert.match(markup,/wearable-06-front-body-01\.webp/);
 assert.match(wardrobePicker({avatar:1,hat:8,detail:6}),/data-hat="8" aria-pressed="true"/);
 assert.ok(validHat(8)&&!validHat('8')&&validDetail(5)&&!validDetail(8));
});
test('Каждая форма имеет отдельные выкройки; линзы и воротник физически независимы',async()=>{
 const patterns=['wearable-01','wearable-03','wearable-04','wearable-02-cap','wearable-02-left','wearable-02-right','wearable-08-band','wearable-08-left','wearable-08-right','wearable-05','wearable-06-back','wearable-06-front'];
 for(const prefix of patterns){const hashes=new Set();for(let id=1;id<=8;id++){const b=await fs.readFile(pathArt(prefix+'-body-'+String(id).padStart(2,'0')));assert.ok(b.length>100);hashes.add(crypto.createHash('sha256').update(b).digest('hex'));}assert.equal(hashes.size,8,prefix);}
 for(let id=1;id<=8;id++)for(const mood of moods)for(const col of[0,3,6]){
  const glasses=wardrobeGeometry({avatar:id,hat:0,detail:7},mood,col).items;
  assert.equal(glasses.length,3);const l=glasses.find(x=>x.slot==='detail-left'),r=glasses.find(x=>x.slot==='detail-right'),b=glasses.find(x=>x.slot==='detail-bridge');
  const lx=l.x+l.width*80/146,rx=r.x+r.width*66/146;assert.ok(lx<0&&rx>0&&Math.abs(lx+rx)<.01);assert.ok(b.x>lx&&b.x+b.width<rx);assert.equal(l.transform,r.transform);
  const scarf=wardrobeGeometry({avatar:id,hat:0,detail:6},mood,col).items;assert.deepEqual(scarf.map(v=>v.layer),['back','front']);assert.equal(scarf[0].x,scarf[1].x);assert.equal(scarf[0].width,scarf[1].width);
 }
 for(const a of ['wearable-07-left','wearable-07-right','wearable-07-bridge'])assert.ok((await fs.stat(pathArt(a))).size>100);
});
test('нейтральное принятие ответа отличается от раздумья, шарф не меняет размер',()=>{
 for(const id of [1,2,3,6,8]){
  const p={avatar:id,hat:2,detail:6};
  const thinking=wardrobeGeometry(p,'thinking',6),ready=wardrobeGeometry(p,'answered',6),accent=wardrobeGeometry(p,'answered',3);
  assert.notDeepEqual(thinking.pin,ready.pin);assert.notDeepEqual(ready.pin,accent.pin);
  const neck=g=>g.items.find(i=>i.id===6);assert.equal(neck(thinking).width,neck(ready).width);assert.equal(neck(ready).width,neck(accent).width);
  assert.equal(celSpec('answered',0).pose,'thinking');assert.equal(celSpec('answered',3).pose,'answered');assert.equal(celSpec('answered',6).pose,'answered');
  assert.ok(celSpec('answered',3).dy<0);
 }
});
test('личные значки используют новый реквизит театра',async()=>{
 assert.equal(EFFECTS.echo.asset,'prop-room-mask');
 const assets=Object.values(EFFECTS).map(e=>e.asset);
 assert.deepEqual(assets,['ornament-10','ornament-08','prop-frost','prop-room-mask']);
 for(const a of assets)assert.ok((await fs.stat(pathArt(a))).size>1000);
});
test('гардероб меняется атомарно, эксклюзивный герой и личные аватары корректны',()=>{
 const g=new Game({avatars:[...DEFAULT_AVATARS,{id:9,label:'Свой герой'}]});
 const a=g.join({name:'Первый',avatar:1}),b=g.join({name:'Второй',avatar:2});
 g.edit(a.token,{hat:8,detail:7});const before=flat(g.who(a.token)),version=g.version;
 assert.throws(()=>g.edit(a.token,{name:'Подмена',avatar:3,hat:999}));assert.deepEqual(flat(g.who(a.token)),before);assert.equal(g.version,version);
 assert.throws(()=>g.edit(a.token,{avatar:2,hat:1}));assert.deepEqual(flat(g.who(a.token)),before);
 assert.throws(()=>g.edit(a.token,{avatar:9,detail:7}));assert.deepEqual(flat(g.who(a.token)),before);
 g.edit(a.token,{avatar:3});assert.deepEqual(flat(g.who(a.token)),{name:'Первый',avatar:3,hat:8,detail:7});
 g.edit(a.token,{avatar:9});assert.deepEqual(flat(g.who(a.token)),{name:'Первый',avatar:9,hat:0,detail:0});
 assert.throws(()=>g.edit(a.token,{hat:1}));g.edit(a.token,{avatar:4,hat:2,detail:6});
 const re=g.join({token:a.token});assert.equal(re.playerId,a.playerId);assert.equal(re.reconnected,true);assert.equal(g.publicState().players.find(p=>p.id===a.playerId).hat,2);assert.equal(g.publicState(a.token).players[0].detail,6);
 g.reset(a.token);assert.equal(g.who(a.token).detail,6);g.start(a.token);assert.throws(()=>g.edit(a.token,{hat:0}));assert.equal(g.who(a.token).hat,2);
});
test('реальный HTTP join/edit/state/reconnect отражает аксессуары на телевизоре и телефоне',async t=>{
 const svc=await createServer({host:'127.0.0.1',port:0});t.after(()=>svc.close());const base='http://127.0.0.1:'+svc.port;
 const post=(path,b)=>fetch(base+'/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});
 const a=await post('join',{name:'Зритель',avatar:1}).then(r=>r.json());await post('join',{name:'Гость',avatar:2});
 assert.equal((await post('edit',{token:a.token,hat:2,detail:6})).status,200);
 const state=()=>fetch(base+'/api/state').then(r=>r.json());let s=await state();const p=s.players.find(x=>x.id===a.playerId);assert.equal(p.hat,2);assert.equal(p.detail,6);
 assert.equal((await post('edit',{token:a.token,avatar:3,hat:99})).status,400);assert.deepEqual(flat((await state()).players.find(x=>x.id===a.playerId)),flat(p));
 const re=await post('join',{token:a.token}).then(r=>r.json());assert.equal(re.reconnected,true);
 const phone=await fetch(base+'/api/state?token='+a.token).then(r=>r.json());assert.equal(phone.me.id,a.playerId);assert.deepEqual(flat(phone.players.find(x=>x.id===a.playerId)),flat(p));
 for(const asset of ['wardrobe.js','puppet-motion.js','puppets-new.css','art/wearable-02-cap.webp','art/wearable-08-band.webp','art/puppet-frost-fx.svg'])assert.equal((await fetch(base+'/'+asset)).status,200,asset);
});
