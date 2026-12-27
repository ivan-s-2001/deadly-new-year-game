// The encrypted word is already visible on the public prompt. Separate it
// without exposing the hidden correct answer or changing recorded narration.
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function wordPuzzle(prompt=''){
 const match=[...String(prompt).matchAll(/[А-ЯЁ]{3,}/g)].sort((a,b)=>b[0].length-a[0].length)[0];
 return match?{letters:[...match[0]],hint:prompt.slice(0,match.index)+'…'+prompt.slice(match.index+match[0].length)}:{letters:[],hint:prompt};
}
const norm=value=>String(value??'').toUpperCase().replace(/Ё/g,'Е');
export function usedTiles(letters,value){
 const used=new Set();
 for(const ch of norm(value)){const i=letters.findIndex((l,i)=>!used.has(i)&&norm(l)===ch);if(i>=0)used.add(i);}
 return used;
}
export function wordBoard(prompt){
 const {letters}=wordPuzzle(prompt);
 return `<div class="telegram-board"><div class="telegram-desk" style="--letter-count:${letters.length||1}"><img class="telegram-envelope" src="/art/prop-word-open.webp" alt="Распечатанная телеграмма"><div class="telegram-tiles" aria-label="Буквы шифра">${letters.map((l,i)=>`<span class="telegram-tile" style="--tilt:${i%3-1}deg;--i:${i}">${esc(l)}</span>`).join('')}</div></div><p>Соберите слово на телефоне</p></div>`;
}
export function wordController(prompt){
 const {letters}=wordPuzzle(prompt);
 return `<form id="word-form" class="word-form"><label for="word-input">Ваше слово</label><input id="word-input" type="text" maxlength="48" autocomplete="off" placeholder="Из букв или с клавиатуры" required><div class="word-pool" aria-label="Буквы шифра">${letters.map((l,i)=>`<button type="button" class="telegram-tile" data-letter="${i}" data-symbol="${esc(l)}" aria-label="Буква ${esc(l)}">${esc(l)}</button>`).join('')}</div><div class="word-edit"><button class="action secondary" type="button" id="word-back">Стереть букву</button><button class="action secondary" type="button" id="word-clear">Очистить</button></div><button class="action" type="submit" id="word-send">Ответить</button></form>`;
}
export function bindWordController({draft='',save,submit}){
 const form=document.querySelector('#word-form'),input=form.querySelector('#word-input'),tiles=[...form.querySelectorAll('[data-letter]')],back=form.querySelector('#word-back'),clear=form.querySelector('#word-clear'),send=form.querySelector('#word-send');
 input.value=draft;
 const update=()=>{const used=usedTiles(tiles.map(b=>b.dataset.symbol),input.value);tiles.forEach((b,i)=>{b.disabled=used.has(i);b.classList.toggle('used',b.disabled);});back.disabled=clear.disabled=!input.value.length;send.disabled=!input.value.trim();save(input.value);};
 tiles.forEach(b=>b.onclick=()=>{if(!b.disabled&&input.value.length<48){input.value+=b.dataset.symbol.toLowerCase();update();}});
 input.oninput=update;back.onclick=()=>{input.value=[...input.value].slice(0,-1).join('');update();};clear.onclick=()=>{input.value='';update();};
 form.onsubmit=e=>{e.preventDefault();if(!send.disabled)submit(input.value);};update();
}
