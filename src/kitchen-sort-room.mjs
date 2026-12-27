// Kitchen inventory sorting. All rules are visible; the computed selection is private until reveal.
export const KITCHEN_SORT_SECONDS=27;
export const KITCHEN_SORT_ROOM={id:'order',name:'Кухонный переполох',tag:'Сортировка',prop:'order',intro:'На кухне всё перепутали. Отберите продукты и утварь по правилу на экране. Отметьте подходящие предметы на телефоне и отправьте выбор. Не выбирайте остальные.',criterion:'По 25 очков за каждый правильно обработанный предмет. Восемь из десяти и хотя бы один нужный предмет — проход.'};
const stock=[['potato','Картофель'],['carrot','Морковь'],['beet','Свёкла'],['peas','Горошек'],['egg','Яйцо'],['pickle','Огурец'],['herring','Селёдка'],['orange','Мандарин'],['bread','Булочка'],['tea','Чай'],['ladle','Половник'],['napkin','Салфетка']];
// Each row is a stock-taking situation with two printed attributes. Opposite values are
// explicitly present on each label; players need logic, not culinary knowledge.
const variants=[
 ['Оливье к полуночи','Оливье','В другие блюда','Подготовлено','Не готово','both'],
 ['Поставка для мимозы','Для мимозы','Для закусок','Принято','Не принято','both'],
 ['Ночной чай на Волжском мосту','Дежурному','На кухню','Тёплое','Остывшее','both'],
 ['Праздничный стол гостиницы','На стол','В кладовую','Проверено','Не проверено','both'],
 ['Ярмарка на Красной площади','На ярмарку','В запас','Упаковано','Россыпью','both'],
 ['Последний рейс с вокзала','В дорогу','Остаётся','2 порции','1 порция','both'],
 ['Передача на набережную','Для гостей','Для персонала','По списку','Без списка','either'],
 ['Остатки с праздничного ужина','В запас','На стол','Открыто','Закрыто','firstOnly'],
 ['Ревизия перед Новым годом','В холодильник','На полку','Списано','В наличии','firstOnly'],
 ['Готовим закуски к салюту','Для закусок','Для ужина','Порезано','Целиком','both'],
 ['Курьер с двумя пакетами','В пакет А','В пакет Б','Проверено','Не проверено','one'],
 ['Уборка после курантов','Убрать','Оставить','Занято','Свободно','firstOnly'],
];
export const KITCHEN_SORT_VARIANTS=variants.map(([label,yesA,noA,yesB,noB,mode],i)=>({id:`order-${String(i+1).padStart(2,'0')}`,label,rules:[{label:yesA,other:noA},{label:mode==='firstOnly'?noB:yesB,other:mode==='firstOnly'?yesB:noB}],mode}));
function shuffle(xs,rng){const a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.max(0,Math.min(i,Math.floor(rng()*(i+1))));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function createKitchenSort(variant,rng=Math.random,players=[]){
 const v=typeof variant==='string'?KITCHEN_SORT_VARIANTS.find(x=>x.id===variant):variant?KITCHEN_SORT_VARIANTS.find(x=>x.id===variant.id):KITCHEN_SORT_VARIANTS[Math.floor(rng()*12)];
 if(!v)throw new Error('Неизвестный вариант кухни.');
 const count=4+Math.max(0,Math.min(2,Math.floor(rng()*3)));
 // Four to six matching labels; all other items are clearly disambiguated by one or both attributes.
 const mode=v.mode==='either'?'either':v.mode==='one'?'one':'both';
 const matches=pair=>mode==='either'?pair.some(Boolean):mode==='one'?pair.filter(Boolean).length===1:pair.every(Boolean);
 const combinations=[[true,true],[true,false],[false,true],[false,false]],yes=combinations.filter(matches),no=combinations.filter(x=>!matches(x));
 const pairs=shuffle([...Array.from({length:count},(_,i)=>yes[i%yes.length]),...Array.from({length:10-count},(_,i)=>no[i%no.length])],rng);
 const items=shuffle(stock,rng).slice(0,10).map(([art,label],i)=>({id:`stock-${i+1}`,art:`kitchen-${art}`,label,tags:pairs[i].map((yes,j)=>yes?v.rules[j].label:v.rules[j].other)}));
 const correct=items.filter((x,i)=>matches(pairs[i])).map(x=>x.id);
 const rules=v.rules.map(r=>r.label);
 const rule=mode==='either'?'Хотя бы одна отметка':mode==='one'?'Ровно одна отметка':'Обе отметки';
 return {kind:'kitchen-sort',variantId:v.id,label:v.label,prompt:`${rule}: «${rules[0]}» и «${rules[1]}».`,rule,rules,mode,items,correct};
}
const visibleItem=i=>({id:i.id,art:i.art,label:i.label,tags:[...i.tags]});
export function kitchenSortPublic(d,phase){return {kind:d.kind,variantId:d.variantId,label:d.label,prompt:d.prompt,rule:d.rule,mode:d.mode,rules:[...d.rules],items:d.items.map(visibleItem)};}
const fail=()=>{const e=new Error('Отметьте каждый предмет не более одного раза.');e.status=e.statusCode=400;throw e;};
export function validateKitchenSort(d,value,player){if(!Array.isArray(value)||value.length>d.items.length||new Set(value).size!==value.length||!value.every(id=>typeof id==='string'&&d.items.some(i=>i.id===id)))fail();return d.items.filter(i=>value.includes(i.id)).map(i=>i.id);}
export function resolveKitchenSort(d,answers,players){
 const map=answers instanceof Map?answers:new Map(Object.entries(answers??{}));
 const classifications=players.map(p=>{
  if(!map.has(p.id))return {id:p.id,selection:null,matched:0,targetHits:0,good:false,submitted:false};
  const selection=validateKitchenSort(d,map.get(p.id),p);
  const matched=d.items.filter(i=>selection.includes(i.id)===d.correct.includes(i.id)).length;
  const targetHits=d.correct.filter(id=>selection.includes(id)).length;
  return {id:p.id,selection,matched,targetHits,good:matched>=8&&targetHits>=1,submitted:true};
 });
 const entries=classifications.map(x=>({id:x.id,points:x.submitted?x.matched*25:0,good:x.good,reason:x.submitted?`${x.matched} из 10${x.good?' · проход':''}`:'Не успел ответить',answer:x.submitted?d.items.filter(i=>x.selection.includes(i.id)).map(i=>i.label):null,matched:x.matched,targetHits:x.targetHits}));
 return {entries,correct:`${d.correct.length} нужных предметов`,note:'Галочкой отмечено, что следовало взять. Проход — 8 из 10, по 25 очков за верную классификацию.',meta:{room:'order',kind:d.kind,label:d.label,rules:[...d.rules],items:d.items.map(visibleItem),correct:[...d.correct],classifications}};
}
