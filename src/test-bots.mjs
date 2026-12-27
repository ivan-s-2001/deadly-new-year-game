import {maxAuctionBid} from '../public/auction-rules.js';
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
// A bot occasionally knows the answer, not always. Wrong-answer outcomes
// explicitly choose a distractor so the intended accuracy is not inflated.
function quizChoice(rng,options,correct,skill){
  const wrong=options.filter(x=>x!==correct);
  return rng()<skill||!wrong.length ? correct : pick(rng,wrong);
}
function estimate(rng,d,skill){
  if(rng()<.24)return integer(rng,d.min,d.max);
  const span=Math.max(1,d.max-d.min);
  const spread=span*(.12+.30*(1-skill));
  // Never rely on exact knowledge; made-up noisy estimates remain in range.
  let value=clamp(Math.round(d.target+(rng()-.5)*2*spread),d.min,d.max);
  if(value===d.target&&d.max>d.min)value=value<d.max?value+1:value-1;
  return value;
}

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
    this.#bots.delete(playerId);this.#pending.delete(playerId);this.#dialMemory.delete(playerId);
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
      this.#memoryKey=memoryKey;this.#dialMemory.clear();
    }
    if(g.phase==='preview'&&g.currentChallenge?.room.id==='dial'&&now<g.deadline){
      // A single observation of the exact public TV preview. Transitions
      // between preview and challenge do not clear this memory.
      const state=g.publicState();
      if(state.phase==='preview'&&state.challenge?.room?.id==='dial'){
        const visible=state.challenge.preview;
        if(Array.isArray(visible)&&visible.every(x=>typeof x==='string'&&/^[0-9]$/.test(x))){
          for(const [id] of this.#bots)if(!this.#dialMemory.has(id))this.#dialMemory.set(id,visible.join(''));
        }
      }
      return 0;
    }
    if(!ACTION.has(g.phase)||g.deadline===null||now>=g.deadline)return 0;
    const turn=g.turn;
    let count=0;
    for(const [id,b] of this.#bots){
      if(g.turn!==turn)break;
      const p=g.who(b.token);
      if(g.answers.has(id)||g.phase==='tieQuestion'&&!g.tieLeaders.includes(id))continue;
      // Waiting on the actual TV audio, including any late extension from TV.
      if(g.readUntil!==null&&now<g.readUntil){this.#pending.delete(id);continue;}
      let plan=this.#pending.get(id);
      if(!plan){
        const rng=seeded(this.#seed+':'+g.run+':'+turn+':'+b.serial);
        const signal=g.phase==='challenge'&&g.currentChallenge?.room.id==='signal';
        plan={turn,rng,due:now+think(rng,g.deadline-now),wantsSignal:signal&&rng()<b.skill+.10,signalStep:null};
        this.#pending.set(id,plan);
      }
      if(g.phase==='challenge'&&g.currentChallenge?.room.id==='signal'){
        const s=g.signalNow();
        if(!s?.active||s.step<1)continue;
        if(plan.signalStep!==s.step){
          plan.signalStep=s.step;
          // Actual reaction to a visible symbol, not foresight of its order.
          const match=s.current===s.target;
          plan.due=match===plan.wantsSignal?now+integer(plan.rng,240,850):Infinity;
        }
      }
      if(now<plan.due)continue;
      const value=this.#choose(p,b,plan.rng);
      if(value===undefined)continue;
      // Game.answer rechecks phase + turn and validates every move.
      try {g.answer(b.token,{turn,value});count++;}
      catch(e){if(e.status===409&&g.turn!==turn)break;throw e;}
      this.#pending.delete(id);
    }
    if(g.turn!==turn){this.#turn=g.turn;this.#pending.clear();}
    return count;
  }
  #choose(p,b,rng){
    const g=this.#game;
    const skill=b.skill;
    if(g.phase==='question'||g.phase==='finalQuestion'){
      const q=g.phase==='question'?g.quizPlan[g.index]:g.finalPlan[g.finalIndex];
      return quizChoice(rng,q.options.map(x=>x.id),q.correct,skill);
    }
    if(g.phase==='tieQuestion')return estimate(rng,g.tieData,skill);
    const {room,data:d}=g.currentChallenge;
    if(g.phase==='bluffVote'){
      const options=d.votes.filter(x=>!d.authorship.get(x.id)?.includes(p.id)).map(x=>x.id);
      if(options.length)return quizChoice(rng,options,d.trueVote,skill*.85);
      return;
    }
    switch(room.id){
      case 'memory':return quizChoice(rng,d.choices,d.correct,skill+.1);
      case 'logic':case 'sequence':return quizChoice(rng,d.choices.map(x=>x.id),d.correct,skill);
      case 'boxes':return rng()<.27 ? [...d.choices].sort((a,b)=>b.value-a.value)[0].id : pick(rng,d.choices).id;
      case 'risk':return pick(rng,[1,1,2,2,3]);
      case 'unique':return pick(rng,d.choices);
      case 'auction':return integer(rng,0,maxAuctionBid(p.score));
      case 'estimate':return estimate(rng,d,skill);
      case 'signal':return 'catch';
      case 'dial':{
        const visible=g.publicState().challenge;
        return dialAnswer(rng,visible.digits,this.#dialMemory.get(p.id),skill);
      }
      case 'route':return routeAnswer(rng,g.publicState().challenge,skill);
      case 'receipt':return receiptAnswer(rng,g.publicState().challenge,skill);
      case 'order':{
        if(rng()<skill*.68)return [...d.correct];
        const value=shuffle(rng,d.choices);
        if(value.every((x,i)=>x===d.correct[i])&&value.length>1)[value[0],value[1]]=[value[1],value[0]];
        return value;
      }
      case 'word':return rng()<skill*.8?pick(rng,d.accept):pick(rng,['снег','хлопушка','свеча','подарок','гирлянда'].filter(x=>!d.accept.some(y=>norm(y)===x)));
      case 'bluff':{
        const list=[...(d.decoys??[]),...FALLBACK_BLUFFS].filter(x=>norm(x)!==norm(d.truth)&&x.length<=100);
        return list[b.serial%list.length]??'Неучтённое распоряжение коменданта';
      }
      default:return undefined;
    }
  }
}
