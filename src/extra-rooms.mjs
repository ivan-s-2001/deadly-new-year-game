// Original mini-game definitions. Data is private until extraPublicData sanitizes it.
export const EXTRA_ROOMS=[
 {id:'dial',name:'Будка связи',tag:'Код',prop:'dial',intro:'На телефоне высветится код выхода. Запомните цифры, пока линия не оборвалась. После исчезновения введите их в том же порядке.',criterion:'Код целиком и в правильном порядке — 220 очков. Скорость не важна.'},
 {id:'route',name:'Заснеженный двор',tag:'Маршрут',prop:'route',intro:'На плане двора выберите непрерывный путь от входа к воротам. Не ходите по опасным клеткам, по диагонали или обратно в уже пройденную клетку. Уложитесь в лимит шагов.',criterion:'Добраться до ворот в лимит — 250 очков; маршрут может быть любым из допустимых.'},
 {id:'receipt',name:'Касса забытого буфета',tag:'Расчёт',prop:'receipt',intro:'Касса зависла на точной сумме. Выберите несколько позиций, чтобы получить ровно эту сумму. Каждую позицию можно взять один раз.',criterion:'Точная сумма — 250 очков. Других условий нет.'},
];
const item=(room,i,label,data)=>({id:room+'-'+String(i+1).padStart(2,'0'),label,...data});
const dial=[
 ['Код служебной линии','0739'],['Абонент не отвечает','5184'],['Линия к диспетчеру','6042'],['Звонок из запертого номера','9471'],
 ['Переадресация на 1 января','2806'],['Будка подо льдом','3528'],['Звонок из будущего','17064'],['Номер временного пропуска','48205'],
 ['Архив телефонных жалоб','93628'],['Линия последнего автобуса','20573'],['Снег на проводе','74198'],['Последний гудок','52607'],
].map(([label,code],i)=>item('dial',i,label,{code}));
const grid=(rows,maxSteps)=>({rows,maxSteps});
const route=[
 ['Следы у вахты',grid(['S...','.##.','..#.','...G'],6)],
 ['Ёлка во дворе',grid(['S.#.','#...','..#.','.#.G'],8)],
 ['Закрытый каток',grid(['...G','.##.','..#.','S...'],6)],
 ['Поворот к гаражу',grid(['S#..','...#','##..','...G'],6)],
 ['Метель у сарая',grid(['S..#','.#..','.#.#','...G'],6)],
 ['Заснеженный шлагбаум',grid(['G#..','...#','##..','S...'],7)],
 ['Следы кочегара',grid(['..#S','....','.##.','G...'],6)],
 ['Тупик возле ёлки',grid(['S...','###.','....','G...'],9)],
 ['Сугроб у ворот',grid(['S...','.#.#','.###','...G'],6)],
 ['Лестница к остановке',grid(['...G','.##.','...#','S...'],6)],
 ['Двор без фонарей',grid(['S.#.','..#.','#...','..#G'],6)],
 ['Пропуск в январь',grid(['S...','.##.','.#..','...G'],6)],
].map(([label,data],i)=>item('route',i,label,data));
const goods=['Мандарины','Тарталетки','Чай','Оливье','Холодец','Пряник','Сушки'];
const receipt=[
 ['Счёт дежурного',[12,15,20,25,30,35,40],55],
 ['Непробитый чек',[7,11,14,18,23,29,34],41],
 ['Буфет после полуночи',[6,9,13,17,26,31,38],48],
 ['Праздничная недостача',[8,12,16,19,24,33,45],52],
 ['Акт о последней конфете',[5,10,14,21,28,32,37],49],
 ['Чеки из морга',[9,13,18,27,34,41,46],59],
 ['Закрытие смены',[11,15,22,25,31,42,49],67],
 ['Счёт за сквозняк',[6,17,21,28,36,43,51],64],
 ['Кто забрал холодец',[8,19,24,29,35,47,53],72],
 ['Пропавший аванс',[12,16,23,37,42,54,60],79],
 ['Скидка для покойников',[13,18,26,31,39,47,55],73],
 ['Последний чек года',[9,14,27,32,43,56,61],88],
].map(([label,values,target],i)=>item('receipt',i,label,{target,items:values.map((value,j)=>({id:'i'+j,label:goods[j],value}))}));
export const EXTRA_VARIANTS={dial,route,receipt};
const byId=id=>EXTRA_VARIANTS[id];
export function createExtraChallenge(roomId,variant,rng=Math.random,players=[]){
 const options=byId(roomId);
 if(!options)throw new Error('Неизвестная дополнительная комната.');
 const v=typeof variant==='string'?options.find(x=>x.id===variant):variant??options[Math.floor(rng()*options.length)];
 if(!v||!options.some(x=>x.id===v.id))throw new Error('Неизвестный вариант.');
 if(roomId==='dial')return {kind:roomId,variantId:v.id,label:v.label,prompt:'Введите код из '+v.code.length+' цифр в том же порядке.',digits:v.code.length,preview:[...v.code],correct:v.code};
 if(roomId==='route'){
   const cells=v.rows.flatMap((row,r)=>[...row].map((type,c)=>({id:'r'+r+'c'+c,row:r,col:c,type:type==='#'?'blocked':type==='S'?'start':type==='G'?'goal':'open'})));
   return {kind:roomId,variantId:v.id,label:v.label,prompt:'Проведите маршрут от входа к воротам. Не наступайте на опасные клетки. Максимум шагов: '+v.maxSteps+'.',cells,rows:v.rows.length,cols:v.rows[0].length,maxSteps:v.maxSteps,start:cells.find(x=>x.type==='start').id,goal:cells.find(x=>x.type==='goal').id};
 }
 if(roomId==='receipt')return {kind:roomId,variantId:v.id,label:v.label,prompt:'Составьте чек ровно на '+v.target+' '+(v.target%100>=11&&v.target%100<=14?'рублей':v.target%10===1?'рубль':v.target%10>=2&&v.target%10<=4?'рубля':'рублей')+'. Каждую позицию можно выбрать только один раз.',target:v.target,items:v.items.map(x=>({...x})),choices:v.items.map(x=>({...x}))};
 throw new Error('Неизвестная дополнительная комната.');
}
// Explicit allowlist, not object spread. Never expose the code during challenge.
export function extraPublicData(d,phase){
 if(d.kind==='dial')return {kind:d.kind,variantId:d.variantId,label:d.label,prompt:d.prompt,digits:d.digits,...(phase==='preview'?{preview:[...d.preview]}:{})};
 if(d.kind==='route')return {kind:d.kind,variantId:d.variantId,label:d.label,prompt:d.prompt,cells:d.cells.map(x=>({...x})),rows:d.rows,cols:d.cols,maxSteps:d.maxSteps,start:d.start,goal:d.goal};
 if(d.kind==='receipt')return {kind:d.kind,variantId:d.variantId,label:d.label,prompt:d.prompt,target:d.target,items:d.items.map(x=>({...x})),choices:d.choices.map(x=>({...x}))};
 return {};
}
const fail=message=>{const e=new Error(message);e.status=400;e.statusCode=400;throw e;};
const adjacent=(a,b)=>Math.abs(a.row-b.row)+Math.abs(a.col-b.col)===1;
export function validateExtraAnswer(d,value,player){
 if(d.kind==='dial'){if(typeof value!=='string'||value.length!==d.digits||!/^[0-9]+$/.test(value))fail('Введите ровно '+d.digits+' цифр.');return value;}
 if(d.kind==='route'){
   if(!Array.isArray(value)||value.length<1||value.length>d.maxSteps+1||value[0]!==d.start||new Set(value).size!==value.length)fail('Маршрут должен начинаться у входа и укладываться в лимит без повторов.');
   const cells=new Map(d.cells.map(x=>[x.id,x]));
   if(!value.every((id,i)=>cells.has(id)&&cells.get(id).type!=='blocked'&&(i===0||adjacent(cells.get(value[i-1]),cells.get(id)))))fail('Переходите только между соседними свободными клетками.');
   if(value.indexOf(d.goal)!==-1&&value.at(-1)!==d.goal)fail('Маршрут заканчивается у ворот.');
   return [...value];
 }
 if(d.kind==='receipt'){
   if(!Array.isArray(value)||!value.length||value.length>d.items.length||new Set(value).size!==value.length||!value.every(id=>d.items.some(item=>item.id===id)))fail('Выберите каждую позицию не более одного раза.');
   return [...value];
 }
 fail('Неизвестный тип ответа.');
}
export function resolveExtraChallenge(d,answers,players){
 const map=answers instanceof Map?answers:new Map(Object.entries(answers??{}));
 const entries=players.map(p=>{
   if(!map.has(p.id))return {id:p.id,points:0,good:false,reason:'Не успел ответить',answer:null};
   const v=validateExtraAnswer(d,map.get(p.id),p);
   if(d.kind==='dial'){const good=v===d.correct;return {id:p.id,points:good?220:0,good,reason:good?'Связь установлена':'Не тот номер',answer:v};}
   if(d.kind==='route'){const good=v.at(-1)===d.goal;return {id:p.id,points:good?250:0,good,reason:good?'У ворот: '+(v.length-1)+' шагов':'Не добрался до ворот',answer:v,};}
   const total=v.reduce((n,id)=>n+d.items.find(x=>x.id===id).value,0),good=total===d.target;
   return {id:p.id,points:good?250:0,good,reason:(good?'Ровно ': 'Сумма: ')+total+' ₽',answer:v};
 });
 const meta={room:d.kind,label:d.label};
 if(d.kind==='dial')return {entries,correct:d.correct,note:'Код был '+d.correct+'. Ноль в начале тоже считается.',meta:{...meta,digits:d.digits}};
 if(d.kind==='route')return {entries,correct:'Ворота',note:'Любой допустимый маршрут в '+d.maxSteps+' шагов или меньше проходит проверку.',meta:{...meta,rows:d.rows,cols:d.cols,cells:d.cells,start:d.start,goal:d.goal,maxSteps:d.maxSteps,routes:entries.map(x=>({id:x.id,path:x.answer,good:x.good}))}};
 return {entries,correct:String(d.target)+' ₽',note:'Нужно было составить ровно '+d.target+' рублей.',meta:{...meta,target:d.target,items:d.items,receipts:entries.map(x=>({id:x.id,items:x.answer,good:x.good}))}};
}
