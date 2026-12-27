/* Снежный заслон: simultaneous, role-based winter bluff/sabotage.
   The host's wind draw is made before inputs and NEVER returned by public data.
   No client physics or latency affects a successful submission. */
export const SNOWBALL_ROOM=Object.freeze({
 id:'snowball',name:'Снежный заслон',tag:'Хитрость',prop:'snowbank-drift',
 intro:'Под угрозой и замёрзшие выбирают укрытие. Остальные тайно направляют снежок. Погода тоже может устроить сюрприз. Смотрите условия этой сцены на экране.',
 criterion:'Не дать снегу вас застать: укрытие смягчает удар. Бросок приносит очки только если кто-то действительно попался.'
});
const banks={
 drift:{prop:'drift',label:'Сугроб'},bench:{prop:'bench',label:'Лавка'},crate:{prop:'crate',label:'Ящик'},fir:{prop:'fir',label:'Ёлка'},sled:{prop:'sled',label:'Санки'}
};
const v=(i,label,order,cover,maxHit)=>Object.freeze({
 id:'snowball-'+String(i).padStart(2,'0'),label,bankKinds:Object.freeze(order.split(' ')),coverStrength:cover,maxHit
});
/* Meaningful variants: 4 vs 5 shelters, cover 1 vs 2, one or two active
   gusts even in a large group. All rules are displayed before choosing. */
