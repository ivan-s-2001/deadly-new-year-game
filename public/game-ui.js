import {auctionCost} from './auction-rules.js';
/* Rendering is independent of the authoritative game state. No hidden answers here. */
export const escapeText=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const letters=['А','Б','В','Г','Д','Е','Ж','З','И'];
const val=x=>typeof x==='object'?x.id:x;
const label=x=>typeof x==='object'?x.label:x;
export const doorArt=(i,open=false)=>'prop-door-'+['red','green','blue'][i%3]+(open?'-open':'');
export function paperOptions(items,correct=null,kind='quiz'){
 const lengths=items.map(x=>String(label(x)??'').length);const bluffDensity=kind==='bluff'?(items.length<=4&&Math.max(0,...lengths)<=115&&lengths.reduce((a,b)=>a+b,0)<=440?'bluff-sparse':items.length<=6&&lengths.reduce((a,b)=>a+b,0)<=540?'bluff-medium':'bluff-dense'):'';
 return `<div class="answers paper-answers ${items.length>6?'many':''} ${kind==='bluff'?'bluff-answers':''} ${bluffDensity}" style="--count:${items.length}">${items.map((x,i)=>{
 const text=label(x),revealed=correct!==null,ok=revealed&&text===correct;
 return `<div class="tv-option ${ok?'correct':revealed?'dim':''}" style="--idx:${i};--tilt:${[-.6,.45,-.35,.55][i%4]}deg"><span class="number">${letters[i]??i+1}</span><span class="label">${escapeText(text)}</span>${revealed?`<img class="verdict-stamp ${ok?'yes':'no'}" src="/art/ui-${ok?'check':'cross'}.webp" alt="${ok?'Верно':'Неверно'}">`:''}</div>`;}).join('')}</div>`;
}
export function phoneRoomControls(c,art,ornament){const k=c.room.id; if(k==='signal')return `<div class="catch-controller">${art('prop-room-radio','controller-radio')}<p>Следите за радио на телевизоре.<br>Ищите <strong>${escapeText(c.signal?.target??'нужный символ')}</strong>.</p><button class="action signal-button" data-value='"catch"' ${c.signal?.active?'':'disabled'}>ПОЙМАЛ СИГНАЛ</button><small data-signal-hint>${c.signal?.active?'Одна попытка. Ловите нужный символ!':c.signal?.step===c.signal?.total&&c.signal?.total?'Эфир закончен.':'Ждём начала сигнала…'}</small></div>`;
 if(!['boxes','memory','risk','unique','auction'].includes(k))return null;
 const isAuction=k==='auction';return `<div class="room-controls room-controls-${k}">${(c.choices??[]).map((x,i)=>{const v=val(x),disabled=isAuction&&Number(v)>(c.maxBid??0);let image='',text=String(label(x)),detail='';switch(k){case'boxes':image=art('prop-box-'+['blue','gold','red'][i],'control-prop');detail=`${x.value} оч. на всех`;break;case'memory':image=ornament(x);break;case'risk':image=art('prop-coin','control-prop');detail='жет.';break;case'unique':image=art(doorArt(i),'control-prop');text=`Дверь ${x}`;break;case'auction':text=v===0?'Пропуск':String(v);detail=v===0?'Без ставки':v===1?'Бесплатно':`${auctionCost(v)} оч.`;break;}return `<button class="phone-option room-button" data-value="${escapeText(JSON.stringify(v))}" ${disabled?'disabled aria-label="Недостаточно очков"':''}>${image}<strong>${escapeText(text)}</strong>${detail?`<small>${escapeText(detail)}</small>`:''}</button>`;}).join('')}</div>`;
}
