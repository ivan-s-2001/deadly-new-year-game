const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pic=(name,cls)=>`<img class="${cls} art" data-art="${name}" src="/art/${name}.webp" alt="">`;
const pad=(d)=>Array.from({length:d},()=>'?');
const digits=(list)=>`<div class="dial-digits">${list.map((x,i)=>`<span style="--digit:${i}">${e(x)}</span>`).join('')}</div>`;
export function routeBoard(c,{phone=false,path=[]}={}){
 const by=new Map(c.cells.map(x=>[x.id,x]));
 const rows=c.rows??Math.max(...c.cells.map(x=>x.row))+1,cols=c.cols??Math.max(...c.cells.map(x=>x.col))+1;
 const points=path.filter(id=>by.has(id)).map(id=>{const x=by.get(id);return (x.col+.5)+','+(x.row+.5)}).join(' ');
 return `<div class="route-board ${phone?'touch-route':''}" style="--cols:${Number(cols)};--rows:${Number(rows)}">${c.cells.map(x=>{
  const label={start:'Вход',goal:'Ворота',blocked:'Сугроб',open:'Проход'}[x.type];
  const inner=x.type==='start'?'Вход':x.type==='goal'?'Выход':x.type==='blocked'?'×':'·';
  return phone?`<button type="button" class="route-cell ${x.type}" data-route-cell="${e(x.id)}" aria-label="${label}, ряд ${x.row+1}, столбец ${x.col+1}">${inner}</button>`:`<div class="route-cell ${x.type}" aria-label="${label}">${inner}</div>`;
 }).join('')}${points?`<svg class="route-line" viewBox="0 0 ${Number(cols)} ${Number(rows)}" aria-hidden="true"><polyline points="${points}" pathLength="1" fill="none" stroke="currentColor" stroke-width=".11" stroke-linecap="round" stroke-linejoin="round"/></svg>`:''}</div>`;
}
const receiptList=(items,phone=false)=>`<div class="receipt-list ${phone?'touch-receipt':''}">${items.map(x=>phone?`<button type="button" class="receipt-item" data-receipt-item="${e(x.id)}" aria-pressed="false"><span>${e(x.label)}</span><strong>${Number(x.value)} ₽</strong><i aria-hidden="true"></i></button>`:`<div class="receipt-item"><span>${e(x.label)}</span><strong>${Number(x.value)} ₽</strong></div>`).join('')}</div>`;
export function extraTV(c,phase){
 if(c.kind==='dial')return `<div class="dial-board">${pic('prop-room-dial','dial-prop')}<div class="dial-paper"><small>${phase==='preview'?'КОД ВЫХОДА':'ЛИНИЯ ОБОРВАНА'}</small>${digits(phase==='preview'?c.preview:pad(c.digits))}</div></div>`;
 if(c.kind==='route')return `<div class="route-tv">${routeBoard(c)}<aside class="route-key"><b>До ${Number(c.maxSteps)} шагов</b><span>× — сугроб</span><span>Вход → выход</span></aside></div>`;
 if(c.kind==='receipt')return `<div class="receipt-tv">${pic('prop-room-register','receipt-prop')}<div class="receipt-paper"><strong>РОВНО ${Number(c.target)} ₽</strong>${receiptList(c.items)}</div></div>`;
 return null;
}
export function extraPhone(c){
 if(c.kind==='dial')return `<form id="answer-form"><label for="entry">Код из ${Number(c.digits)} цифр</label><input id="entry" inputmode="numeric" pattern="[0-9]{${Number(c.digits)}}" maxlength="${Number(c.digits)}" autocomplete="off" placeholder="${'•'.repeat(c.digits)}" required><button class="action">Отправить код</button></form>`;
 if(c.kind==='route')return `<div class="extra-actions"><p class="route-counter" id="route-count">0 / ${Number(c.maxSteps)} шагов</p>${routeBoard(c,{phone:true})}<div class="extra-buttons"><button id="route-back" class="action secondary" type="button">Назад</button><button id="route-clear" class="action secondary" type="button">Сбросить</button></div><button id="route-send" class="action">Отправить маршрут</button></div>`;
 if(c.kind==='receipt')return `<div class="extra-actions"><p id="receipt-total" class="receipt-total">0 / ${Number(c.target)} ₽</p>${receiptList(c.items,true)}<button id="receipt-send" class="action">Отправить чек</button></div>`;
 return null;
}
export function routeCanTap(c,path,id){const cells=new Map(c.cells.map(x=>[x.id,x])),a=cells.get(path.at(-1)),b=cells.get(id);
 return Boolean(a&&b&&b.type!=='blocked'&&!path.includes(id)&&a.id!==c.goal&&path.length<=c.maxSteps&&Math.abs(a.row-b.row)+Math.abs(a.col-b.col)===1);
}
export function updateRoute(c,path,root=document){
 for(const b of root.querySelectorAll('[data-route-cell]')){const id=b.dataset.routeCell;b.classList.toggle('selected',path.includes(id));b.disabled=!routeCanTap(c,path,id);b.setAttribute('aria-pressed',String(path.includes(id)));}
 const count=root.querySelector('#route-count');if(count)count.textContent=(path.length-1)+' / '+c.maxSteps+' шагов'+(path.at(-1)===c.goal?' · У ворот':'');
 const send=root.querySelector('#route-send');if(send)send.disabled=path.length<2;
 const back=root.querySelector('#route-back');if(back)back.disabled=path.length<2;
 const clear=root.querySelector('#route-clear');if(clear)clear.disabled=path.length<2;
}
export function updateReceipt(c,selection,root=document){
 for(const b of root.querySelectorAll('[data-receipt-item]')){const picked=selection.includes(b.dataset.receiptItem);b.classList.toggle('selected',picked);b.setAttribute('aria-pressed',String(picked));}
 const total=c.items.filter(x=>selection.includes(x.id)).reduce((a,b)=>a+b.value,0),label=root.querySelector('#receipt-total');
 if(label){label.textContent=total+' / '+c.target+' ₽';label.classList.toggle('over',total>c.target);}
 const send=root.querySelector('#receipt-send');if(send)send.disabled=!selection.length;
}
export function extraReveal(s,r){const m=r.meta??{};
 if(m.room==='dial')return `<div class="dial-result">${pic('prop-room-dial','dial-prop')}<div class="dial-paper"><small>КОД БЫЛ</small>${digits([...String(r.correct??'')])}</div></div>`;
 if(m.room==='route'){
   const shown=(m.routes??[]).find(x=>x.good)??(m.routes??[]).find(x=>x.path?.length);
   const name=s.players.find(p=>p.id===shown?.id)?.name;
   return `<div class="route-result">${routeBoard(m,{path:shown?.path??[]})}<aside class="route-key"><b>${name?e(name):'Маршрут'}</b><span>${shown?.good?'Добрался до ворот':'Не добрался'}</span><small>Допустимо несколько путей</small></aside></div>`;
 }
 if(m.room==='receipt'){
   const shown=(m.receipts??[]).find(x=>x.good)??(m.receipts??[]).find(x=>x.items?.length),selected=(m.items??[]).filter(x=>shown?.items?.includes(x.id));
   return `<div class="receipt-result">${pic('prop-room-register','receipt-prop')}<div class="receipt-paper reveal-receipt"><strong>ЦЕЛЬ: ${Number(m.target)} ₽</strong>${receiptList(selected)}<b class="receipt-stamp ${shown?.good?'good':'bad'}">${shown?.good?'СОШЛОСЬ':'НЕ СОШЛОСЬ'}</b></div></div>`;
 }
 return null;
}
