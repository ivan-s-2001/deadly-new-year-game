/* Original physical wire puzzle. Every authored layout has a valid path, but
   any actual reciprocal path to the exit bulb wins, not one hidden solution. */
export const GARLAND_ROOM={id:'garland',name:'Мастерская гирлянд',tag:'Цепь',prop:'garland',intro:'Проводка погасла. Поворачивайте плитки на телефоне и соедините вход питания слева с праздничной звездой справа. Путь может ветвиться; важен непрерывный контакт.',criterion:'Звезда загорелась: 250 очков. Незавершённая цепь даёт до 125 очков, но не возвращает тепло.'};
// 4×4, index = row*4+col. Every path enters left and exits right.
const raw=[
 ['Провод у витрины',[0,1,5,4,8,9,10,14,15]],['Снег на проводе',[4,5,1,2,6,10,9,13,14,15]],['Старая коробка',[8,9,5,6,2,3]],['Звезда у окна',[12,8,9,10,6,5,1,2,3]],['Медный контакт',[0,4,5,6,10,14,15]],['Последний фонарь',[4,0,1,2,6,7,11,15]],['Короткая петля',[12,13,9,5,6,10,11]],['Уличная гирлянда',[8,4,0,1,5,9,10,6,7]],['Подарочная звезда',[0,1,2,6,5,9,13,14,15]],['Старый плафон',[4,5,9,8,12,13,14,10,11]],['Свет над Волгой',[12,8,4,5,6,2,3,7,11]],['Полночная линия',[8,9,13,14,10,6,5,1,2,3]]
];
export const GARLAND_VARIANTS=Object.freeze(raw.map(([label,path],i)=>Object.freeze({id:`garland-${String(i+1).padStart(2,'0')}`,label,path:Object.freeze(path)})));
export const PORT={N:1,E:2,S:4,W:8};
const canonical={straight:5,elbow:3,tee:7,cross:15};
const dirs=[[-1,0,1,4],[0,1,2,8],[1,0,4,1],[0,-1,8,2]];
const rot=(mask,r)=>{r=((r%4)+4)%4;return ((mask<<r)|(mask>>(4-r)))&15;};
export const garlandMask=(tile,r=tile.rotation)=>rot(canonical[tile.type],r);
const direction=(a,b)=>{const dr=Math.floor(b/4)-Math.floor(a/4),dc=b%4-a%4;const d=dirs.find(x=>x[0]===dr&&x[1]===dc);if(!d)throw new Error('Несмежные плитки.');return d[2];};
const chooseType=mask=>Object.keys(canonical).find(t=>Array.from({length:4},(_,r)=>rot(canonical[t],r)).includes(mask));
const orientation=(type,mask)=>Array.from({length:4},(_,r)=>r).find(r=>rot(canonical[type],r)===mask);
const fail=message=>{const e=new Error(message);e.status=e.statusCode=400;throw e;};
export function validateGarlandAnswer(d,value){if(!Array.isArray(value)||value.length!==16||!value.every(v=>Number.isInteger(v)&&v>=0&&v<=3))fail('Передайте положение каждой из 16 плиток.');return [...value];}
export function evaluateGarland(d,value){
 const rotations=validateGarlandAnswer(d,value),masks=d.tiles.map((t,i)=>garlandMask(t,rotations[i])),seen=new Set(),parent=new Map(),queue=[];
 if(masks[d.source]&PORT.W){seen.add(d.source);queue.push(d.source);}
 while(queue.length){const i=queue.shift(),row=Math.floor(i/4),col=i%4;for(const [dr,dc,p,q] of dirs){const r=row+dr,c=col+dc;if(r<0||r>=4||c<0||c>=4||!(masks[i]&p))continue;const j=r*4+c;if(!(masks[j]&q)||seen.has(j))continue;seen.add(j);parent.set(j,i);queue.push(j);}}
 const good=seen.has(d.goal)&&Boolean(masks[d.goal]&PORT.E),path=[];if(good){let i=d.goal;for(;;){path.unshift(i);if(i===d.source)break;i=parent.get(i);}}
 return {good,points:good?250:Math.min(125,seen.size*25),powered:[...seen].sort((a,b)=>a-b),path,rotations};
}
export function createGarlandChallenge(variant,rng=Math.random){
 const v=typeof variant==='string'?GARLAND_VARIANTS.find(x=>x.id===variant):variant??GARLAND_VARIANTS[Math.floor(rng()*GARLAND_VARIANTS.length)];if(!v||!GARLAND_VARIANTS.some(x=>x.id===v.id))throw new Error('Неизвестный вариант гирлянды.');
 const path=[...v.path],source=path[0],goal=path.at(-1);if(source%4!==0||goal%4!==3||new Set(path).size!==path.length)throw new Error('Ошибочная разводка.');
 const solution=[],tiles=Array.from({length:16},(_,i)=>{const j=path.indexOf(i);let type,correct;if(j>=0){const mask=(j===0?PORT.W:direction(i,path[j-1]))|(j===path.length-1?PORT.E:direction(i,path[j+1]));type=chooseType(mask);correct=orientation(type,mask);}else{type=['elbow','straight','tee'][(i+source+goal)%3];correct=Math.floor(rng()*4);}solution.push(correct);return {id:i,type,rotation:(correct+1+Math.floor(rng()*3))%4};});
 const d={kind:'garland',variantId:v.id,label:v.label,prompt:'Соедините питание слева со звездой справа.',rows:4,cols:4,source,goal,tiles,solution};if(evaluateGarland(d,tiles.map(x=>x.rotation)).good){const t=tiles[source];while(garlandMask(t)&PORT.W)t.rotation=(t.rotation+1)%4;}
 if(!evaluateGarland(d,solution).good)throw new Error('Гирлянда не имеет решения.');return d;
}
export function garlandPublicData(d){return {kind:'garland',variantId:d.variantId,label:d.label,prompt:d.prompt,rows:4,cols:4,source:d.source,goal:d.goal,tiles:d.tiles.map(t=>({...t}))};}
export function resolveGarlandChallenge(d,answers,players){
 const map=answers instanceof Map?answers:new Map(Object.entries(answers??{}));let best=null;const entries=players.map(p=>{if(!map.has(p.id))return {id:p.id,points:0,good:false,reason:'Не успел собрать цепь',answer:null};const e=evaluateGarland(d,map.get(p.id));if(!best||e.points>best.points)best={id:p.id,...e};return {id:p.id,points:e.points,good:e.good,reason:e.good?'Звезда загорелась':`Контакт: ${e.powered.length} плиток`,answer:e.good?'Цепь собрана':`${e.powered.length} контактов`};});const initial=evaluateGarland(d,d.tiles.map(x=>x.rotation));return {entries,correct:best?.good?'Звезда загорелась':'Нужна непрерывная цепь',note:'Любой непрерывный путь от питания к звезде подходит.',meta:{room:'garland',...garlandPublicData(d),witness:best??{id:null,...initial}}};
}
export function garlandBotAnswer(d,rng=Math.random,skill=.65){return rng()<skill?[...d.solution]:d.tiles.map(()=>Math.floor(rng()*4));}
