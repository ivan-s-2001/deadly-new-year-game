import {EXTRA_VARIANTS} from './extra-rooms.mjs';
const variant=(room,i,label,data)=>({id:room+'-'+String(i+1).padStart(2,'0'),label,...data});
const make=(room,rows)=>rows.map(([label,...data],i)=>variant(room,i,label,{data}));
const names=['Звезда','Колокольчик','Шишка','Снеговик','Домик','Снежинка','Шар','Мандарин','Конфета','Варежка','Ключ','Фонарик'];
const signals=['Колокол','Фонарь','Ключ','Звезда','Шар'];
const memory=
 make('memory',[
 ['Старая ёлка', [0,1,2,3,4,5],0], ['Украшения из архива',[1,6,9,10,7,5],1], ['Гирлянда погасла',[2,10,8,7,0,9],2], ['Пропуск к воротам',[11,9,4,1,10,3],3],
 ['Запечатанная опись',[5,3,6,0,8,7],4], ['Праздничный склад',[10,9,7,4,2,11],5], ['Ёлка из столовой',[7,8,1,6,5,4],0], ['Запись в описи',[6,11,3,10,0,8],1],
 ['Следы у ёлки',[9,1,4,8,11,2],2], ['Снятый экспонат',[0,5,2,10,7,6],3], ['Дежурный инвентарь',[4,7,11,3,1,9],4], ['Полночь в кладовой',[8,2,9,6,3,0],5],
 ]);
const boxes=make('boxes',[
 ['Подарки сотрудников',[120,240,360]],['Дефицит подарков',[150,260,400]],['Упаковка без маркировки',[100,220,420]],['Запоздалый рейс',[180,240,480]],
 ['Склад профкома',[240,150,360]],['Три конфиската',[420,120,240]],['Лишняя коробка',[300,180,480]],['Ёлка для персонала',[200,360,120]],
 ['Резерв Деда Мороза',[350,130,480]],['Призы за путёвку',[480,240,160]],['Угон подарочного мешка',[110,450,280]],['Секретный фонд',[260,520,180]],
 ]);
// Capacity bands remain fair with 2–8 participants (all can choose 1; all choosing 3 overloads).
const risk=make('risk',[
 ['Первый розжиг',.2],['Труба подо льдом',.3],['Запасная батарея',.4],['Котёл № 2',.5],['Дежурная смена',.6],['Шум в трубе',.7],['Старая задвижка',.8],['Авральный ремонт',.9],['Обратная тяга',1],['Зимний запас',1.2],['Перемёрзший склад',1.4],['Последний розжиг',1.6],
 ]);
const signal=make('signal',[
 ['Сигнал диспетчера',[0,1,2,3,4],1],['Шорох из эфира',[2,4,0,1,3],2],['Запись станции',[1,0,4,3,2],3],['Пурга глушит эфир',[4,3,2,0,1],1],
 ['Отмена рейса',[3,1,4,2,0],2],['Служебное радио',[2,3,1,4,0],3],['Побитый приёмник',[1,4,3,0,2],1],['Голос сторожа',[0,3,1,4,2],2],
 ['Контрольная частота',[4,1,0,2,3],3],['Сигнал из гаража',[3,2,4,1,0],1],['Радиограмма после полуночи',[2,0,3,4,1],2],['Последнее сообщение',[1,3,0,2,4],3],
 ]);
const auction=make('auction',[
 ['Путёвка на автобус',420],['Снежный чайник',500],['Запасные валенки',580],['Ключ из архива',360],['Билет в январь',440],['Термос сторожа',460],
 ['Серебряный звонок',480],['Золотая варежка',520],['Сейф с мандаринами',540],['Резервный аккумулятор',560],['Последний самовар',600],['Пропуск на выезд',640],
 ]);
