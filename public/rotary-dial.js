/* An actual local rotary action: the brass finger wheel turns independently
   of the stationary numbers and fixed stop. No pointer positions or timing
   are sent to the server; only the completed code is ever submitted. */
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ROTARY_STOP=55;
export const ROTARY_DIGITS=Object.freeze(Array.from({length:10},(_,i)=>Object.freeze({digit:String((i+1)%10),angle:5-i*30,travel:50+i*30})));
const byDigit=new Map(ROTARY_DIGITS.map(d=>[d.digit,d]));
export const dialTravel=digit=>byDigit.get(String(digit))?.travel??null;
export const signedAngleDelta=(previous,next)=>((next-previous+540)%360)-180;
export const dialReached=(travel,target)=>Number.isFinite(travel)&&Number.isFinite(target)&&travel>=target-12;
export const sanitizeDialCode=(value,digits)=>String(value??'').replace(/[^0-9]/g,'').slice(0,Math.max(1,Math.min(10,Number(digits)||4)));
const xy=(angle,radius=103)=>{const a=angle*Math.PI/180;return [150+Math.cos(a)*radius,150+Math.sin(a)*radius];};
const holes=()=>ROTARY_DIGITS.map(({angle})=>{const [x,y]=xy(angle);return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="20.5" fill="black"/>`;}).join('');
const numbers=()=>ROTARY_DIGITS.map(({digit,angle})=>{const [x,y]=xy(angle);return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="20" fill="#1c130e" stroke="#956f3a" stroke-width="1.2"/><text x="${x.toFixed(2)}" y="${(y+1).toFixed(2)}" dominant-baseline="central" text-anchor="middle" fill="#f7deaa" font-size="25" font-weight="800">${digit}</text>`;}).join('');
const buttons=()=>ROTARY_DIGITS.map(({digit,angle})=>{const [x,y]=xy(angle);return `<button type="button" class="rotary-hole" data-rotary-digit="${digit}" aria-label="Набрать ${digit}" style="--hole-x:${(x/3).toFixed(3)}%;--hole-y:${(y/3).toFixed(3)}%"><span class="rotary-sr">${digit}</span></button>`;}).join('');
export function rotaryDialMarkup(c){
 const digits=Math.max(1,Math.min(10,Number(c.digits)||4));
 return `<form id="answer-form" class="rotary-controller" data-digits="${digits}">
  <div class="rotary-readout"><label for="entry">Набранный код</label><div class="rotary-input-row"><input id="entry" type="text" inputmode="numeric" pattern="[0-9]{${digits}}" maxlength="${digits}" autocomplete="off" placeholder="${'·'.repeat(digits)}" required aria-describedby="rotary-hint"><button type="button" class="rotary-back" aria-label="Стереть последнюю цифру" disabled>⌫</button></div><small class="rotary-count" aria-live="polite">0 / ${digits}</small></div>
  <p id="rotary-hint" class="rotary-hint">Проведите цифру до упора. Также можно нажать её или набрать код.</p>
  <div class="rotary-stage" aria-label="Телефонный диск">
   <svg class="rotary-base" viewBox="0 0 300 300" aria-hidden="true"><defs><pattern id="rotary-bakelite" width="300" height="300" patternUnits="userSpaceOnUse"><image href="/art/prop-rotary-bakelite.webp" width="300" height="300"/></pattern></defs><circle cx="150" cy="150" r="147" fill="url(#rotary-bakelite)" stroke="#3b2517" stroke-width="4"/><circle cx="150" cy="150" r="135" fill="#261709" stroke="#7c501d" stroke-width="3"/>${numbers()}</svg>
   <svg class="rotary-wheel" viewBox="0 0 300 300" aria-hidden="true"><defs><pattern id="rotary-brass" width="300" height="300" patternUnits="userSpaceOnUse"><image href="/art/prop-rotary-brass.webp" width="300" height="300"/></pattern><mask id="rotary-wheel-mask"><circle cx="150" cy="150" r="139" fill="white"/>${holes()}</mask></defs><g mask="url(#rotary-wheel-mask)"><circle cx="150" cy="150" r="139" fill="url(#rotary-brass)" stroke="#5d3614" stroke-width="5"/><circle cx="150" cy="150" r="134" fill="none" stroke="#f2d69a" stroke-opacity=".67" stroke-width="2"/><circle cx="150" cy="150" r="73" fill="url(#rotary-brass)" stroke="#845b2d" stroke-width="3"/><circle cx="150" cy="150" r="69" fill="none" stroke="#f5dda3" stroke-opacity=".7" stroke-width="2"/><circle cx="150" cy="150" r="6" fill="#76512a" stroke="#e9ca8a" stroke-width="2"/>${ROTARY_DIGITS.map(({angle})=>{const [x,y]=xy(angle);return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="22" fill="none" stroke="#654019" stroke-width="2.5"/>`;}).join('')}</g></svg>
   <svg class="rotary-stop" viewBox="0 0 300 300" aria-hidden="true"><path d="M 243 244 Q 248 237 241 228 L 220 202 Q 216 196 220 189 Q 225 183 231 188 L 257 213 Q 270 226 263 240 L 254 250 Z" fill="url(#rotary-brass)" stroke="#5b391c" stroke-width="3"/><path d="M239 238 Q244 232 237 225 L221 204" fill="none" stroke="#f2d59b" stroke-width="2.3"/><circle cx="255" cy="240" r="4" fill="#68451c" stroke="#e7ca86" stroke-width="1.2"/></svg>
   ${buttons()}
  </div>
  <p class="rotary-status" role="status" aria-live="polite">Наберите ${digits} цифры.</p><button class="action rotary-submit" type="submit" disabled>Установить связь</button>
 </form>`;
}
export function bindRotaryController({root=document.querySelector('.rotary-controller'),draft='',onDraft=()=>{}}={}){
 if(!root)return null;
 const input=root.querySelector('#entry'),stage=root.querySelector('.rotary-stage'),wheel=root.querySelector('.rotary-wheel'),back=root.querySelector('.rotary-back'),count=root.querySelector('.rotary-count'),status=root.querySelector('.rotary-status'),send=root.querySelector('.rotary-submit'),slots=[...root.querySelectorAll('[data-rotary-digit]')];
 const digits=Math.max(1,Math.min(10,Number(root.dataset.digits)||4));
 if(!input||!stage||!wheel||!back||!count||!status||!send||slots.length!==10)return null;
 let returning=false,active=null,lastPointer=0,dead=false,timers=new Set();
 const clean=()=>sanitizeDialCode(input.value,digits);
 const announce=value=>{status.textContent=value;};
 const update=()=>{input.value=clean();count.textContent=`${input.value.length} / ${digits}`;const full=input.value.length>=digits;send.disabled=returning||!full;back.disabled=returning||!input.value.length;for(const b of slots)b.disabled=returning||full;onDraft(input.value);};
 const later=(fn,ms)=>{const id=setTimeout(()=>{timers.delete(id);if(!dead&&root.isConnected)fn();},ms);timers.add(id);};
 const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
 const angle=(a,ms=0)=>{wheel.style.transition=ms&&!motion?`transform ${ms}ms linear`:'none';wheel.style.setProperty('--dial-angle',`${a}deg`);};
 const finish=(digit,accept,startTravel,automatic=false)=>{
  if(returning||dead)return;
  returning=true;stage.classList.remove('dragging');stage.classList.add('returning');update();
  const target=dialTravel(digit)??0;
  const backTurn=()=>{angle(0,motion?0:Math.min(480,Math.max(180,target*1.25)));later(()=>{returning=false;stage.classList.remove('returning');if(accept){input.value=sanitizeDialCode(clean()+digit,digits);announce(input.value.length===digits?'Код набран. Можно установить связь.':`Набрано ${input.value.length} из ${digits}.`);}else announce('Не дошли до упора. Попробуйте ещё раз.');update();},motion?0:Math.min(500,Math.max(200,target*1.25+25)));};
  if(automatic&&accept){angle(target,motion?0:150);later(backTurn,motion?0:165);}else{angle(startTravel,0);backTurn();}
 };
 const pointerAngle=e=>{const b=stage.getBoundingClientRect(),dx=e.clientX-(b.left+b.width/2),dy=e.clientY-(b.top+b.height/2);if(Math.hypot(dx,dy)<Math.min(b.width,b.height)*.16)return null;return Math.atan2(dy,dx)*180/Math.PI;};
 for(const button of slots){
  const digit=button.dataset.rotaryDigit;
  button.addEventListener('pointerdown',e=>{if(returning||active||clean().length>=digits||e.button>0)return;const a=pointerAngle(e);if(a===null)return;e.preventDefault();button.setPointerCapture?.(e.pointerId);active={button,digit,pointerId:e.pointerId,last:a,travel:0,startX:e.clientX,startY:e.clientY,moved:false};stage.classList.add('dragging');announce('Ведите по часовой стрелке до упора.');});
  button.addEventListener('pointermove',e=>{const a=active;if(!a||a.button!==button||a.pointerId!==e.pointerId)return;const next=pointerAngle(e);if(next===null)return;e.preventDefault();a.moved ||= Math.hypot(e.clientX-a.startX,e.clientY-a.startY)>6;const d=signedAngleDelta(a.last,next);a.last=next;a.travel=Math.min(dialTravel(digit),Math.max(0,a.travel+d));angle(a.travel);if(dialReached(a.travel,dialTravel(digit)))announce('Упор. Отпустите диск.');});
  const end=(e,cancel=false)=>{const a=active;if(!a||a.button!==button||a.pointerId!==e.pointerId)return;active=null;lastPointer=Date.now();button.releasePointerCapture?.(e.pointerId);e.preventDefault();const accept=!cancel&&(!a.moved||dialReached(a.travel,dialTravel(digit)));finish(digit,accept,a.travel,!a.moved&&!cancel);};
  button.addEventListener('pointerup',e=>end(e));button.addEventListener('pointercancel',e=>end(e,true));button.addEventListener('lostpointercapture',e=>{if(active?.pointerId===e.pointerId)end(e,true);});
  button.addEventListener('click',e=>{if(returning||active||clean().length>=digits||Date.now()-lastPointer<350)return;/* keyboard and assistive click */if(e.detail!==0&&e.pointerType)return;finish(digit,true,0,true);});
 }
 input.addEventListener('input',()=>{update();announce(clean().length===digits?'Код набран. Можно установить связь.':`Набрано ${clean().length} из ${digits}.`);});
 back.addEventListener('click',()=>{if(returning)return;input.value=clean().slice(0,-1);announce('Последняя цифра стёрта.');update();});
 root.addEventListener('submit',e=>{if(returning||clean().length!==digits){e.preventDefault();e.stopImmediatePropagation();announce('Сначала наберите весь код.');}},true);
 input.value=sanitizeDialCode(draft||input.value,digits);update();
 return {getDraft:clean,destroy:()=>{dead=true;for(const t of timers)clearTimeout(t);timers.clear();}};
}
