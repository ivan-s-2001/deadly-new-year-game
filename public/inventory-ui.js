const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pic=(x,cls='')=>`<img class="${cls}" src="/art/${e(x.art)}.webp" alt="${e(x.name)}" draggable="false">`;
const batchMarkup=b=>b?.items?.map((x,i)=>`<span class="inventory-item" style="--item:${i}">${pic(x)}</span>`).join('')??'';
export function inventoryTV(c,phase){
 return `<div class="inventory-display ${phase==='preview'?'inventory-open':'inventory-closed'}">
 <div class="inventory-target">${pic(c.targetItem)}<div><small>СЧИТАЙТЕ ТОЛЬКО</small><strong>${e(c.targetItem.label)}</strong></div></div>
 ${phase==='preview'? `<div class="inventory-passage" aria-live="off"><div class="inventory-batch" data-batch="${c.batch?.index??-1}" style="--batch-ms:${c.batch?.duration??1200}ms">${batchMarkup(c.batch)}</div></div><div class="inventory-counter" data-inventory-progress>${c.lead?'Опись сейчас начнётся':'Опись '+((c.batch?.index??0)+1)+' / '+(c.batch?.total??'…')}</div>`:
 `<div class="inventory-end"><img src="/art/prop-room-book.webp" alt=""><b>Опись закрыта</b></div>`}
 </div>`;
}
export function syncInventoryTV(c,root=document){
 if(!c?.batch)return;
 const batch=root.querySelector('.inventory-batch'),progress=root.querySelector('[data-inventory-progress]');
 if(!batch||Number(batch.dataset.batch)===c.batch.index)return;
 batch.dataset.batch=String(c.batch.index);batch.style.setProperty('--batch-ms',c.batch.duration+'ms');batch.innerHTML=batchMarkup(c.batch);
 if(progress)progress.textContent='Опись '+(c.batch.index+1)+' / '+c.batch.total;
}
export function inventoryReveal(m,s={}){
 const count=Math.max(0,Number(m.count)||0),rows=count>6?2:1,cols=Math.max(1,Math.ceil(count/rows));
 const elapsed=Math.max(0,Number(s.serverNow??0)-Number(s.phaseStarted??0));
 const items=Array.from({length:count},(_,i)=>`<span class="inventory-result-item" style="--item:${i}">${pic(m.targetItem)}</span>`).join('');
 // The inventory is accepted, not the individual player's guess. The seal
 // stays on the document after the practical stamp is lifted.
 return `<div class="inventory-reveal" style="--inventory-offset:-${elapsed}ms"><div class="inventory-counted" data-rows="${rows}" style="--inventory-cols:${cols}">${items}</div><div class="inventory-reveal-paper"><div class="inventory-count-copy"><small>В ОПИСИ</small><strong>${count}</strong><span>${e(m.targetItem.label)}</span></div><div class="inventory-ink-field" aria-hidden="true"><div class="inventory-ink-impression"><span>ОПИСЬ</span><b>ПРИНЯТА</b></div><img class="inventory-stamp" src="/art/prop-inventory-stamp.webp" alt=""></div></div></div>`;
}
export function inventoryPhone(c,phase,value=0){
 const preview=phase==='preview';
 return `<div class="inventory-phone"><div class="inventory-phone-target">${pic(c.targetItem)}<h2>${preview?(c.lead?'Сейчас начнётся опись':'Считайте на телевизоре'):'Сколько было?'}<small>Только ${e(c.targetItem.label)}</small></h2></div>
  <div class="inventory-tally"><button type="button" id="inventory-minus" aria-label="Уменьшить счёт">−</button><input id="inventory-number" type="number" inputmode="numeric" min="0" max="${c.max}" aria-label="Число подсчитанных предметов" value="${Math.max(0,Math.min(c.max,value))}"><button type="button" id="inventory-plus" aria-label="Увеличить счёт">+</button></div>
  <p class="notice">${preview?'Можно считать в уме или отмечать каждый предмет. Ответ отправим после описи.':'Проверьте свой счёт. Точное число или отклонение на один спасают тепло.'}</p>
  ${preview?'':`<button id="inventory-send" class="action" type="button">Сдать опись</button>`}</div>`;
}
export function bindInventoryPhone({root=document,current=0,max,onValue,onSubmit}){
 const input=root.querySelector('#inventory-number'),minus=root.querySelector('#inventory-minus'),plus=root.querySelector('#inventory-plus'),submit=root.querySelector('#inventory-send');
 if(!input||!minus||!plus)return;
 let v=Number.isInteger(current)?current:0;
 const set=x=>{v=Math.max(0,Math.min(max,Number.isFinite(x)?Math.trunc(x):v));input.value=v;minus.disabled=v<=0;plus.disabled=v>=max;onValue(v);};
 minus.onclick=()=>set(v-1);plus.onclick=()=>set(v+1);
 input.oninput=()=>{if(input.value==='')return;set(Number(input.value));};input.onblur=()=>set(Number(input.value||v));if(submit)submit.onclick=()=>{set(Number(input.value||v));onSubmit(v);};
 set(v);
}
