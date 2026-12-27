/* Original winter-hotel lock deduction. No private answer is necessary:
   the visible key characteristics determine mechanical compatibility. */
export const KEYLOCK_ROOM=Object.freeze({
 id:'logic',name:'Номер без ключа',tag:'Дедукция',prop:'key',intro:'Сторож оставил связку из пяти ключей. На четырёх замках отмечены требования к форме кольца, длине и зубьям. Распределите ключи по замкам: каждый можно использовать только один раз. Лишний оставьте на стойке.',
 criterion:'60 очков за каждый совместимый ключ. Все четыре замка — 240 очков и спасение. Скорость не влияет.'
});
export const KEYLOCK_FEATURES=Object.freeze([Object.freeze(['Круг','Квадрат','Ромб']),Object.freeze(['Короткий','Длинный']),Object.freeze(['1 зуб','2 зуба','Развилка'])]);
const labels=['Связка у стойки ночного сторожа','Пропуск в Мучной двор','Кладовая у пожарной каланчи','Запасной номер у вокзала','Комната архивариуса Старой биржи','Служебное крыло у театра','Дежурный кабинет на Стоялой','Последний номер над Волгой','Шкаф ключей с Соборной площади','Ключи для гостей у Красной площади','Старая связка у Дерунова','Номер до первого января'];
// Authored non-isomorphic compatibility graphs: keys [bow,stem,bit],
// lock conditions [feature,value]. Every board has one complete matching,
// >=2 ambiguous locks and at least one forced lock. Decoy shares clues but
// fits no entire lock. A compatible full assignment is the only success test.
const raw=[
 [[[0,0,0],[1,0,1],[0,1,0],[2,1,1],[0,1,2]],[[[0,0],[1,1]],[[0,0],[1,0]],[[0,0],[2,0]],[[0,2],[2,1]]]],
 [[[0,1,2],[1,1,2],[1,0,1],[1,1,0],[0,0,2]],[[[0,1],[1,0]],[[1,1]],[[1,1],[2,2]],[[0,0],[1,1]]]],
 [[[1,0,0],[1,1,0],[2,0,1],[2,1,1],[0,0,1]],[[[0,1]],[[1,1],[2,0]],[[1,0],[2,1]],[[0,0],[1,0]]]],
 [[[2,1,0],[0,1,0],[0,1,2],[1,1,2],[1,1,0]],[[[0,1],[1,1]],[[1,1],[2,2]],[[0,1],[2,2]],[[0,2]]]],
 [[[0,0,0],[0,1,0],[2,1,2],[1,1,1],[0,1,1]],[[[1,1]],[[1,1],[2,0]],[[0,2],[2,2]],[[0,0],[1,1]]]],
 [[[1,0,1],[1,1,1],[1,1,2],[2,1,0],[1,0,2]],[[[0,1],[2,1]],[[0,1],[2,2]],[[1,1],[2,2]],[[0,1],[1,1]]]],
 [[[0,0,1],[0,1,1],[1,0,1],[0,0,2],[1,0,2]],[[[0,0],[2,2]],[[0,0]],[[0,0],[1,0]],[[1,0],[2,2]]]],
 [[[2,0,2],[2,1,1],[2,0,1],[1,1,2],[0,1,1]],[[[0,2],[2,2]],[[1,1],[2,1]],[[0,2],[1,0]],[[0,2]]]],
 [[[2,0,2],[1,0,2],[0,0,2],[0,1,0],[1,0,0]],[[[0,0]],[[1,0],[2,2]],[[0,0],[2,2]],[[0,2],[1,0]]]],
 [[[1,1,0],[0,1,1],[0,0,1],[1,0,1],[2,1,1]],[[[0,0]],[[0,1],[1,0]],[[1,0],[2,1]],[[1,1],[2,1]]]],
 [[[2,0,2],[1,1,1],[2,1,2],[2,0,0],[2,1,0]],[[[0,2],[2,0]],[[1,1]],[[0,2],[1,1]],[[1,0],[2,0]]]],
 [[[0,0,1],[0,1,1],[2,1,2],[1,1,0],[2,0,0]],[[[1,1]],[[1,1],[2,0]],[[0,2],[2,2]],[[0,0],[2,1]]]]
];
export const KEYLOCK_VARIANTS=Object.freeze(raw.map(([keys,locks],i)=>Object.freeze({id:'logic-'+String(i+1).padStart(2,'0'),label:labels[i],keys:Object.freeze(keys.map(Object.freeze)),locks:Object.freeze(locks.map(x=>Object.freeze(x.map(Object.freeze))))})));
const shuffle=(xs,rng)=>{const a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.max(0,Math.min(i,Math.floor(rng()*(i+1))));[a[i],a[j]]=[a[j],a[i]];}return a;};
const fail=message=>{const e=new Error(message);e.status=e.statusCode=400;throw e;};
const keyTags=['А','Б','В','Г','Д'];
export function keyFits(key,lock){return Boolean(key&&lock&&lock.rules.every(([feature,value])=>key.shape[feature]===value));}
export function createKeyLock(variant,rng=Math.random){
 const v=variant===undefined?KEYLOCK_VARIANTS[Math.floor(rng()*KEYLOCK_VARIANTS.length)]:KEYLOCK_VARIANTS.find(x=>x.id===(typeof variant==='string'?variant:variant.id));
 if(!v)fail('Неизвестный вариант связки.');
 // Permute the concrete visible shapes and placement; graph invariants hold.
 const features=KEYLOCK_FEATURES.map(f=>shuffle(f.map((_,i)=>i),rng));
 const keys=shuffle(v.keys,rng).map((shape,i)=>({id:'k'+i,label:keyTags[i],shape:shape.map((n,j)=>features[j][n])}));
 const locks=shuffle(v.locks,rng).map((rules,i)=>({id:'l'+i,label:String(i+1),rules:rules.map(([f,n])=>[f,features[f][n]])}));
 return {kind:'keylock',variantId:v.id,label:v.label,prompt:'Четыре замка. Один ключ на каждый. Совместите все отметки.',keys,locks};
}
export function keyLockPublic(d){return {kind:'keylock',variantId:d.variantId,label:d.label,prompt:d.prompt,keys:d.keys.map(k=>({id:k.id,label:k.label,shape:[...k.shape]})),locks:d.locks.map(l=>({id:l.id,label:l.label,rules:l.rules.map(x=>[...x])}))};}
export function validateKeyLockAnswer(d,value){
 if(!Array.isArray(value)||value.length!==d.locks.length)fail('Распределите ключи по четырём замкам.');
 const assigned=Array.from(value),ids=assigned.filter(x=>x!==null);if(ids.some(id=>typeof id!=='string'||!d.keys.some(k=>k.id===id))||new Set(ids).size!==ids.length)fail('Один ключ можно использовать только один раз.');
 return assigned;
}
export function evaluateKeyLock(d,value){
 const assigned=validateKeyLockAnswer(d,value),slots=d.locks.map((l,i)=>({lockId:l.id,keyId:assigned[i],fits:keyFits(d.keys.find(k=>k.id===assigned[i]),l)}));
 const matched=slots.filter(x=>x.fits).length;return {slots,matched,good:matched===d.locks.length,points:matched*60};
}
// Forced-choice elimination solves every authored graph from public facts.
export function solveKeyLock(d){
 const slots=Array(d.locks.length).fill(null),used=new Set();
 while(slots.some(x=>x===null)){
  const i=d.locks.findIndex((l,j)=>slots[j]===null&&d.keys.filter(k=>!used.has(k.id)&&keyFits(k,l)).length===1);
  if(i<0)throw new Error('Вариант связки не решается исключением.');
  const key=d.keys.find(k=>!used.has(k.id)&&keyFits(k,d.locks[i]));slots[i]=key.id;used.add(key.id);
 }
 return slots;
}
export function resolveKeyLock(d,answers,players){
 const map=answers instanceof Map?answers:new Map(Object.entries(answers??{}));let witness=null;
 const entries=players.map(p=>{
   if(!map.has(p.id))return {id:p.id,points:0,good:false,reason:'Не успел распределить ключи',answer:null};
   const e=evaluateKeyLock(d,map.get(p.id));
   if(!witness||e.matched>witness.matched)witness={id:p.id,...e};
   return {id:p.id,points:e.points,good:e.good,reason:e.good?'Все замки открылись':'Подошло '+e.matched+' из 4',answer:e.matched+' из 4'};
 });
 const solution=solveKeyLock(d),correct=solution.map((id,i)=>d.locks[i].label+' — '+d.keys.find(k=>k.id===id).label).join(', ');
 return {entries,correct,note:'60 очков за совпавший ключ. Спасение — все четыре замка.',meta:{room:'logic',...keyLockPublic(d),witness,solution}};
}
