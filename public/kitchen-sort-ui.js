const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const card=(item,{phone=false,selected=false,reveal=false,correct=false}={})=>{
 const status=reveal?`<span class="kitchen-verdict" aria-label="${correct?'Взять':'Оставить'}">${correct?'✓':'×'}</span>`:'';
 const inner=`<span class="kitchen-object"><img class="art" data-art="${esc(item.art)}" src="/art/${esc(item.art)}.webp" alt="">${status}</span><span class="kitchen-ticket"><b>${esc(item.label)}</b><span class="kitchen-tag"><i aria-hidden="true">●</i>${esc(item.tags[0])}</span><span class="kitchen-tag"><i aria-hidden="true">◆</i>${esc(item.tags[1])}</span></span>`;
 return phone?`<button type="button" class="kitchen-stock${selected?' selected':''}" data-kitchen-item="${esc(item.id)}" aria-pressed="${selected}">${inner}</button>`:`<div class="kitchen-stock${reveal?(correct?' kitchen-take':' kitchen-leave'):''}">${inner}</div>`;
};
export function kitchenSortTV(c){return `<div class="kitchen-sort-tv"><div class="kitchen-stock-grid">${c.items.map(i=>card(i)).join('')}</div></div>`;}
export function kitchenSortPhone(c,selection=[]){return `<div class="kitchen-sort-phone"><div class="kitchen-phone-rules" aria-label="${esc(c.rule)}"><span>${esc(c.rule)}</span><strong>● ${esc(c.rules[0])} / ◆ ${esc(c.rules[1])}</strong></div><div class="kitchen-stock-grid">${c.items.map(i=>card(i,{phone:true,selected:selection.includes(i.id)})).join('')}</div><div class="kitchen-submit"><span id="kitchen-count" role="status">Выбрано ${selection.length} из 10</span><button type="button" id="kitchen-clear" class="action secondary" ${selection.length?'':'disabled'}>Сбросить</button><button type="button" id="kitchen-send" class="action">${selection.length?'Отправить выбор':'Отправить без выбора'}</button></div></div>`;}
export function updateKitchenSort(c,selection,root=document){
 for(const b of root.querySelectorAll('[data-kitchen-item]')){const on=selection.includes(b.dataset.kitchenItem);b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));}
 const count=root.querySelector('#kitchen-count');if(count)count.textContent=`Выбрано ${selection.length} из ${c.items.length}`;
 const clear=root.querySelector('#kitchen-clear');if(clear)clear.disabled=!selection.length;
 const send=root.querySelector('#kitchen-send');if(send)send.textContent=selection.length?'Отправить выбор':'Отправить без выбора';
}
export function kitchenSortReveal(s,r){const m=r.meta??{};return `<div class="kitchen-sort-tv kitchen-sort-reveal"><div class="kitchen-stock-grid">${(m.items??[]).map(i=>card(i,{reveal:true,correct:m.correct.includes(i.id)})).join('')}</div></div>`;}
