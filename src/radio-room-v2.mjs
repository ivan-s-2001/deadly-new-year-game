/* Civilian winter dispatch station: observe the broadcast and set two tuners.
   No click-time scoring, no future symbols exposed, all scoring authoritative. */
export const RADIO_SYMBOLS=Object.freeze(['Колокол','Фонарь','Ключ','Звезда','Шар']);
export const RADIO_LEAD_MS=1200,RADIO_INTERVAL_MS=2200,RADIO_RESPONSE_MS=20000;
export const RADIO_BROADCAST_MS=RADIO_LEAD_MS+RADIO_INTERVAL_MS*RADIO_SYMBOLS.length;
export const RADIO_DURATION_SECONDS=Math.ceil((RADIO_BROADCAST_MS+RADIO_RESPONSE_MS)/1000);
const fail=(message,status=400)=>{const e=new Error(message);e.status=e.statusCode=status;throw e;};
const check=d=>{const i=d?.signals?.indexOf(d.target);if(!Array.isArray(d?.signals)||d.signals.length!==5||new Set(d.signals).size!==5||!d.signals.every(x=>RADIO_SYMBOLS.includes(x))||i<1||i>3)throw new Error('Недопустимая радиограмма: цель обязана находиться между символами.');return i;};
export function radioQuestion(d){check(d);return `Контрольный знак — «${d.target}». Запомните, что будет перед ним и после него. Отправьте пару после эфира.`;}
export function radioState(d,elapsedMs){
 check(d);const elapsed=Number.isFinite(elapsedMs)?Math.max(0,elapsedMs):0,step=Math.floor((elapsed-RADIO_LEAD_MS)/RADIO_INTERVAL_MS),ready=elapsed>=RADIO_BROADCAST_MS,active=step>=0&&step<5;
 return {target:d.target,current:active?d.signals[step]:null,step:Math.max(-1,Math.min(5,step)),total:5,active,ready,choices:[...RADIO_SYMBOLS],remaining:Math.max(0,Math.ceil((RADIO_BROADCAST_MS+RADIO_RESPONSE_MS-elapsed)/1000))};
}
export function validateRadioAnswer(d,value,signal){
 check(d);if(!signal?.ready)fail('Дождитесь окончания эфира. Попытка не использована.',409);
 if(!Array.isArray(value)||value.length!==2||value[0]===value[1]||!value.every(x=>RADIO_SYMBOLS.includes(x)&&x!==d.target))fail('Выберите два разных знака, кроме контрольного.');return [...value];
}
export function radioCorrect(d){const i=check(d);return [d.signals[i-1],d.signals[i+1]];}
export function scoreRadioAnswer(d,value){
 const correct=radioCorrect(d);if(value===undefined||value===null)return {points:0,good:false,reason:'Не успел настроить',answer:null};
 const v=validateRadioAnswer(d,value,{ready:true}),count=Number(v[0]===correct[0])+Number(v[1]===correct[1]);
 return {points:count===2?220:count===1?70:0,good:count===2,reason:count===2?'Оба соседних сигнала верны':count===1?'Один соседний сигнал верен':'Радиограмма не совпала',answer:v.join(' → ')};
}
export function radioResultMeta(d){const i=check(d);return {room:'signal',sequence:[...d.signals],target:d.target,before:d.signals[i-1],after:d.signals[i+1],indices:[i-1,i,i+1]};}
// Explicit model-only helper: exact hidden answers are never used by live TestBots.
export function radioBotAnswer(d,rng=Math.random,skill=.65){
 const correct=radioCorrect(d);if(rng()<skill)return correct;const candidates=RADIO_SYMBOLS.filter(x=>x!==d.target),a=candidates[Math.floor(rng()*candidates.length)],rest=candidates.filter(x=>x!==a);return [a,rest[Math.floor(rng()*rest.length)]];
}
