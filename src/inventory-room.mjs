/* Original on-screen inventory game. A finite, server-timed stream of real
   objects is viewed by the TV. Phones may keep their own tally, but never
   receive the stream, its future objects or the true count before reveal. */
const ITEM={
 star:{label:'звёзды',name:'Звезда',art:'ornament-01'},
 bell:{label:'колокольчики',name:'Колокольчик',art:'ornament-02'},
 cone:{label:'шишки',name:'Шишка',art:'ornament-03'},
 snowman:{label:'снеговиков',name:'Снеговик',art:'ornament-04'},
 house:{label:'домики',name:'Домик',art:'ornament-05'},
 snow:{label:'снежинки',name:'Снежинка',art:'ornament-06'},
 ball:{label:'шары',name:'Шар',art:'ornament-07'},
 orange:{label:'мандарины',name:'Мандарин',art:'ornament-08'},
 candy:{label:'конфеты',name:'Конфета',art:'ornament-09'},
 mitten:{label:'варежки',name:'Варежка',art:'ornament-10'},
 key:{label:'ключи',name:'Ключ',art:'ornament-11'},
 lantern:{label:'фонарики',name:'Фонарик',art:'ornament-12'}
};
export const INVENTORY_ROOM={id:'estimate',name:'Опись на хлебной бирже',tag:'Наблюдение',prop:'room-book',intro:'Подсчитайте только указанные предметы, пока их проносят через окошко склада. На телефоне есть счётчик, но можно считать и в уме.',criterion:'Точно — 250 очков, промах на один — 180 и спасение; на два — 80 без спасения. Дальше — 0.'};
const rows=[
 ['Подарки с Красной площади','star','bell','cone',7,7,5],
 ['Склад у Волжской набережной','lantern','house','key',8,6,6],
 ['Ёлка Мучного двора','ball','snow','cone',9,8,7],
 ['Опись дежурного вокзала','key','mitten','bell',6,7,6],
 ['Праздничные пакеты','orange','candy','cone',10,7,7],
 ['Украшения у биржи','bell','star','snow',8,8,7],
 ['Метель на Стоялой','mitten','lantern','house',9,7,6],
 ['Запас консьержа','candy','orange','ball',11,8,5],
 ['Коробка декораторов театра','house','snowman','star',7,9,7],
 ['Старые фонари','lantern','bell','key',10,7,8],
 ['Витрина после полуночи','snowman','ball','snow',9,9,7],
 ['Опись последней ночи','snow','star','mitten',12,7,6]
];
export const INVENTORY_VARIANTS=rows.map(([label,target,a,b,n,x,y],i)=>({id:'estimate-'+String(i+1).padStart(2,'0'),label,target,decoys:[a,b],counts:[n,x,y]}));
function shuffle(list,rng){const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function createInventoryChallenge(v,rng=Math.random){
 if(typeof v==='string')v=INVENTORY_VARIANTS.find(x=>x.id===v);
 if(!v||!INVENTORY_VARIANTS.some(x=>x.id===v.id))throw Error('Неизвестный вариант описи');
 const keys=[v.target,...v.decoys],counts=[v.counts[0]+Math.floor(rng()*3)-1,v.counts[1],v.counts[2]],all=shuffle(keys.flatMap((id,i)=>Array(counts[i]).fill(id)),rng);
 const batches=[];for(let i=0;i<all.length;){const n=Math.min(all.length-i,2+Math.floor(rng()*2));batches.push(all.slice(i,i+n));i+=n;}
 const target=all.filter(x=>x===v.target).length;
 const plural={star:'звёзд',bell:'колокольчиков',cone:'шишек',snowman:'снеговиков',house:'домиков',snow:'снежинок',ball:'шаров',orange:'мандаринов',candy:'конфет',mitten:'варежек',key:'ключей',lantern:'фонариков'};
 return {kind:'inventory',variantId:v.id,label:v.label,prompt:'Сколько '+plural[v.target]+' вы насчитали?',target,targetItem:v.target,batches,min:0,max:all.length};
}
export const INVENTORY_LEAD_MS=2000;
export function inventoryDuration(d){return INVENTORY_LEAD_MS/1000+d.batches.length*1.58+.5;}
export function inventoryPublicData(d,phase,elapsed=0,seconds=inventoryDuration(d),isTV=true){
 const common={kind:'inventory',variantId:d.variantId,label:d.label,prompt:d.prompt,targetItem:{...ITEM[d.targetItem]},min:d.min,max:d.max};
 if(phase!=='preview')return common;
 const lead=elapsed<INVENTORY_LEAD_MS;
 if(!isTV)return {...common,lead};
 if(lead)return {...common,lead,batch:null};
 const interval=Math.max(1,(seconds*1000-INVENTORY_LEAD_MS)/d.batches.length),i=Math.max(0,Math.min(d.batches.length-1,Math.floor((elapsed-INVENTORY_LEAD_MS)/interval)));
 return {...common,lead,batch:{index:i,total:d.batches.length,items:d.batches[i].map(k=>({...ITEM[k]})),duration:interval,startMs:INVENTORY_LEAD_MS+i*interval}};
}
export function validateInventoryAnswer(d,value){
 if(typeof value!=='number'||!Number.isInteger(value)||value<d.min||value>d.max)throw Object.assign(Error('Введите целое число в пределах описи.'),{status:400});
 return value;
}
export function resolveInventory(d,answers,players){
 const entries=players.map(p=>{const x=answers.get(p.id);if(x===undefined)return {id:p.id,points:0,good:false,reason:'Не записал число',answer:null};
 const diff=Math.abs(x-d.target);return {id:p.id,points:diff===0?250:diff===1?180:diff===2?80:0,good:diff<=1,reason:diff===0?'Опись сошлась':diff===1?'Расхождение на 1 · спасён':diff===2?'Расхождение на 2':'Расхождение: '+diff,answer:String(x)};});
 return {entries,correct:String(d.target),note:'Провели '+d.target+' предметов «'+ITEM[d.targetItem].name+'». Допустимо отклонение на один.',meta:{room:'estimate',kind:'inventory',count:d.target,targetItem:{...ITEM[d.targetItem]},batches:d.batches.map(row=>row.map(k=>({...ITEM[k]})))}};
}