export const SNOWBALL_VARIANTS=Object.freeze([
 v(1,'Метель под ёлкой','drift bench crate fir',1,2),
 v(2,'Тихий снег над двором','bench fir sled drift',1,1),
 v(3,'Плотные сугробы','crate drift fir sled',2,2),
 v(4,'Пять укрытий','sled bench drift crate fir',1,2),
 v(5,'На площади затишье','fir sled crate bench drift',1,1),
 v(6,'Снег слежался','drift crate sled fir bench',2,2),
 v(7,'Задул вечерний ветер','crate bench sled drift',1,2),
 v(8,'Пороша на брусчатке','fir bench drift sled',2,1),
 v(9,'Сугробы у ворот','bench sled crate fir drift',1,2),
 v(10,'Снежная артель','sled drift bench crate',2,2),
 v(11,'Зима укрыла двор','fir crate bench drift sled',2,1),
 v(12,'Последняя метель года','crate fir sled drift bench',1,2),
]);
const safeId=(p)=>typeof p?.id==='string'&&p.id.length>0;
const fail=message=>{const e=new Error(message);e.status=400;e.statusCode=400;throw e;};
const randomIndex=(rng,n)=>Math.max(0,Math.min(n-1,Math.floor(Number(rng())*n)||0));
function shuffled(items,rng){const a=[...items];for(let i=a.length-1;i>0;i--){const j=randomIndex(rng,i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
const snowWord=n=>n===1?'снежок':n>=2&&n<=4?'снежка':'снежков';
const score=Object.freeze({upright:220,coverClear:140,coverHit:100,caught:160});
export function createSnowballChallenge(variant,rng=Math.random,players=[]){
 const selected=variant==null?SNOWBALL_VARIANTS[randomIndex(rng,SNOWBALL_VARIANTS.length)]:SNOWBALL_VARIANTS.find(x=>x.id===(typeof variant==='string'?variant:variant.id));
 if(!selected)fail('Неизвестный вариант снежного заслона.');
 if(players.length<2||players.length>8||players.some(p=>!safeId(p))||new Set(players.map(p=>p.id)).size!==players.length)fail('Нужно от двух до восьми разных гостей.');
 const vulnerable=players.filter(p=>p.atRisk===true||p.sparks===0);
 const allHide=vulnerable.length===0||vulnerable.length===players.length;
 const roles=Object.fromEntries(players.map(p=>[p.id,allHide||p.atRisk===true||p.sparks===0?'hide':'throw']));
 const layout=selected.bankKinds.map((kind,i)=>({id:'b'+i,prop:banks[kind].prop,label:banks[kind].label}));
 // Draw before player choices. Ties use this hidden order; no host RNG
 // or insertion order can alter the result after player submissions.
 const windOrder=shuffled(layout.map(x=>x.id),rng);
 return {kind:'snowball',variantId:selected.id,label:selected.label,
  prompt:'Выберите своё место в снежном дворе. Решение увидим вместе.',
  banks:layout,roles,windOrder,coverStrength:selected.coverStrength,maxHit:selected.maxHit,
  allHide,hideCount:players.filter(p=>roles[p.id]==='hide').length,throwCount:players.filter(p=>roles[p.id]==='throw').length,
  choices:layout.map(x=>({id:x.id,label:x.label}))};
}
export function snowballPublicData(d,phase,player=null){
 if(!d||d.kind!=='snowball')return {};
 const id=typeof player==='string'?player:player?.id;
 // Explicit allowlist. Do not spread role map, RNG draws, votes, occupants,
 // fallback wind zone, player answer, or any result before challengeResult.
 return {kind:d.kind,variantId:d.variantId,label:d.label,prompt:d.prompt,banks:d.banks.map(b=>({...b})),
  coverStrength:d.coverStrength,maxHit:d.maxHit,hideCount:d.hideCount,throwCount:d.throwCount,allHide:d.allHide,
  scoring:{...score},...(id&&Object.hasOwn(d.roles,id)?{role:d.roles[id]}:{})};
}
export function validateSnowballAnswer(d,value,player){
 const id=typeof player==='string'?player:player?.id;
 if(!d||d.kind!=='snowball'||!id||!Object.hasOwn(d.roles,id))fail('Гость не участвует в этом испытании.');
 if(!value||typeof value!=='object'||Array.isArray(value)||!d.banks.some(b=>b.id===value.bank))fail('Выберите одно укрытие.');
 const role=d.roles[id];
 if(value.type!==role)fail('Это действие не соответствует вашей роли.');
 const keys=Object.keys(value);
 if(role==='hide'){
  if(keys.length!==3||!keys.every(x=>['type','bank','cover'].includes(x))||typeof value.cover!=='boolean')fail('Выберите стоять или спрятаться.');
  return {type:'hide',bank:value.bank,cover:value.cover};
 }
 if(keys.length!==2||!keys.every(x=>['type','bank'].includes(x)))fail('Выберите только место броска.');
 return {type:'throw',bank:value.bank};
}
export function resolveSnowballChallenge(d,answers,players){
 const map=answers instanceof Map?answers:new Map(Object.entries(answers??{}));
 const valid=new Map(),votes=new Map(d.banks.map(b=>[b.id,0]));
 for(const p of players){
  if(!map.has(p.id))continue;
  const a=validateSnowballAnswer(d,map.get(p.id),p);
  valid.set(p.id,a);
  if(a.type==='throw')votes.set(a.bank,votes.get(a.bank)+1);
 }
 const submittedThrows=[...valid.values()].filter(a=>a.type==='throw').length;
 const weather=submittedThrows===0;
 if(weather)votes.set(d.windOrder[0],1);
 const cap=Math.min(d.maxHit,submittedThrows>=3?2:1);
 const hitOrder=[...votes.keys()].filter(id=>votes.get(id)>0).sort((a,b)=>votes.get(b)-votes.get(a)||d.windOrder.indexOf(a)-d.windOrder.indexOf(b)).slice(0,cap);
 const hit=new Set(hitOrder),outcomes=new Map(),bankById=new Map(d.banks.map(b=>[b.id,b]));
 for(const p of players){
  const a=valid.get(p.id);if(!a||a.type!=='hide')continue;
  const impacted=hit.has(a.bank),amount=votes.get(a.bank),good=!impacted||a.cover&&amount<=d.coverStrength;
  const points=good?(a.cover?(impacted?score.coverHit:score.coverClear):score.upright):0;
  const reason=good?(impacted?'Укрытие выдержало '+amount+' '+snowWord(amount):a.cover?'Спрятался в тишине':'Снег прошёл мимо'):(a.cover?'Снежный заслон пробит':'Попал под метель');
  outcomes.set(p.id,{id:p.id,points,good,reason,answer:bankById.get(a.bank).label+' · '+(a.cover?'Укрыться':'Стоять')});
 }
 // Warm throwers only earn points for a genuinely caught vulnerable guest.
 const catches=new Set([...outcomes].filter(([,e])=>!e.good).map(([id])=>valid.get(id).bank));
 for(const p of players){
  const a=valid.get(p.id);if(!a||a.type!=='throw')continue;
  const good=hit.has(a.bank)&&catches.has(a.bank);
  outcomes.set(p.id,{id:p.id,points:good?score.caught:0,good,reason:good?'Снежок застал гостя':hit.has(a.bank)?'Все в укрытии':'Снег не долетел',answer:bankById.get(a.bank).label});
 }
 const entries=players.map(p=>outcomes.get(p.id)??{id:p.id,points:0,good:false,reason:'Не успел выбрать',answer:null});
 const meta={room:'snowball',label:d.label,weather,coverStrength:d.coverStrength,maxHit:d.maxHit,hitOrder,
  banks:d.banks.map(b=>({...b,votes:votes.get(b.id),hit:hit.has(b.id),
   occupants:players.filter(p=>valid.get(p.id)?.type==='hide'&&valid.get(p.id)?.bank===b.id).map(p=>({id:p.id,cover:valid.get(p.id).cover,good:outcomes.get(p.id).good})),
   throwers:players.filter(p=>valid.get(p.id)?.type==='throw'&&valid.get(p.id)?.bank===b.id).map(p=>p.id)
  })),roles:players.map(p=>({id:p.id,role:d.roles[p.id]})),submittedThrows,
 };
 const labels=hitOrder.map(id=>bankById.get(id).label).join(', ');
 const note=(weather?'Ветер разыграл снежок: ':'Снег обрушился: ')+labels+'. Укрытие выдерживает '+d.coverStrength+' '+snowWord(d.coverStrength)+'. За бросок начисляются очки только если гость попался.';
 return {entries,correct:null,note,meta};
}
