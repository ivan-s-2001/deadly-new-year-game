import {createKeyLock,keyLockPublic,validateKeyLockAnswer,resolveKeyLock} from './keylock-room.mjs';
import {TRAIN_DISPATCH_SECONDS,createTrainDispatch,trainDispatchPublic,validateTrainDispatch,resolveTrainDispatch} from './train-dispatch-room.mjs';
import {KITCHEN_SORT_SECONDS,createKitchenSort,kitchenSortPublic,validateKitchenSort,resolveKitchenSort} from './kitchen-sort-room.mjs';
import {createSnowballChallenge,snowballPublicData,validateSnowballAnswer,resolveSnowballChallenge} from './snowball-room.mjs';
import {createGarlandChallenge,garlandPublicData,validateGarlandAnswer,resolveGarlandChallenge} from './garland-room.mjs';
import {RADIO_DURATION_SECONDS,radioQuestion,radioState,validateRadioAnswer,scoreRadioAnswer,radioResultMeta,radioCorrect} from './radio-room-v2.mjs';
import {initialHeat,newStorm,advanceStorm,stormLoss,stormTrialForRoom,stormRoomIndex,heatOutcome,heatStatus} from './heat-progression.mjs';
import {createInventoryChallenge,inventoryDuration,inventoryPublicData,validateInventoryAnswer,resolveInventory} from './inventory-room.mjs';
import {validHat,validDetail} from '../public/wardrobe.js';
import {auctionCost,maxAuctionBid,auctionWinningBid} from '../public/auction-rules.js';
import {voiceId,nameVoiceId,fullVoiceId} from './question-pack.mjs';
import {DEFAULT_AVATARS} from './avatar-pack.mjs';
import {storyPlan,adaptivePlan,emptyEffects} from '../public/story.js';
import {directedAdvance,isAdvancePhase,revealLead,speechPlan,READ_PAD,BEAT_PAUSE,AFTER_SPEECH} from '../public/director.js';
import {midRoundBanter} from '../public/banter.js';
import {randomBytes} from 'node:crypto';
import {quizBank,rooms,ornamentNames,orders,words,bluffs,logic,estimates,sequences,finals,ROOM_VARIANTS,DYNAMIC_VARIANTS,makeConfiguredChallenge,EXTRA_VARIANTS,createExtraChallenge,validateExtraAnswer,resolveExtraChallenge,extraPublicData} from './content.mjs';
import {shotMeta} from '../public/cutscene.js';
export const durations={question:35,challenge:35,bluffVote:30,preview:8,signal:14,finalQuestion:25};
const error=(message,status=400)=>Object.assign(new Error(message),{status});
const normalize=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim();
const int=(x,min,max)=>typeof x==='number'&&Number.isInteger(x)&&x>=min&&x<=max;
const pick=(r,items)=>items[Math.floor(r()*items.length)];
export function seeded(seed){let n=2166136261;for(const c of String(seed))n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return ()=>{n+=0x6d2b79f5;let z=n;z=Math.imul(z^z>>>15,z|1);z^=z+Math.imul(z^z>>>7,z|61);return ((z^z>>>14)>>>0)/4294967296;};}
export function shuffle(r,list){const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export class Game {
 constructor({now=Date.now,seconds=durations,seed,avatars=DEFAULT_AVATARS,questions=quizBank,finalQuestions=finals,questionVoices=new Map(),storyVoices=new Map(),directingTiming=true,cinematicTransitions=false,enabledRoomIds=rooms.map(r=>r.id)}={}){this.avatars=avatars;this.quizBank=questions;this.finalBank=finalQuestions;this.questionVoices=questionVoices;this.storyVoices=storyVoices;this.directingTiming=directingTiming;this.cinematicTransitions=cinematicTransitions;this.enabledRoomIds=[...enabledRoomIds];this.transition=null;this.pendingTransition=null;this.now=now;this.seconds={...durations,...seconds};this.players=[];this.hostId=null;this.phase='lobby';this.turn=0;this.version=0;this.deadline=null;this.readUntil=null;this.aside=null;this.voicePlayback=null;this.advanceOverride=null;this.phaseStarted=this.now();this.config={rounds:rooms.length,automatic:true,seed:seed??''};this.storm=newStorm();this.lastStormAnnouncement='';this.finalReason=null;this.retryQuestion=false;this.skipRoom=false;this.raceGoal=10;this.history=new Set();this.evidence=new Set();this.challengeHistory=new Map();this.variantLast=new Map();this.roomCycle=[];this.lastRoom=null;this.lastAutomaticQuestion=null;this.answers=new Map();this.run=0;this.index=0;this.finalIndex=0;this.result=null;this.winner=null;this.roomPlan=[];this.quizPlan=[];this.finalPlan=[];this.currentChallenge=null;this.tieOrder=[];this.tieLeaders=[];this.tieAttempt=0;this.tieData=null;this.tieWinner=null;}
 bump(){this.version++;return this.version;}
 who(token){return this.players.find(p=>p.token===token);}
 needPlayer(token){const p=this.who(token);if(!p)throw error('Сначала присоединитесь к игре.',401);p.lastSeen=this.now();return p;}
 needHost(token){const p=this.needPlayer(token);if(p.id!==this.hostId)throw error('Эту кнопку нажимает ведущий.',403);return p;}
 join({name,avatar,token}={}){const old=this.who(token);if(old){old.lastSeen=this.now();this.bump();return {token:old.token,playerId:old.id,reconnected:true};}if(this.phase!=='lobby')throw error('Игра уже началась. Можно только вернуться со своего устройства.',409);if(this.players.length>=8)throw error('Все восемь мест заняты.',409);name=String(name??'').trim();if(!name||name.length>24||/[\u0000-\u001f]/u.test(name))throw error('Имя должно содержать от 1 до 24 символов.');const used=new Set(this.players.map(p=>p.avatar));if(!this.avatars.some(a=>a.id===avatar)||used.has(avatar))avatar=this.avatars.find(a=>!used.has(a.id))?.id;const p={id:Array.from({length:8},(_,i)=>'p'+(i+1)).find(id=>!this.players.some(x=>x.id===id)),token:randomBytes(24).toString('hex'),name,avatar,hat:0,detail:0,score:0,sparks:3,atRisk:false,correct:0,race:0,lastSeen:this.now(),last:null,effects:emptyEffects()};this.players.push(p);if(!this.hostId)this.hostId=p.id;this.bump();return {token:p.token,playerId:p.id,reconnected:false};}
 edit(token,{name,avatar,hat,detail}){const p=this.needPlayer(token);if(this.phase!=='lobby')throw error('Персонажа меняют до игры.',409);
  // Validate the entire wardrobe change before mutating player state, so one
  // invalid piece cannot partially rename or replace an avatar.
  const proposedName=name===undefined?p.name:String(name??'').trim();if(!proposedName||proposedName.length>24||/[\u0000-\u001f]/u.test(proposedName))throw error('Имя должно содержать от 1 до 24 символов.');
  const proposedAvatar=avatar===undefined?p.avatar:avatar;if(!this.avatars.some(a=>a.id===proposedAvatar)||this.players.some(x=>x.id!==p.id&&x.avatar===proposedAvatar))throw error('Этот герой уже выбран.',409);
  const proposedHat=hat===undefined?(proposedAvatar>8?0:p.hat??0):hat,proposedDetail=detail===undefined?(proposedAvatar>8?0:p.detail??0):detail;
  if(!validHat(proposedHat)||proposedAvatar>8&&proposedHat!==0)throw error('Неизвестный головной убор.');if(!validDetail(proposedDetail)||proposedAvatar>8&&proposedDetail!==0)throw error('Неизвестный аксессуар.');
  Object.assign(p,{name:proposedName,avatar:proposedAvatar,hat:proposedHat,detail:proposedDetail});this.bump();}
 setConfig(token,{rounds,seed,automatic}){this.needHost(token);if(this.phase!=='lobby')throw error('Настройки меняют в лобби.',409);if(rounds!==undefined&&!int(rounds,1,rooms.length))throw error('Выберите от 1 до '+rooms.length+' испытаний.');if(automatic!==undefined&&typeof automatic!=='boolean')throw error('Неверный режим игры.');if(rounds!==undefined){this.config.rounds=rounds;if(automatic===undefined)this.config.automatic=false;}if(automatic!==undefined){this.config.automatic=automatic;if(automatic)this.config.rounds=rooms.length;}if(seed!==undefined)this.config.seed=String(seed).slice(0,64);this.bump();}
 takeover(token){const p=this.needPlayer(token);if(p.bot)throw error('Бот не может стать ведущим.',403);const h=this.players.find(x=>x.id===this.hostId);if(h&&this.now()-h.lastSeen<30000)throw error('Ведущий ещё подключён.',409);this.hostId=p.id;this.bump();}
 setPhase(phase,duration=0){this.transition=null;this.pendingTransition=null;this.phase=phase;this.turn++;this.phaseStarted=this.now();this.readUntil=null;this.aside=null;this.voicePlayback=null;this.advanceOverride=null;this.deadline=duration?this.phaseStarted+duration*1000:null;this.answers=new Map();this.result=null;this.bump();}
 takeQuiz(bank,count){let unseen=bank.filter(x=>!this.history.has(x.text));if(unseen.length<count){for(const x of bank)this.history.delete(x.text);unseen=bank;}let list;if(bank===this.quizBank){const rank=(a)=>[...shuffle(this.rng,a.filter(q=>q.curated)),...shuffle(this.rng,a.filter(q=>!q.curated&&q.difficulty==='medium')),...shuffle(this.rng,a.filter(q=>!q.curated&&q.difficulty!=='medium'))];const festive=rank(unseen.filter(x=>x.seasonal)).slice(0,Math.ceil(count*.6));const other=rank(unseen.filter(x=>!festive.includes(x))).slice(0,count-festive.length);list=shuffle(this.rng,[...festive,...other]);}else if(bank===this.finalBank){list=[];const categories=shuffle(this.rng,[...new Set(unseen.map(x=>x.category))].filter(Boolean));for(const cat of categories){if(list.length>=count)break;const candidates=unseen.filter(x=>x.category===cat&&!list.includes(x));if(candidates.length)list.push(pick(this.rng,candidates));}list.push(...shuffle(this.rng,unseen.filter(x=>!list.includes(x))).slice(0,count-list.length));list=shuffle(this.rng,list);}else list=shuffle(this.rng,unseen).slice(0,count);while(list.length<count&&bank.length){const other=bank.filter(x=>x.text!==list.at(-1)?.text);list.push(pick(this.rng,other.length?other:bank));}for(const q of list)this.history.add(q.text);return list;}
 shuffledQuestion(q){const full=this.questionVoices.get(fullVoiceId(q.text,q.options)),voice=full??this.questionVoices.get(voiceId(q.text)),raw=q.options.map((label,i)=>({id:i,label})),shuffled=shuffle(this.rng,raw),options=full?raw:shuffled;return {text:q.text,options,correct:q.correct,note:q.note,voice:voice?.url??null,voiceSeconds:voice?.seconds??0};}
 takeFinals(count){let unseen=this.finalBank.filter(q=>!this.history.has(q.text));const categories=[...new Set(this.finalBank.map(q=>q.category))];if(unseen.length<count||categories.some(c=>!unseen.some(q=>q.category===c))){for(const q of this.finalBank)this.history.delete(q.text);unseen=this.finalBank;}const picks=shuffle(this.rng,categories).slice(0,count).map(c=>shuffle(this.rng,unseen.filter(q=>q.category===c))[0]).filter(Boolean);picks.push(...shuffle(this.rng,unseen.filter(q=>!picks.includes(q))).slice(0,count-picks.length));for(const q of picks)this.history.add(q.text);return shuffle(this.rng,picks);}
 // Automatic questions are consumed lazily, without reserving the
 // remainder of a nominal 15-round plan. Refill only when actually exhausted.
 takeAutomaticQuestion(){
  const bank=this.quizBank;
  const previous=this.lastAutomaticQuestion;
  let free=bank.filter(q=>!this.history.has(q.text)&&q.text!==previous);
  if(!free.length){for(const q of bank)this.history.delete(q.text);free=bank.filter(q=>q.text!==previous);}
  if(!free.length)free=bank; // deliberately tiny direct API fixture; editor >=12
  const seasonal=this.rng()<.6;
  const preferred=free.filter(q=>Boolean(q.seasonal)===seasonal);
  const pool=preferred.length?preferred:free;
  // Same preference as the fixed game, but no category is skipped forever.
  const curated=pool.filter(q=>q.curated),medium=pool.filter(q=>q.difficulty==='medium');
  const q=pick(this.rng,curated.length?curated:medium.length?medium:pool);
  this.history.add(q.text);this.lastAutomaticQuestion=q.text;
  return this.shuffledQuestion(q);
 }
 avoidRoomSeam(){
  if(this.roomCycle.length>1&&this.roomCycle[0].id===this.lastRoom){
   [this.roomCycle[0],this.roomCycle[1]]=[this.roomCycle[1],this.roomCycle[0]];
  }
 }
 appendAutomaticRound(){
  if(!this.roomCycle.length){
   const allowed=rooms.filter(r=>this.enabledRoomIds.includes(r.id));
   if(!allowed.length)throw error('Выберите хотя бы одну комнату в редакторе.');
   this.roomCycle=shuffle(this.rng,allowed);this.avoidRoomSeam();
  }
  const i=this.config.automatic?stormRoomIndex(this.roomCycle,this.lastRoom,this.storm):0;const room=this.roomCycle.splice(i,1)[0];this.lastRoom=room.id;
  this.roomPlan.push(room);this.quizPlan.push(this.takeAutomaticQuestion());
 }
 start(token){this.needHost(token);if(this.phase!=='lobby')throw error('Игра уже началась.',409);if(this.players.length<2)throw error('Подключите хотя бы двух игроков.');this.seed=this.config.seed||randomBytes(8).toString('hex');this.rng=seeded(this.seed+':'+this.run);this.run++;this.tieOrder=shuffle(this.rng,this.players.map(p=>p.id));const allowed=rooms.filter(r=>this.enabledRoomIds.includes(r.id));if(!allowed.length)throw error('Выберите хотя бы одну комнату в редакторе.');if(!this.quizBank.length||!this.finalBank.length)throw error('Добавьте обычные и финальные вопросы перед игрой.');
 this.roomPlan=[];this.quizPlan=[];this.finalPlan=[];this.roomCycle=[];this.storm=newStorm();this.lastStormAnnouncement='';
 if(this.config.automatic){
  // The initial bag retains the chapter order. Later bags are new shuffled
  // permutations; only actual current/past rounds enter the public plan.
  this.roomCycle=adaptivePlan(allowed,list=>shuffle(this.rng,list));
  this.avoidRoomSeam();
  this.appendAutomaticRound();
 }else{
  const total=this.config.rounds;
  let plan=allowed.length<rooms.length?adaptivePlan(allowed,list=>shuffle(this.rng,list)):storyPlan(allowed,total,list=>shuffle(this.rng,list));
  while(plan.length<total){const cycle=shuffle(this.rng,allowed);if(cycle.length>1&&cycle[0].id===plan.at(-1)?.id)[cycle[0],cycle[1]]=[cycle[1],cycle[0]];plan.push(...cycle);}
  this.roomPlan=plan.slice(0,total);
  this.quizPlan=this.takeQuiz(this.quizBank,this.roomPlan.length).map(x=>this.shuffledQuestion(x));
  this.finalPlan=this.takeFinals(5).map(x=>this.shuffledQuestion(x));
 }this.evidence.clear();this.finalReason=null;this.retryQuestion=false;this.skipRoom=false;this.raceGoal=this.config.automatic?10:3+2*this.finalPlan.length;this.players.forEach(p=>{p.score=0;p.sparks=3;p.atRisk=false;p.correct=0;p.race=0;p.last=null;p.effects=emptyEffects();const h=initialHeat(this.players.length);p.sparks=h.sparks;p.heatLedger=h.ledger;p.effects.shield=h.shield;});this.index=0;this.finalIndex=0;this.currentChallenge=null;this.winner=null;this.tieLeaders=[];this.tieData=null;this.tieWinner=null;this.travel('arrival','questionIntro',()=>this.setPhase('questionIntro'));}
 variant(key,items){let used=this.challengeHistory.get(key);if(!used){used=new Set();this.challengeHistory.set(key,used);}let free=items.filter((x,i)=>!used.has(x.id??i));if(!free.length){used.clear();const previous=this.variantLast.get(key);free=items.filter((x,i)=>(x.id??i)!==previous);if(!free.length)free=items;}const item=pick(this.rng,free),id=item.id??items.indexOf(item);used.add(id);this.variantLast.set(key,id);return item;}
 newChallenge(){
 const room=this.roomPlan[this.index],r=this.rng,v=this.variant('room:'+room.id,ROOM_VARIANTS[room.id]);let data={};
 if(room.id==='estimate')data=createInventoryChallenge(v,r);
 else if(room.id==='order')data=createKitchenSort(v,r,this.players);
 else if(room.id==='logic')data=createKeyLock(v,r);
 else if(room.id==='snowball')data=createSnowballChallenge(v,r,this.players);
 else if(room.id==='garland')data=createGarlandChallenge(v,r);
 else if(room.id==='sequence')data=createTrainDispatch(v,r);
 else if(DYNAMIC_VARIANTS[room.id])data=makeConfiguredChallenge(room.id,v,r,this.players);
 else if(EXTRA_VARIANTS[room.id])data=createExtraChallenge(room.id,v,r,this.players);
 else {const item=v.item;switch(room.id){
  case'order':data={prompt:item.prompt,choices:shuffle(r,item.items),correct:item.items,note:item.note};break;
  case'word':data={prompt:item.clue,accept:item.accept,correct:item.answer};break;
  case'bluff':data={term:item.term,prompt:'Что означает «'+item.term+'» в архиве пансионата? Придумайте убедительную ложную версию.',truth:item.truth,decoys:item.decoys,note:item.note,votes:[],authorship:new Map()};break;
  case'sequence':{const q=this.shuffledQuestion(item);data={...q,prompt:item.text,choices:q.options};break;}
  case'estimate':data={...item};break;
  default:throw error('Неизвестная комната.');
 }}
 data.variantId=v.id;data.label=v.label;
 if(room.id==='signal'){data.kind='radio-v2';data.prompt=radioQuestion(data);}
 data.stormTrial=this.config.automatic&&stormTrialForRoom(this.storm,room.id);
 const st=heatStatus(this.storm),announcement=data.stormTrial?'storm-'+st.loss:'';
 data.stormWarn=announcement&&announcement!==this.lastStormAnnouncement?announcement==='storm-3'?'storm-three':'storm-two':null;
 this.lastStormAnnouncement=announcement;
 const recorded=this.questionVoices.get(voiceId(data.prompt));
 if(recorded){data.voice=recorded.url;data.voiceSeconds=recorded.seconds;}
 this.currentChallenge={room,data};
 }
 travel(kind,to,action,{room=null,fromRoom=null}={}){
  if(!this.cinematicTransitions){action();return;}
  const t=shotMeta(kind,to,{room,fromRoom});if(['return','finale'].includes(kind)&&this.result?.entries)t.tally=this.result.entries.map(e=>({id:e.id,delta:e.delta,score:e.score}));this.setPhase('transition',t.seconds);this.transition=t;this.pendingTransition=action;this.bump();
 }
 startChallenge(active=false){
  const c=this.currentChallenge,preview=!active&&['memory','dial','estimate'].includes(c.room.id);
  if(preview){this.setPhase('preview',c.data.kind==='inventory'?inventoryDuration(c.data):this.seconds.preview);return;}
  const voiceSeconds=c.data.voiceSeconds??0,read=voiceSeconds?voiceSeconds+READ_PAD:0;
  const duration=c.data.kind==='radio-v2'?RADIO_DURATION_SECONDS:c.data.kind==='kitchen-sort'?KITCHEN_SORT_SECONDS:c.data.kind==='train-dispatch'?TRAIN_DISPATCH_SECONDS:this.seconds.challenge;this.setPhase('challenge',duration+read);
  if(read>0)this.readUntil=this.phaseStarted+read*1000;
 }
 startQuestion(final=false){const q=final?this.finalPlan[this.finalIndex]:this.quizPlan[this.index],voiceSeconds=Math.min(60,Math.max(0,Number(q?.voiceSeconds)||0)),read=voiceSeconds?voiceSeconds+READ_PAD:0;this.setPhase(final?'finalQuestion':'question',this.seconds[final?'finalQuestion':'question']+read);if(read>0)this.readUntil=this.phaseStarted+read*1000;}
 next(token,expectedTurn=null){
 this.needHost(token);this.tick();if(expectedTurn!==null&&expectedTurn!==undefined&&expectedTurn!==this.turn)throw error('Этот переход уже завершён.',409);
 const ready=this.publicState().advanceAfter;if(ready&&this.now()<ready)throw error('Дождитесь конца реплики ведущего.',409);
 switch(this.phase){
 case'questionIntro':this.travel('question','question',()=>this.startQuestion(false));break;
 case'questionResult':
   if(this.skipRoom&&this.config.automatic&&this.quizBank.length>1){this.quizPlan[this.index]=this.takeAutomaticQuestion();this.retryQuestion=true;this.skipRoom=false;this.travel('question','questionIntro',()=>this.setPhase('questionIntro'));break;}
   this.skipRoom=false;this.newChallenge();this.travel('corridor','challengeIntro',()=>this.setPhase('challengeIntro'),{room:this.currentChallenge.room});break;
 case'challengeIntro':this.travel('ready',['memory','dial','estimate'].includes(this.currentChallenge.room.id)?'preview':'challenge',()=>this.startChallenge(),{room:this.currentChallenge.room});break;
 case'challengeResult':{
   const fromRoom=this.currentChallenge.room,alive=this.players.filter(p=>p.sparks>0).length,reason=this.config.automatic?(alive<=1?(alive===1?'one':'none'):null):(this.index+1>=this.roomPlan.length?'limit':null);
   if(!reason){if(this.config.automatic)this.appendAutomaticRound();this.index++;this.retryQuestion=false;this.currentChallenge=null;this.travel('return','questionIntro',()=>this.setPhase('questionIntro'),{fromRoom});}
   else{this.finalReason=reason;if(this.config.automatic)this.finalPlan=this.takeFinals(Math.min(8,this.finalBank.length)).map(x=>this.shuffledQuestion(x));for(const q of this.quizPlan.slice(this.index+1))this.history.delete(q.text);this.quizPlan=this.quizPlan.slice(0,this.index+1);this.roomPlan=this.roomPlan.slice(0,this.index+1);this.prepareFinal();this.travel('finale','finalIntro',()=>this.setPhase('finalIntro'),{fromRoom});}
   break;}
 case'finalIntro':this.travel('pursuit','finalQuestion',()=>this.startQuestion(true));break;
 case'finalResult':if(this.finalIndex+1<this.finalPlan.length&&!(this.config.automatic&&this.players.some(p=>p.race>=this.raceGoal))){this.finalIndex++;this.travel('pursuit','finalQuestion',()=>this.startQuestion(true));}else{this.complete();}break;
 case'tieIntro':this.travel('pursuit','tieQuestion',()=>this.setPhase('tieQuestion',this.seconds.finalQuestion));break;
 case'tieResult':if(this.tieWinner){this.complete(this.tieWinner);}else if(this.tieAttempt>=3){this.complete(this.tieOrder.find(id=>this.tieLeaders.includes(id)));}else{this.tieAttempt++;this.tieData=this.variant('tie',estimates);this.setPhase('tieIntro');}break;
 default:throw error('Пока переход недоступен.',409);
 }return this.phase;
 }
 reset(token){this.needHost(token);const ready=this.publicState().advanceAfter;if(ready&&this.now()<ready)throw error('Дождитесь конца финальной сцены.',409);if(this.phase!=='complete'&&this.phase!=='lobby')throw error('Завершите текущую игру.');this.players.forEach(p=>{p.score=0;p.sparks=3;p.atRisk=false;p.correct=0;p.race=0;p.last=null;p.effects=emptyEffects();const h=initialHeat(this.players.length);p.sparks=h.sparks;p.heatLedger=h.ledger;p.effects.shield=h.shield;});this.storm=newStorm();this.lastStormAnnouncement='';this.winner=null;this.currentChallenge=null;this.roomPlan=[];this.quizPlan=[];this.finalPlan=[];this.roomCycle=[];this.finalReason=null;this.retryQuestion=false;this.skipRoom=false;this.setPhase('lobby');}
 stageVoice({turn,kind,event}={}){
  // Local TV only. Ignore delayed messages from a preceding phase and
  // duplicate notifications. The client never sets a score, answer or timer.
  if(!this.directingTiming||turn!==this.turn||!['primary','aside'].includes(kind)||!['start','done'].includes(event))return {ignored:true};
  const now=this.now(),reading=['question','finalQuestion','challenge','bluffVote'].includes(this.phase)&&this.readUntil!==null;
  if(kind==='aside'&&!this.aside)return {ignored:true};
  if(kind==='primary'&&!reading&&!isAdvancePhase({phase:this.phase}))return {ignored:true};
  if(event==='start'){
   // A delayed/reloaded TV must not restart an already running live tuner.
   if(kind==='primary'&&reading&&this.phase==='challenge'&&this.currentChallenge?.room.id==='signal'&&now>=this.readUntil)return {ignored:true};
   if(this.voicePlayback?.kind===kind||this.voicePlayback)return {ignored:true};
   if(kind==='aside'){
    this.aside.until=Math.min(this.deadline,Math.max(this.aside.until,now+12000));
    this.voicePlayback={kind,until:this.aside.until,reading:false};
   }else if(reading){
    const answerDuration=this.deadline-this.readUntil,estimate=Math.max(1500,this.readUntil-this.phaseStarted);
    const until=now+Math.min(90000,estimate*1.65+6000);
    this.readUntil=until;this.deadline=until+answerDuration;
    this.voicePlayback={kind,until,reading:true,answerDuration};
   }else{
    const s=this.publicState(),estimate=Math.max(2000,(s.advanceAfter??now)-now);
    if(!speechPlan(s).length)return {ignored:true};
    const until=now+Math.min(90000,estimate*1.65+6500);
    this.voicePlayback={kind,until,reading:false};
   }
   this.bump();return {ok:true};
  }
  const active=this.voicePlayback;
  if(!active||active.kind!==kind)return {ignored:true};
  this.voicePlayback=null;
  if(kind==='aside'){if(this.aside)this.aside.until=Math.min(this.deadline,now+250);}
  else if(active.reading){this.readUntil=now+350;this.deadline=this.readUntil+active.answerDuration;}
  else this.advanceOverride=Math.max(now+AFTER_SPEECH,this.phaseStarted+revealLead(this.publicState())+500);
  this.bump();return {ok:true};
 }
 scheduleAside(previousAnswered=this.answers.size,guest=null){
  if(this.phase!=='question'||this.aside||!this.directingTiming||!this.storyVoices.size||this.answers.size===this.players.length)return;
  const now=this.now(),facts={phase:this.phase,turn:this.turn,round:this.index+1,finalRound:this.finalIndex+1,phaseStarted:this.phaseStarted,readUntil:this.readUntil,deadline:this.deadline,serverNow:now,answered:this.answers.size,required:this.players.length};
  const id=midRoundBanter({...facts,answered:previousAnswered},facts),seconds=Number(this.storyVoices.get(id))||0;
  if(!id||seconds<=0)return;
  const name=guest&&id.startsWith('banter-first')?this.questionVoices.get(nameVoiceId(guest.name)):null,until=now+(seconds+(name?.seconds??0))*1000+(name?BEAT_PAUSE:0)+1300;
  if(until>=this.deadline-1000)return;
  this.aside={id,nameVoice:name?.url??null,until};this.bump();
 }
 tick(){if(this.voicePlayback&&this.now()>=this.voicePlayback.until){this.voicePlayback=null;this.bump();}this.scheduleAside();if((this.readUntil!==null||this.aside)&&this.now()>=(this.readUntil??0)&&this.now()>=(this.aside?.until??0)&&['question','finalQuestion','bluffVote','challenge'].includes(this.phase)&&this.answers.size===this.players.length){if(this.phase==='bluffVote')this.resolveChallenge();else if(this.phase==='challenge'){if(this.currentChallenge.room.id==='bluff')this.openBluffVote();else this.resolveChallenge();}else this.resolveQuiz(this.phase==='finalQuestion');return true;}if(this.deadline===null||this.now()<this.deadline)return false;switch(this.phase){case'transition':{const action=this.pendingTransition;this.pendingTransition=null;if(!action)throw error('Переход не зарегистрирован.');action();return true;}case'preview':this.travel('blackout','challenge',()=>this.startChallenge(true),{room:this.currentChallenge.room});return true;case'question':this.resolveQuiz(false);return true;case'challenge':if(this.currentChallenge.room.id==='bluff')this.openBluffVote();else this.resolveChallenge();return true;case'bluffVote':this.resolveChallenge();return true;case'finalQuestion':this.resolveQuiz(true);return true;case'tieQuestion':this.resolveTie();return true;default:return false;}}
 signalNow(){const d=this.currentChallenge?.data;if(!d?.signals)return null;if(d.kind==='radio-v2')return radioState(d,Math.max(0,this.now()-Math.max(this.phaseStarted,this.readUntil??this.phaseStarted)));// The tuner starts only after narration (including the real TV playback callback).
 const t=this.now()-Math.max(this.phaseStarted,this.readUntil??this.phaseStarted)-d.lead,step=Math.floor(t/d.interval);return {target:d.target,current:step>=0&&step<d.signals.length?d.signals[step]:null,step:Math.max(-1,Math.min(d.signals.length,step)),total:d.signals.length,active:t>=0&&step<d.signals.length};}
 validate(value,p){const d=this.currentChallenge?.data,r=this.currentChallenge?.room.id;if(this.phase==='tieQuestion'){if(!this.tieLeaders.includes(p.id))throw error('Тай-брейк только для лидеров.',403);if(!int(value,this.tieData.min,this.tieData.max))throw error('Введите целое число в диапазоне.');return value;}if(this.phase==='question'||this.phase==='finalQuestion'){const q=(this.phase==='question'?this.quizPlan[this.index]:this.finalPlan[this.finalIndex]);if(!q.options.some(x=>x.id===value))throw error('Выберите один вариант.');return value;}if(this.phase==='bluffVote'){const option=d.votes.find(x=>x.id===value);if(!option||d.authorship.get(value)?.includes(p.id))throw error('Нельзя голосовать за свой вариант.');return value;}if(this.phase!=='challenge')throw error('Сейчас ответы не принимаются.',409);if(d.kind==='train-dispatch')return validateTrainDispatch(d,value);if(d.kind==='keylock')return validateKeyLockAnswer(d,value);if(d.kind==='inventory')return validateInventoryAnswer(d,value);if(d.kind==='kitchen-sort')return validateKitchenSort(d,value,p);if(d.kind==='snowball')return validateSnowballAnswer(d,value,p);if(d.kind==='garland')return validateGarlandAnswer(d,value);if(d.kind==='radio-v2')return validateRadioAnswer(d,value,this.signalNow());if(EXTRA_VARIANTS[r])return validateExtraAnswer(d,value,p);switch(r){case'memory':if(!d.choices.includes(value))throw error('Выберите украшение.');break;case'boxes':if(!d.choices.some(x=>x.id===value))throw error('Выберите коробку.');break;case'risk':case'unique':if(!d.choices.includes(value))throw error('Выберите допустимое число.');break;case'auction':if(!d.choices.includes(value)||auctionCost(value)>p.score)throw error('Ставка не может превышать ваши очки.');break;case'signal':{if(value!=='catch')throw error('Нажмите кнопку сигнала.');const signal=this.signalNow();if(!signal.active)throw error('Дождитесь первого символа на радио. Попытка не использована.',409);value={signal:signal.current,correct:signal.current===signal.target};break;}case'order':if(!Array.isArray(value)||value.length!==d.choices.length||new Set(value).size!==d.choices.length||!value.every(x=>d.choices.includes(x)))throw error('Используйте каждый вариант ровно один раз.');break;case'word':case'bluff':if(typeof value!=='string'||!normalize(value)||value.length>(r==='bluff'?100:48))throw error('Введите короткий текст.');value=value.trim();break;case'sequence':if(!d.choices.some(x=>x.id===value))throw error('Выберите ответ.');break;case'estimate':if(!int(value,d.min,d.max))throw error('Число должно быть целым и попасть в указанный диапазон.');break;default:throw error('Неизвестный тип.');}return value;}
 answer(token,{turn,value}){const p=this.needPlayer(token);this.tick();if(!['question','challenge','bluffVote','finalQuestion','tieQuestion'].includes(this.phase)||turn!==this.turn)throw error('Этот раунд уже закончился.',409);if(this.answers.has(p.id))throw error('Ответ уже принят.',409);value=this.validate(value,p);const before=this.answers.size;this.answers.set(p.id,value);this.bump();this.scheduleAside(before,p);if(this.answers.size===(this.phase==='tieQuestion'?this.tieLeaders.length:this.players.length)&&!(this.readUntil!==null&&this.now()<this.readUntil&&['question','finalQuestion','bluffVote','challenge'].includes(this.phase))&&!(this.aside&&this.now()<this.aside.until)){if(this.phase==='tieQuestion')this.resolveTie();else if(this.phase==='question')this.resolveQuiz(false);else if(this.phase==='finalQuestion')this.resolveQuiz(true);else if(this.phase==='bluffVote')this.resolveChallenge();else if(this.currentChallenge.room.id==='bluff')this.openBluffVote();else this.resolveChallenge();}return {accepted:true};}
 playerResult(p,delta,good,reason,answer=null,effectChanges=[]){p.score=Math.max(0,p.score+delta);p.last={good,delta,reason,answer,effectChanges};return {id:p.id,name:p.name,avatar:p.avatar,score:p.score,sparks:p.sparks,atRisk:p.atRisk,race:p.race,good,delta,reason,answer,effectChanges};}
 resolveQuiz(final){const q=final?this.finalPlan[this.finalIndex]:this.quizPlan[this.index],entries=[];for(const p of this.players){const raw=this.answers.get(p.id),good=raw===q.correct;if(good){p.correct++;if(final)p.race+=2;}if(!final)p.atRisk=p.sparks>0&&!good;const effectChanges=[];let points=good?(final?150:100):0;let reason=raw===undefined?(final?'Не ответил':'Не ответил · под угрозой'):good?(final?'Верно':'Верно · безопасно'):final?'Мимо':'Мимо · под угрозой';if(!final&&p.sparks===0)reason=good?'Верно · верните тепло в комнате':raw===undefined?'Не ответил · уже замёрз':'Мимо · уже замёрз';if(!final&&p.effects.echo){p.effects.echo=false;if(good){points-=25;reason+=' · Сомнение −25';effectChanges.push({id:'echo',kind:'used',points:-25});}else effectChanges.push({id:'echo',kind:'expired'});}entries.push(this.playerResult(p,points,good,reason,q.options.find(x=>x.id===raw)?.label??null,effectChanges));}this.setPhase(final?'finalResult':'questionResult');this.skipRoom=!final&&this.config.automatic&&!this.retryQuestion&&entries.every(x=>x.good&&x.sparks>0)&&this.quizBank.length>1&&!stormTrialForRoom(this.storm,this.roomPlan[this.index]?.id);this.result={correct:q.options.find(x=>x.id===q.correct)?.label,note:q.note,text:q.text,entries};this.bump();}
 openBluffVote(){const d=this.currentChallenge.data,candidates=[{label:d.truth,authors:[]}],seen=new Map([[normalize(d.truth),candidates[0]]]);for(const p of this.players){const label=this.answers.get(p.id);if(!label)continue;const norm=normalize(label),existing=seen.get(norm);if(existing){if(existing.label!==d.truth)existing.authors.push(p.id);continue;}const record={label,authors:[p.id]};seen.set(norm,record);candidates.push(record);}for(const label of d.decoys??['Отметка об обходе помещений','Запись о выдаче праздничного имущества','Приказ дежурному перед полуночью']){if(candidates.length>=3)break;if(!seen.has(normalize(label)))candidates.push({label,authors:[]});}d.votes=shuffle(this.rng,candidates).map((x,i)=>({id:'v'+i,label:x.label}));const ordered=new Map(candidates.map(x=>[x.label,x.authors]));d.authorship=new Map(d.votes.map(x=>[x.id,ordered.get(x.label)]));d.trueVote=d.votes.find(x=>x.label===d.truth).id;const seconds=Number(this.storyVoices.get('rule-bluff-vote')??0),read=Number.isFinite(seconds)&&seconds>0?Math.min(30,seconds)+READ_PAD:0;this.setPhase('bluffVote',this.seconds.bluffVote+read);if(read)this.readUntil=this.phaseStarted+read*1000;}
 resolveChallenge(){const {room,data:d}=this.currentChallenge,A=this.answers,delta=new Map(),reason=new Map(),good=new Map(),entryAnswer=new Map();const set=(p,points,ok,why,answer)=>{delta.set(p.id,points);good.set(p.id,ok);reason.set(p.id,why);entryAnswer.set(p.id,answer);};const answered=this.players.filter(p=>A.has(p.id));let note='',correct=null,meta={room:room.id};
 for(const p of this.players)set(p,0,false,'Не ответил',null);
 if(['kitchen-sort','snowball','garland','train-dispatch','keylock'].includes(d.kind)){
 const e=d.kind==='keylock'?resolveKeyLock(d,A,this.players):d.kind==='kitchen-sort'?resolveKitchenSort(d,A,this.players):d.kind==='snowball'?resolveSnowballChallenge(d,A,this.players):d.kind==='garland'?resolveGarlandChallenge(d,A,this.players):resolveTrainDispatch(d,A,this.players);
 for(const v of e.entries){const p=this.players.find(x=>x.id===v.id);set(p,v.points,v.good,v.reason,Array.isArray(v.answer)?v.answer.join(' → '):v.answer??null);}({correct,note,meta}=e);
 }else if(d.kind==='radio-v2'){
 for(const p of this.players){const v=scoreRadioAnswer(d,A.get(p.id));set(p,v.points,v.good,v.reason,v.answer);}
 correct=radioCorrect(d).join(' → ');meta=radioResultMeta(d);note='Перед контрольным знаком: '+meta.before+'. После него: '+meta.after+'.';
 }else if(EXTRA_VARIANTS[room.id]){const e=resolveExtraChallenge(d,A,this.players);for(const v of e.entries){const p=this.players.find(x=>x.id===v.id);set(p,v.points,v.good,v.reason,Array.isArray(v.answer)?v.answer.join(' → '):v.answer??'');}({correct,note,meta}=e);}
 else if(room.id==='boxes'){const counts=new Map();for(const p of answered)counts.set(A.get(p.id),(counts.get(A.get(p.id))??0)+1);for(const p of answered){const box=d.choices.find(x=>x.id===A.get(p.id)),n=counts.get(box.id),v=Math.floor(box.value/n);set(p,v,v>=120,'Доля: '+box.value+' ÷ '+n+(v>=120?' · согрелся':' · меньше 120'),box.label);}meta.boxes=d.choices.map(b=>({id:b.id,label:b.label,value:b.value,count:counts.get(b.id)??0,share:counts.get(b.id)?Math.floor(b.value/counts.get(b.id)):0}));note='Подарки поделены между выбравшими одну коробку.';}
 else if(room.id==='risk'){const sum=answered.reduce((x,p)=>x+A.get(p.id),0),safe=sum<=d.capacity;for(const p of answered){const x=A.get(p.id),v=safe?x*100:x===1?80:0;set(p,v,v>0,safe?'Котёл выдержал':x===1?'Осторожность спасла':'Перегрузка',String(x));}meta={...meta,sum,capacity:d.capacity,safe};note='Выбрано '+sum+' из '+d.capacity+' допустимых жетонов.';}
 else if(room.id==='auction'){const bids=answered.map(p=>A.get(p.id)),max=Math.max(0,...bids),winningBid=auctionWinningBid(bids),win=answered.find(p=>winningBid>0&&A.get(p.id)===winningBid),cost=win?auctionCost(winningBid):0;for(const p of answered){const x=A.get(p.id),winner=win?.id===p.id,points=winner?d.prize-cost:0,duplicated=x>0&&bids.filter(v=>v===x).length>1;set(p,points,winner,winner?'Приз '+d.prize+' − '+cost+' за ставку':x===0?'Пропустил торг':duplicated?'Ставка повторилась · очки сохранены':'Ставка не победила · очки сохранены',String(x));}meta={...meta,prize:d.prize,max,winningBid,cost,winner:win?.id??null};note=max===0?'Торг не состоялся: ненулевых ставок нет.':win?'Победила наибольшая неповторившаяся ставка: '+winningBid+'. Платит только победитель.':'Все ненулевые ставки повторились. Очки остались у гостей.';}
 else if(room.id==='unique'){const c=new Map();for(const p of answered)c.set(A.get(p.id),(c.get(A.get(p.id))??0)+1);for(const p of answered){const x=A.get(p.id),ok=c.get(x)===1;set(p,ok?220:0,ok,ok?'Ваша дверь свободна':'Сосед выбрал ту же дверь',String(x));}meta.doors=d.choices.map(x=>({number:x,count:c.get(x)??0,open:c.get(x)===1}));note='Уникальный выбор приносит 220 очков.';}
 else if(room.id==='estimate'){const e=resolveInventory(d,A,this.players);for(const v of e.entries){const p=this.players.find(x=>x.id===v.id);set(p,v.points,v.good,v.reason,v.answer);}({correct,note,meta}=e);}
 else if(room.id==='bluff'){for(const p of answered){const vote=A.get(p.id),ok=vote===d.trueVote;set(p,ok?150:0,ok,ok?'Нашёл истину':'Поверил версии',d.votes.find(x=>x.id===vote)?.label??'');}
 // Author bonus is accumulated independently of iteration order.
 for(const p of this.players){const vote=A.get(p.id),base=vote===d.trueVote?150:0;const credited=answered.map(x=>d.authorship.get(A.get(x.id))??[]).filter(authors=>authors.includes(p.id)),votesFor=credited.length;const bonus=credited.reduce((sum,authors)=>sum+Math.floor(100/authors.length),0);delta.set(p.id,base+bonus);if(votesFor){good.set(p.id,true);reason.set(p.id,(reason.get(p.id)??'')+' · поверили: '+votesFor);}}correct=d.truth;meta.votes=d.votes.map(x=>({label:x.label,count:answered.filter(p=>A.get(p.id)===x.id).length,correct:x.id===d.trueVote}));note=d.note;}
 else if(room.id==='signal'){for(const p of answered){const v=A.get(p.id),ok=v.correct;set(p,ok?220:0,ok,ok?'Сигнал пойман':'Нажал не в тот момент',v.signal);}correct=d.target;meta.sequence=d.signals;meta.target=d.target;note='Нужно было дождаться символа «'+d.target+'».';}
 else if(room.id==='order'){for(const p of answered){const v=A.get(p.id),matches=v.filter((x,i)=>x===d.correct[i]).length,ok=matches===d.correct.length;set(p,matches*60,ok,matches+' из '+d.correct.length+' на месте',v.join(' → '));}correct=d.correct.join(' → ');meta.sequence=d.correct;note=d.note??'Сравните порядок.';}
 else if(room.id==='word'){for(const p of answered){const x=A.get(p.id),ok=d.accept.some(y=>normalize(y)===normalize(x));set(p,ok?220:0,ok,ok?'Слово найдено':'Другое слово',x);}correct=d.correct;}
 else if(room.id==='memory'){for(const p of answered){const x=A.get(p.id),ok=x===d.correct;set(p,ok?220:0,ok,ok?'Вы запомнили':'Не то украшение',x);}correct=d.correct;meta.ornament=d.correct;note='Исчезло украшение «'+d.correct+'». Остальные остались на ёлке.';}
 else {for(const p of answered){const x=A.get(p.id),ok=x===d.correct;set(p,ok?220:0,ok,ok?'Задача решена':'Ответ неверен',d.choices.find(y=>y.id===x)?.label??'');}correct=d.choices.find(x=>x.id===d.correct)?.label;note=d.note;}
 const warmBefore=this.players.filter(p=>p.sparks>0).length,usedStorm=heatStatus(this.storm);const entries=this.players.map(p=>{const ok=good.get(p.id),rawPoints=delta.get(p.id),wasRisk=p.atRisk||Boolean(d.stormTrial&&p.sparks>0),before=p.sparks;let points=rawPoints,why=reason.get(p.id);const effectChanges=[];const changes=(id,kind,extra={})=>effectChanges.push({id,kind,...extra});const earn=(id,label)=>{if(!p.effects[id]){p.effects[id]=true;why+=' · '+label;changes(id,'earned');}};
  // Effects never change correctness, timer, or hidden choice; they expire deterministically.
  if(p.effects.boost){p.effects.boost=false;if(ok&&points>0){points+=50;why+=' · Мандарин +50';changes('boost','used',{points:50});}else changes('boost','expired');}
  if(p.effects.frost){p.effects.frost=false;if(points>0){const penalty=Math.min(40,points);points-=penalty;why+=' · Ледышка −'+penalty;changes('frost','used',{points:-penalty});}else changes('frost','expired');}
  const h=heatOutcome({sparks:p.sparks,atRisk:wasRisk,good:ok,rawPoints,shield:p.effects.shield,roomId:room.id,ledger:p.heatLedger,storm:this.storm});
  p.sparks=h.sparks;p.heatLedger=h.ledger;p.effects.shield=h.shield;
  if(h.shieldUsed){why+=' · Варежка спасла тепло';changes('shield','used');}
  if(h.shieldEarned){why+=' · получена Варежка';changes('shield','earned');}
  if(h.rejoined)why+=' · лёд треснул, вернулся';
  else if(h.reviveProgressed)why+=' · отогрев '+h.ledger.reviveProgress+'/2';
  else if(h.delta<0)why+=' · −'+(-h.delta)+' тепла'+(p.sparks===0?' · замёрз, но играет':'');
  else if(h.kept)why+=' · тепло сохранено';
  if(ok&&['word','unique'].includes(room.id))earn('boost','получен Мандарин');if(!ok&&room.id==='risk'&&A.has(p.id)&&A.get(p.id)>=2&&!meta.safe)earn('frost','получена Ледышка');if(!ok&&room.id==='bluff'&&A.has(p.id))earn('echo','получено Сомнение');
  p.atRisk=false;const result=this.playerResult(p,points,ok,why,entryAnswer.get(p.id),effectChanges);return {...result,wasRisk,sparkDelta:p.sparks-before,reviveUsed:Boolean(p.heatLedger?.reviveUsed),reviveProgress:p.heatLedger?.reviveProgress??0};});if(this.config.automatic)this.storm=advanceStorm(this.storm,warmBefore,this.players.filter(p=>p.sparks>0).length);meta.storm=usedStorm;meta.stormTrial=Boolean(d.stormTrial);const newClue=!this.evidence.has(room.id);this.evidence.add(room.id);this.setPhase('challengeResult');this.result={correct,note,text:room.name,entries,meta,newClue};this.bump();}
 prepareFinal(){const sorted=[...this.players].sort((a,b)=>(this.config.automatic?Number(b.sparks>0)-Number(a.sparks>0):0)||(b.score+b.sparks*35)-(a.score+a.sparks*35)||b.score-a.score||b.correct-a.correct||this.tieOrder.indexOf(a.id)-this.tieOrder.indexOf(b.id));sorted.forEach((p,i)=>{p.race=Math.round(3*(sorted.length-1-i)/Math.max(1,sorted.length-1));p.effects=emptyEffects();});this.finalIndex=0;}
 complete(forced=null){if(this.phase==='finalResult'){for(const q of this.finalPlan.slice(this.finalIndex+1))this.history.delete(q.text);this.finalPlan=this.finalPlan.slice(0,this.finalIndex+1);}const sorted=[...this.players].sort((a,b)=>b.race-a.race||b.score-a.score||b.correct-a.correct||this.tieOrder.indexOf(a.id)-this.tieOrder.indexOf(b.id));const top=sorted[0],leaders=sorted.filter(p=>p.race===top.race&&p.score===top.score&&p.correct===top.correct);if(!forced&&leaders.length>1){this.tieLeaders=leaders.map(p=>p.id);this.tieAttempt=1;this.tieData=this.variant('tie',estimates);this.tieWinner=null;this.setPhase('tieIntro');return;}this.winner=forced??top.id;const winIndex=sorted.findIndex(p=>p.id===this.winner);if(winIndex>0)sorted.unshift(...sorted.splice(winIndex,1));const finish=()=>{this.setPhase('complete');this.result={entries:sorted.map((p,i)=>({id:p.id,name:p.name,avatar:p.avatar,rank:i+1,score:p.score,sparks:p.sparks,race:p.race,correct:p.correct})),winner:this.winner,note:forced?'Победитель определён дополнительным испытанием; при тройной ничьей — заранее разыгранным жребием.' :'Порядок: дистанция, очки и верные ответы.'};this.bump();};this.travel('verdict','complete',finish);}
 resolveTie(){const d=this.tieData,A=this.answers,eligible=this.players.filter(p=>this.tieLeaders.includes(p.id)),dist=eligible.map(p=>({p,value:A.get(p.id),distance:A.has(p.id)?Math.abs(A.get(p.id)-d.target):Infinity})),best=Math.min(...dist.map(x=>x.distance)),winners=dist.filter(x=>Number.isFinite(best)&&x.distance===best);this.tieWinner=winners.length===1?winners[0].p.id:null;if(winners.length>1)this.tieLeaders=winners.map(x=>x.p.id);this.setPhase('tieResult');this.players.forEach(p=>{p.last=null;});for(const x of dist)x.p.last={good:x.p.id===this.tieWinner,delta:0,reason:x.value===undefined?'Нет ответа':'Отклонение: '+x.distance,answer:x.value===undefined?null:String(x.value)};this.result={correct:String(d.target),note:d.note,text:'Дополнительное испытание',entries:dist.map(x=>({id:x.p.id,name:x.p.name,avatar:x.p.avatar,score:x.p.score,sparks:x.p.sparks,race:x.p.race,good:x.p.id===this.tieWinner,delta:0,reason:x.value===undefined?'Нет ответа':'Отклонение: '+x.distance,answer:x.value===undefined?null:String(x.value)})),tieWinner:this.tieWinner};this.bump();}
 publicState(token){this.tick();const me=this.who(token);if(me)me.lastSeen=this.now();const playing=['question','challenge','bluffVote','finalQuestion','tieQuestion'].includes(this.phase);let question=null,challenge=null;if(['questionIntro','question','questionResult'].includes(this.phase)){const q=this.quizPlan[this.index];if(q)question={text:q.text,options:q.options,voice:q.voice};}if(['finalIntro','finalQuestion','finalResult'].includes(this.phase)&&this.phase!=='finalIntro'){const q=this.finalPlan[this.finalIndex];question={text:q.text,options:q.options,voice:q.voice};}const tie=this.phase.startsWith('tie')?{prompt:this.tieData?.prompt,min:this.tieData?.min,max:this.tieData?.max,leaders:this.tieLeaders,attempt:this.tieAttempt}:null;const c=this.currentChallenge;if(c&&['challengeIntro','preview','challenge','bluffVote','challengeResult'].includes(this.phase)){const d=c.data;challenge={room:c.room,kind:d.kind??c.room.id,variantId:d.variantId,variantLabel:d.label,knownRoom:this.evidence.has(c.room.id),stormTrial:Boolean(d.stormTrial),stormWarn:d.stormWarn??null,prompt:this.phase==='bluffVote'?'Найдите подлинную запись для «'+d.term+'».':d.prompt,choices:this.phase==='bluffVote'?d.votes:d.choices};if(d.kind==='keylock')Object.assign(challenge,keyLockPublic(d));else if(d.kind==='train-dispatch')Object.assign(challenge,trainDispatchPublic(d));else if(d.kind==='kitchen-sort')Object.assign(challenge,kitchenSortPublic(d,this.phase));else if(d.kind==='snowball')Object.assign(challenge,snowballPublicData(d,this.phase,me));else if(d.kind==='garland')Object.assign(challenge,garlandPublicData(d));else if(d.kind==='inventory')Object.assign(challenge,inventoryPublicData(d,this.phase,Math.max(0,this.now()-this.phaseStarted),(this.deadline-this.phaseStarted)/1000,!me));else if(EXTRA_VARIANTS[c.room.id])Object.assign(challenge,extraPublicData(d,this.phase));if(this.phase==='challenge'&&d.voice)challenge.voice=d.voice;if(this.phase==='preview'&&d.kind!=='inventory')challenge.preview=d.preview;if(['challenge','challengeResult'].includes(this.phase)&&c.room.id==='memory'){challenge.remaining=d.remaining;challenge.remainingSlots=d.remainingSlots;}if(this.phase==='challenge'&&c.room.id==='signal')challenge.signal=this.signalNow();if(c.room.id==='auction'&&me)challenge.maxBid=maxAuctionBid(me.score);if(me&&this.phase==='bluffVote')challenge.own=d.votes.find(x=>d.authorship.get(x.id)?.includes(me.id))?.id??null;for(const k of ['capacity','prize','min','max','term'])if(d[k]!==undefined)challenge[k]=d[k];}
 const state={version:this.version,avatars:this.avatars,turn:this.turn,phase:this.phase,transition:this.phase==='transition'?this.transition:null,evidenceCount:this.evidence.size,enabledRoomCount:this.enabledRoomIds.length,totalRoomTypes:rooms.length,heat:heatStatus(this.storm),serverNow:this.now(),deadline:this.deadline,readUntil:this.readUntil,aside:this.aside,phaseStarted:this.phaseStarted,automatic:this.config.automatic,retryQuestion:this.retryQuestion,skipRoom:this.phase==='questionResult'&&this.skipRoom,alive:this.players.filter(p=>p.sparks>0).length,finalReason:this.finalReason,raceGoal:this.raceGoal,round:this.index+1,total:this.roomPlan.length||this.config.rounds,finalRound:this.finalIndex+1,finalTotal:this.finalPlan.length||5,config:this.phase==='lobby'?{...this.config,enabledRoomIds:[...this.enabledRoomIds]}:undefined,hostId:this.hostId,hostOffline:this.now()-(this.players.find(x=>x.id===this.hostId)?.lastSeen??this.now())>=30000,tie,players:this.players.map(p=>({id:p.id,name:p.name,bot:Boolean(p.bot),nameVoice:this.questionVoices.get(nameVoiceId(p.name))?.url??null,avatar:p.avatar,hat:p.hat??0,detail:p.detail??0,score:p.score,sparks:p.sparks,atRisk:p.atRisk,reviveUsed:Boolean(p.heatLedger?.reviveUsed),reviveProgress:p.heatLedger?.reviveProgress??0,race:p.race,effects:{...p.effects},connected:p.bot||this.now()-p.lastSeen<15000,answered:playing&&this.answers.has(p.id),last:['questionResult','challengeResult','finalResult','tieResult','complete'].includes(this.phase)?p.last:null})),me:me?{id:me.id,host:me.id===this.hostId,submitted:playing&&this.answers.has(me.id),canTie:this.tieLeaders.includes(me.id),score:me.score,sparks:me.sparks,atRisk:me.atRisk,race:me.race}:null,answered:this.answers.size,required:this.phase==='tieQuestion'?this.tieLeaders.length:this.players.length,question,challenge,result:this.result,winner:this.phase==='complete'?this.winner:null,roomPlan:this.phase==='lobby'?null:(this.config.automatic?this.roomPlan.slice(0,this.index+1):this.roomPlan).map(r=>({id:r.id,name:r.name,tag:r.tag})),seed:this.phase==='complete'?this.seed:undefined};state.advanceAfter=this.directingTiming&&this.storyVoices.size?directedAdvance(state,id=>this.storyVoices.get(id)??[...this.questionVoices.values()].find(c=>c.url===id)?.seconds??0):null;if(state.advanceAfter!==null){if(this.advanceOverride!==null)state.advanceAfter=this.advanceOverride;if(this.voicePlayback?.kind==='primary'&&!this.voicePlayback.reading)state.advanceAfter=Math.max(state.advanceAfter,this.voicePlayback.until);}return state;}
}
