import {keyFits} from './keylock-room.mjs';
export function keyLockVisibleAnswer(rng,c,skill=.5){
 const buckets=Array.from({length:5},()=>[]);
 function walk(i,a,n){if(i===4){buckets[n].push(a);return;}walk(i+1,[...a,null],n);for(const k of c.keys)if(!a.includes(k.id))walk(i+1,[...a,k.id],n+Number(keyFits(k,c.locks[i])));}
 walk(0,[],0);const roll=rng(),level=roll<skill*.55?4:roll<skill+.1?3:roll<.90?2:1;
 return buckets[level][Math.floor(rng()*buckets[level].length)];
}
import {garlandMask,PORT} from './garland-room.mjs';
import {wordPuzzle} from '../public/word-ui.js';
// Server-only synthetic players. No network requests, real-time timers or
// knowledge of anyone else's submitted answer. Game remains the authority.
import {seeded, shuffle} from './game.mjs';

const ACTION = new Set(['question','challenge','bluffVote','finalQuestion','tieQuestion']);
const NAMES = ['Мандарин','Валенок','Сугроб','Оливье','Хлопушка','Снежок','Гирлянда'];
const FALLBACK_BLUFFS = [
  'Акт о порче праздничного имущества',
  'Запись о внеплановом обходе корпуса',
  'Пропуск на ночную смену сторожа',
  'Ведомость недостачи инвентаря',
  'Приказ о внеочередном собрании жильцов',
  'Служебное обозначение закрытого крыла',
  'Докладная о нарушении режима тишины'
];
const error = (message,status=400) => Object.assign(new Error(message), {status});
const pick = (rng,list) => list[Math.floor(rng()*list.length)];
const integer = (rng,min,max) => min+Math.floor(rng()*(max-min+1));
const norm = v=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim();
const clamp = (x,min,max) => Math.min(max,Math.max(min,x));
const think = (rng,ms) => (Math.min(5600,Math.max(300,ms*.68)) - Math.min(780,ms*.20))*rng() + Math.min(780,ms*.20);
// A live test bot has only its phone snapshot and the public TV broadcast.
// It may reason from visible labels/letters, but there is no answer oracle.
function guessEstimate(rng,tie){return integer(rng,tie.min,tie.max);}
const WINTER_WORDS=['ёлка','снег','снеговик','хлопушка','свеча','подарок','гирлянда','варежка','мандарин','конфета','календарь','куранты','фонарь','метель','ключ','салют','оливье','мороз','колокол','снежинка','звезда','шар','снегурочка','дедмороз','самовар','зима','ночь','чайник'];
function wordAnswer(rng,prompt,skill){
  const {letters}=wordPuzzle(prompt);const pool=letters.map(x=>norm(x));
  const matches=WINTER_WORDS.filter(word=>{const left=[...pool];for(const x of norm(word)){const i=left.indexOf(x);if(i<0)return false;left.splice(i,1);}return left.length<=1;});
  return matches.length&&rng()<skill+.1?pick(rng,matches):pool.length?shuffle(rng,pool).join(''):pick(rng,WINTER_WORDS);
}
export function kitchenVisibleAnswer(rng,c,skill){
  // The actual rule and two printed tags are public. Model errors per item.
  const accuracy=.70+.28*skill;
  return c.items.filter(item=>{const matches=c.rules.map(x=>item.tags.includes(x));const good=c.mode==='either'?matches.some(Boolean):c.mode==='one'?matches.filter(Boolean).length===1:matches.every(Boolean);return rng()<accuracy?good:!good;}).map(x=>x.id);
}
export function solveVisibleGarland(c,rng=Math.random){
  // Search a simple reciprocal route through the *public* wire types. Set
  // just the tiles the found path needs; unused tiles retain their pose.
  const {rows,cols,source,goal,tiles}=c,dirs=[[-1,0,PORT.N,PORT.S],[0,1,PORT.E,PORT.W],[1,0,PORT.S,PORT.N],[0,-1,PORT.W,PORT.E]];
  const rotations=tiles.map(t=>t.rotation),used=new Set();
  const choose=(tile,incoming,outgoing)=>shuffle(rng,[0,1,2,3]).find(r=>{const mask=garlandMask(tile,r);return (mask&incoming)!==0&&(mask&outgoing)!==0;});
  function search(i,incoming){used.add(i);if(i===goal){const r=choose(tiles[i],incoming,PORT.E);if(r!==undefined){rotations[i]=r;return true;}used.delete(i);return false;}
   for(const [dr,dc,p,q] of shuffle(rng,dirs)){const row=Math.floor(i/cols)+dr,col=i%cols+dc,j=row*cols+col;if(row<0||row>=rows||col<0||col>=cols||used.has(j))continue;const r=choose(tiles[i],incoming,p);if(r===undefined)continue;if(search(j,q)){rotations[i]=r;return true;}}
   used.delete(i);return false;
  }
  return search(source,PORT.W)?rotations:null;
}
function garlandAnswer(rng,c,skill){const solved=solveVisibleGarland(c,rng);if(!solved)return c.tiles.map(t=>t.rotation);if(rng()<skill+.13)return solved;const rough=solved.slice();for(let j=0;j<integer(rng,2,5);j++){const i=integer(rng,0,rough.length-1);rough[i]=(rough[i]+integer(rng,1,3))%4;}return rough;}
export function radioVisibleAnswer(rng,signal,seen,skill){
 const candidates=signal.choices.filter(x=>x!==signal.target);let targetStep=[...seen.entries()].find(([,x])=>x===signal.target)?.[0];
 let before=Number.isInteger(targetStep)?seen.get(targetStep-1):undefined,after=Number.isInteger(targetStep)?seen.get(targetStep+1):undefined;
 if(rng()>skill+.15)before=undefined;if(rng()>skill+.15)after=undefined;
 if(!before||!candidates.includes(before))before=pick(rng,candidates.filter(x=>x!==after));
 if(!after||after===before||!candidates.includes(after))after=pick(rng,candidates.filter(x=>x!==before));
 return [before,after];
}
// The printed toy timetable is public; enumerate only plans a real guest
// could build, no access to the game instance, result meta or private answers.
export function trainVisibleAnswer(rng,c,skill){
 const ranges=c.trains.map(t=>[null,...Array.from({length:c.slots-t.length+1},(_,i)=>i)]),buckets=[[],[],[],[]];
 for(const a of ranges[0])for(const b of ranges[1])for(const z of ranges[2]){const p=[a,b,z];const n=p.filter((start,i)=>start!==null&&start+c.trains[i].length>=c.trains[i].arrival[0]&&start+c.trains[i].length<=c.trains[i].arrival[1]&&!p.some((other,j)=>j!==i&&other!==null&&Math.max(start,other)<Math.min(start+c.trains[i].length,other+c.trains[j].length))).length;buckets[n].push(p);}
 const u=rng(),level=u<skill*.72?3:u<skill+.18?2:u<.93?1:0;return pick(rng,buckets[level].length?buckets[level]:buckets.flat());
}
function snowballAnswer(rng,c,skill){const bank=pick(rng,c.banks).id;if(c.role==='throw')return {type:'throw',bank};if(c.role==='hide')return {type:'hide',bank,cover:rng()<.45+skill*.45};return undefined;}