const unique=make('unique',[
 ['Правое крыло',0,1],['Левое крыло',1,11],['Служебные номера',2,21],['Архив',0,31],
 ['Закрытый корпус',1,41],['Крыло сторожа',2,51],['Старые номера',0,61],['Заснеженная веранда',1,71],
 ['Номера с привидениями',2,81],['Номера для комиссии',0,91],['Подсобные двери',1,101],['Последний коридор',2,111],
 ]);
export const DYNAMIC_VARIANTS={memory,boxes,risk,signal,auction,unique};
function shuffle(r,items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
// Не меняется после ответа: заранее подбираем фонды трёх подарков под
// размер компании. Идеальное распределение всегда позволяет спастись всем;
// если гости выбирают одну коробку, конфликт по-прежнему наказывается.
export function fitGiftValues(values,playerCount,minShare=120){
 const result=[...values],n=Math.max(2,Math.min(8,Number(playerCount)||2));
 const capacity=()=>result.reduce((sum,value)=>sum+Math.floor(value/minShare),0);
 while(capacity()<n){
  const next=result.map((value,i)=>({i,raise:minShare-value%minShare})).sort((a,b)=>a.raise-b.raise||a.i-b.i)[0];
  result[next.i]+=next.raise;
 }
 return result;
}
export function makeConfiguredChallenge(roomId,variant,rng=Math.random,players=[]){
 const options=DYNAMIC_VARIANTS[roomId];
 if(!options)throw new Error('Неизвестная динамическая комната.');
 const v=typeof variant==='string'?options.find(x=>x.id===variant):variant??options[Math.floor(rng()*options.length)];
 if(!v||!options.some(x=>x.id===v.id))throw new Error('Неизвестный вариант.');
 const d=v.data,base={variantId:v.id,label:v.label};
 switch(roomId){
 case'memory':{const shown=d[0].map(i=>names[i]),removed=shown[d[1]];return {...base,preview:shown,remaining:shown.filter(x=>x!==removed),remainingSlots:shown.flatMap((label,index)=>label===removed?[]:[{label,index}]),choices:shuffle(rng,[removed,...shuffle(rng,names.filter(x=>!shown.includes(x))).slice(0,3)]),correct:removed,prompt:'Какое украшение исчезло с ёлки?'};}
 case'boxes':return {...base,choices:fitGiftValues(d[0],players.length).map((value,i)=>({id:'abc'[i],label:['Синяя коробка','Золотая коробка','Красная коробка'][i],value})),prompt:'Выберите коробку. Её очки разделятся между всеми, кто выбрал её. Доля от 120 очков спасает тепло.'};
 case'risk':{const n=Math.max(2,players.length),capacity=n+Math.max(1,Math.min(2*n-1,Math.round(n*d[0])));return {...base,choices:[1,2,3],capacity,prompt:'Возьмите 1, 2 или 3 жетона тепла. Если суммарно превышен лимит, рискнувшие проиграют.'};}
 case'signal':{const seq=d[0].map(i=>signals[i]);return {...base,signals:seq,target:seq[d[1]],interval:2200,lead:1200,prompt:'Когда радио покажет символ «'+seq[d[1]]+'», нажмите «Поймал сигнал».'};}
 case'auction':return {...base,choices:[0,1,2,3,4,5],prize:d[0],prompt:'Победит наибольшая неповторившаяся ставка от 1 до 5. Первый жетон бесплатный, каждый следующий стоит 40 очков. Платит только победитель. 0 — пропуск.'};
 case'unique':{const n=Math.max(2,players.length),count=Math.min(8,n+d[0]);return {...base,choices:Array.from({length:count},(_,i)=>d[1]+i),prompt:'Выберите номер двери. Награду получают только те, чью дверь не выбрал никто другой.'};}
 default:throw new Error('Неизвестная комната.');
 }
}
export function createRoomVariants(banks){
 const raw=Object.fromEntries(Object.entries(banks).map(([id,list])=>[id,list.map((x,i)=>variant(id,i,x.prompt??x.clue??x.term??x.text,{item:x}))]));
 return {...raw,...DYNAMIC_VARIANTS,...EXTRA_VARIANTS};
}
