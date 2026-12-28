// A fictional clockwork exhibit, never a simulation of real railway operation.
// Inspired by the new 1:87 moving model at Rybinsk's passenger station.
export const TRAIN_DISPATCH_SECONDS=30;
export const TRAIN_DISPATCH_ROOM={id:'sequence',name:'Последний игрушечный рейс',tag:'Диспетчерский макет',prop:'train-steam',intro:'На макете три игрушечных поезда делят один тоннель. Назначьте каждому начало движения. Закрашенные деления — время в тоннеле. Не допускайте наложений и попадите в окно прибытия. Можно оставить одну игрушку на месте.',criterion:'70 очков за каждую доставленную игрушку, ещё 40 за все три. Два своевременных рейса спасают тепло.'};
const kinds=[['steam','Паровоз'],['diesel','Тепловоз'],['railbus','Рельсовый автобус']];
// [length, arrival earliest, arrival latest] use a single fictional clock with seven slots.
const raw=[
 ['Модель к открытию',[[2,2,4],[1,4,5],[3,6,7]]],
 ['Последний снег декабря',[[3,3,5],[2,5,7],[1,2,4]]],
 ['Лампы зажглись',[[1,1,3],[3,4,6],[2,6,7]]],
 ['Гости в зале ожидания',[[2,3,5],[3,5,7],[1,1,4]]],
 ['Подарки у платформы',[[2,4,6],[1,1,3],[3,6,7]]],
 ['Гудок перед полуночью',[[3,4,7],[1,1,3],[2,3,5]]],
 ['Рельсовый автобус в метели',[[1,6,7],[2,2,4],[3,5,7]]],
 ['Витрина после экскурсии',[[2,2,3],[3,5,7],[1,4,6]]],
 ['Семь делений часов',[[3,4,6],[2,6,7],[1,1,3]]],
 ['Платформа под гирляндами',[[1,2,4],[2,3,5],[3,6,7]]],
 ['Ночная вахта',[[2,5,7],[3,3,5],[1,4,6]]],
 ['Последний рейс года',[[3,3,6],[1,6,7],[2,4,6]]],
];
export const TRAIN_DISPATCH_VARIANTS=Object.freeze(raw.map(([label,windows],i)=>Object.freeze({id:`sequence-${String(i+1).padStart(2,'0')}`,label,windows:Object.freeze(windows.map(x=>Object.freeze(x)))})));
export function createTrainDispatch(variant,rng=Math.random){const v=variant==null?TRAIN_DISPATCH_VARIANTS[Math.max(0,Math.min(11,Math.floor(rng()*12)))]:TRAIN_DISPATCH_VARIANTS.find(v=>v.id===(typeof variant==='string'?variant:variant.id));if(!v)throw Error('Неизвестный вариант рейса');return {kind:'train-dispatch',variantId:v.id,label:v.label,prompt:'Назначьте время старта трём игрушечным поездам. Тоннель один, окна прибытия разные.',slots:7,trains:kinds.map(([id,label],i)=>({id,label,art:'train-'+id,length:v.windows[i][0],arrival:[...v.windows[i].slice(1)]}))};}
const fail=message=>{throw Object.assign(Error(message),{status:400,statusCode:400})};
export function validateTrainDispatch(d,value){if(!Array.isArray(value)||value.length!==3||!Array.from(value).every((n,i)=>n===null||Number.isInteger(n)&&n>=0&&n+d.trains[i].length<=d.slots))fail('Укажите допустимое начало для каждой игрушки или оставьте её на месте.');return [...value]}
export function evaluateTrainDispatch(d,value){const starts=validateTrainDispatch(d,value),trains=d.trains.map((t,i)=>{const start=starts[i],end=start===null?null:start+t.length;return {...t,start,end,collision:false,inWindow:end!==null&&end>=t.arrival[0]&&end<=t.arrival[1]}});for(let i=0;i<trains.length;i++)for(let j=i+1;j<trains.length;j++){const a=trains[i],b=trains[j];if(a.start!==null&&b.start!==null&&Math.max(a.start,b.start)<Math.min(a.end,b.end))a.collision=b.collision=true;}for(const t of trains)t.delivered=t.inWindow&&!t.collision;const delivered=trains.filter(t=>t.delivered).length;return {trains,delivered,points:delivered*70+(delivered===3?40:0),good:delivered>=2};}
export function trainDispatchPublic(d){return {kind:d.kind,variantId:d.variantId,label:d.label,prompt:d.prompt,slots:d.slots,trains:d.trains.map(t=>({...t,arrival:[...t.arrival]}))};}
export function resolveTrainDispatch(d,answers,players){const map=answers instanceof Map?answers:new Map(Object.entries(answers??{}));const reports=players.map(p=>{const submitted=map.has(p.id);const r=evaluateTrainDispatch(d,submitted?map.get(p.id):[null,null,null]);return {id:p.id,submitted,...r}});const entries=reports.map(r=>({id:r.id,points:r.points,good:r.good,reason:r.submitted?`${r.delivered} из 3 вовремя`:'Не назначил время',answer:r.submitted?r.trains.map(t=>`${t.label}: ${t.start===null?'стоит':String(t.start+1)+'–'+t.end}`):null}));return {entries,correct:'Два из трёх прибывают вовремя',note:'За любой допустимый план — 70 очков за рейс, за три — 250. Наложение останавливает обе игрушки.',meta:{room:'sequence',kind:d.kind,trains:d.trains,slots:d.slots,reports}};}