// Every cell and every receipt price is visible on the public challenge.
// No secret path or totals are needed.
function routeAnswer(rng,data,skill){
  const cells=new Map(data.cells.filter(x=>x.type!=='blocked').map(x=>[x.id,x]));
  const queue=[[data.start]], seen=new Set([data.start]);
  let solution=null;
  while(queue.length){
    const path=queue.shift(),id=path.at(-1),cell=cells.get(id);
    if(id===data.goal){solution=path;break;}
    if(path.length>data.maxSteps)continue;
    for(const n of shuffle(rng,[...cells.values()].filter(x=>Math.abs(x.row-cell.row)+Math.abs(x.col-cell.col)===1))){
      if(seen.has(n.id))continue;
      seen.add(n.id);queue.push([...path,n.id]);
    }
  }
  if(!solution)return [data.start];
  return rng()<skill+.12?solution:solution.slice(0,integer(rng,1,Math.max(1,solution.length-1)));
}
function receiptAnswer(rng,data,skill){
  const items=data.items??data.choices,correct=[],wrong=[];
  for(let mask=1;mask<(1<<items.length);mask++){
    const selected=items.filter((_,i)=>mask&(1<<i));
    const sum=selected.reduce((v,x)=>v+x.value,0);
    const option={ids:selected.map(x=>x.id),distance:Math.abs(sum-data.target)};
    (sum===data.target?correct:wrong).push(option);
  }
  if(correct.length&&rng()<skill+.08)return pick(rng,correct).ids;
  // A miscalculation tends to be close to the printed total.
  wrong.sort((a,b)=>a.distance-b.distance);
  return pick(rng,wrong.slice(0,Math.min(wrong.length,18)))?.ids??pick(rng,correct)?.ids;
}
function dialAnswer(rng,digits,remembered,skill){
  const guess=()=>String(integer(rng,0,9));
  if(!remembered||remembered.length!==digits)return Array.from({length:digits},guess).join('');
  if(rng()<skill+.14)return remembered;
  const code=[...remembered],index=integer(rng,0,digits-1);
  // One mistyped digit is common; sometimes two. Never ask private data.
  code[index]=String((Number(code[index])+integer(rng,1,9))%10);
  if(digits>1&&rng()<.22){
    const next=(index+1)%digits;
    code[next]=String((Number(code[next])+integer(rng,1,9))%10);
  }
  return code.join('');
}
export class TestBots {
  #game;
  #seed;
  #turn=-1;
  #pending=new Map();
  #serial=0;
  #memoryKey=null;
  #dialMemory=new Map();
  #memoryPreview=new Map();
  #radioSeen=new Map();
  #inventoryMemory=new Map();
  #inventorySeen=new Set();
  #bots=new Map();
  constructor(game,{seed='test-bots'}={}){
    this.#game=game;
    this.#seed=String(seed);
  }
  isBotToken(token){return this.#game.players.some(p=>p.bot===true&&p.token===token);}
  #host(token){
    const g=this.#game;
    const host=g.needHost(token);
    if(host.bot)throw error('Бот не может управлять лобби.',403);
    if(g.phase!=='lobby')throw error('Добавлять и удалять ботов можно только в лобби.',409);
    return host;
  }
  add(token,count=1){
    this.#host(token);
    const g=this.#game;
    if(!Number.isInteger(count)||count<1||count>8-g.players.length)throw error('Количество ботов превышает число свободных мест (всего восемь).');
    const ids=[];
    for(let i=0;i<count;i++){
      const usedNames=new Set(g.players.map(p=>p.name.toLowerCase()));
      let name,serial;
      do {
        serial=this.#serial++;
        name='Бот · '+NAMES[serial%NAMES.length]+(serial>=NAMES.length?' '+(Math.floor(serial/NAMES.length)+1):'');
      } while(usedNames.has(name.toLowerCase()));
      const join=g.join({name});
      const p=g.who(join.token);
      p.bot=true;
      this.#bots.set(p.id,{serial,token:p.token,skill:.36+seeded(this.#seed+':skill:'+serial)()*.28});
      ids.push(p.id);
    }
    g.bump();
    return {playerIds:ids,count:ids.length};
  }
  remove(token,playerId){
    this.#host(token);
    const g=this.#game;
    const index=g.players.findIndex(p=>p.id===playerId&&p.bot===true);
    if(index<0)throw error('Этот бот уже удалён или не существует.',404);
    g.players.splice(index,1);
    this.#bots.delete(playerId);this.#pending.delete(playerId);this.#dialMemory.delete(playerId);this.#memoryPreview.delete(playerId);
    g.bump();
    return {removed:true,playerId};
  }
  // One decision per bot per turn. No asynchronous timeout can outlive a turn.
  // Refresh only bot heartbeat; a real disconnected player's state is untouched.
  tick(){
    const g=this.#game,now=g.now();
    if(g.turn!==this.#turn){
      this.#turn=g.turn;
      this.#pending.clear();
    }
    for(const [id,b] of this.#bots){
      const p=g.who(b.token);
      if(!p||!p.bot||p.id!==id){this.#bots.delete(id);this.#pending.delete(id);continue;}
      p.lastSeen=now;
    }
    const memoryKey=g.run+':'+g.index;
    if(memoryKey!==this.#memoryKey||g.phase==='lobby'||g.phase==='complete'){
      this.#memoryKey=memoryKey;this.#dialMemory.clear();this.#memoryPreview.clear();this.#radioSeen.clear();this.#inventoryMemory.clear();this.#inventorySeen.clear();
    }
    const tv=g.publicState();
    if(g.turn!==this.#turn){this.#turn=g.turn;this.#pending.clear();}
    const visible=tv.challenge;
    if(tv.phase==='preview'&&now<tv.deadline){
      if(visible?.room?.id==='dial'&&Array.isArray(visible.preview)&&visible.preview.every(x=>typeof x==='string'&&/^[0-9]$/.test(x))){
        for(const [id] of this.#bots)if(!this.#dialMemory.has(id))this.#dialMemory.set(id,visible.preview.join(''));
      }else if(visible?.room?.id==='memory'&&Array.isArray(visible.preview)){
        for(const [id] of this.#bots)if(!this.#memoryPreview.has(id))this.#memoryPreview.set(id,[...visible.preview]);
      }else if(visible?.room?.id==='estimate'&&visible.batch&&!this.#inventorySeen.has(visible.batch.index)){
        const {batch}=visible;this.#inventorySeen.add(batch.index);
        for(const [id,b] of this.#bots){const rng=seeded(this.#seed+':inventory:'+g.run+':'+g.index+':'+batch.index+':'+b.serial);const counted=batch.items.reduce((n,x)=>n+(x.name===visible.targetItem.name?(rng()<.66+b.skill*.35?1:0):(rng()<.04?1:0)),0);this.#inventoryMemory.set(id,(this.#inventoryMemory.get(id)??0)+counted);}
      }
      return 0;
    }
    if(tv.phase==='challenge'&&visible?.room?.id==='signal'){
      const s=visible.signal;if(s?.active&&Number.isInteger(s.step)&&typeof s.current==='string')this.#radioSeen.set(s.step,s.current);
    }
    if(!ACTION.has(g.phase)||g.deadline===null||now>=g.deadline)return 0;
    const turn=g.turn;
    let count=0;
    for(const [id,b] of this.#bots){
      if(g.turn!==turn)break;
      const state=g.publicState(b.token);
      if(state.turn!==turn)break;
      if(state.me?.submitted||state.phase==='tieQuestion'&&!state.me?.canTie)continue;
      // Waiting on the actual TV audio, including any late extension from TV.
      if(state.readUntil!==null&&now<state.readUntil){this.#pending.delete(id);continue;}
      let plan=this.#pending.get(id);
      if(!plan){
        const rng=seeded(this.#seed+':'+g.run+':'+turn+':'+b.serial);
        plan={turn,rng,due:now+think(rng,g.deadline-now),radioReady:false,signalStep:null};
        this.#pending.set(id,plan);
      }
      if(state.phase==='challenge'&&state.challenge?.room.id==='signal'){
        const s=state.challenge.signal;
        if(typeof s?.ready==='boolean'){
          // Pair is submitted only AFTER all symbols have actually aired.
          if(!s.ready)continue;
          if(!plan.radioReady){plan.radioReady=true;plan.due=now+integer(plan.rng,350,1200);}
        }else{
          // Compatibility with a legacy one-tap room, observed not predicted.
          if(!s?.active||s.current!==s.target)continue;
          if(plan.signalStep!==s.step){plan.signalStep=s.step;plan.due=now+integer(plan.rng,240,850);}
        }
      }
      if(now<plan.due)continue;
      const value=this.#choose(state,id,b,plan.rng);
      if(value===undefined)continue;
      // Game.answer rechecks phase + turn and validates every move.
      try {g.answer(b.token,{turn,value});count++;}
      catch(e){if(e.status===409&&g.turn!==turn)break;throw e;}
      this.#pending.delete(id);
    }
    if(g.turn!==turn){this.#turn=g.turn;this.#pending.clear();}
    return count;
  }
  #choose(state,id,b,rng){
    const skill=b.skill,c=state.challenge;
    if(state.phase==='question'||state.phase==='finalQuestion')return pick(rng,state.question.options).id;
    if(state.phase==='tieQuestion')return guessEstimate(rng,state.tie);
    if(state.phase==='bluffVote')return pick(rng,c.choices.filter(x=>x.id!==c.own))?.id;
    switch(c.room.id){
      case 'memory':{const remembered=this.#memoryPreview.get(id),lost=remembered?.filter(x=>!c.remaining.includes(x)).find(x=>c.choices.includes(x));return lost&&rng()<skill+.18?lost:pick(rng,c.choices.filter(x=>x!==lost).length?c.choices.filter(x=>x!==lost):c.choices);}
      case 'logic':return keyLockVisibleAnswer(rng,c,skill);
      case 'sequence':return c.kind==='train-dispatch'?trainVisibleAnswer(rng,c,skill):pick(rng,c.choices).id;
      case 'boxes':return rng()<.27?[...c.choices].sort((a,b)=>b.value-a.value)[0].id:pick(rng,c.choices).id;
      case 'risk':return pick(rng,[1,1,2,2,3]);
      case 'unique':return pick(rng,c.choices);
      case 'auction':return integer(rng,0,c.maxBid);
      case 'estimate':return clamp(this.#inventoryMemory.get(id)??integer(rng,c.min,c.max),c.min,c.max);
      case 'signal':return typeof c.signal?.ready==='boolean'?radioVisibleAnswer(rng,c.signal,this.#radioSeen,skill):'catch';
      case 'dial':return dialAnswer(rng,c.digits,this.#dialMemory.get(id),skill);
      case 'route':return routeAnswer(rng,c,skill);
      case 'receipt':return receiptAnswer(rng,c,skill);
      case 'order':return c.kind==='kitchen-sort'?kitchenVisibleAnswer(rng,c,skill):shuffle(rng,c.choices);
      case 'word':return wordAnswer(rng,c.prompt,skill);
      case 'bluff':return FALLBACK_BLUFFS[b.serial%FALLBACK_BLUFFS.length]??'Неучтённое распоряжение коменданта';
      case 'garland':return garlandAnswer(rng,c,skill);
      case 'snowball':return snowballAnswer(rng,c,skill);
      default:return undefined;
    }
  }
}
