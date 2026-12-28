// Original local scores, foley and prerecorded narrator. Audio is unlocked by a TV click.
import {revealDelay} from './cinema.js';
import {storyFor} from './story.js';
import {midRoundBanter,addressedGuest} from './banter.js';
import {speechPlan,revealLead,BEAT_PAUSE} from './director.js';
import {LINES} from './story-lines.js';
import {SHOTS} from './cutscene.js';
import {hasRoomMaterial,roomMaterialEvent,keyLockMaterialEvents} from './room-foley.js';
const ROOM_RESULT=new Set(['boxes','memory','risk','word','order','bluff','logic','signal','auction','unique','estimate','sequence']);
const roomAudio=id=>({dial:'signal',route:'unique',receipt:'auction',snowball:'memory',garland:'logic'}[id]??id);
const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));
export function cueFor(prev,next){if(!prev||!next)return null;if(prev.turn!==next.turn){if(Number.isInteger(prev.turn)&&Number.isInteger(next.turn)&&next.turn!==prev.turn+1)return null;if(next.phase==='transition')return SHOTS[next.transition?.kind]?.cue??'room';if(prev.phase==='transition'&&['questionIntro','challengeIntro','finalIntro','tieIntro','question','finalQuestion','challenge','preview'].includes(next.phase))return null;if(next.phase==='complete')return 'midnight';if(['questionIntro','challengeIntro','finalIntro','tieIntro'].includes(next.phase))return 'room';if(['question','finalQuestion','tieQuestion'].includes(next.phase))return 'question';if(next.phase==='preview')return ['inventory','dial'].includes(next.challenge?.kind)?null:'memory';if(next.phase==='bluffVote')return 'paper';if(['questionResult','finalResult','tieResult'].includes(next.phase)){return next.result?.entries?.some(x=>x.good)?'correct':'wrong';}if(next.phase==='challengeResult'){const id=roomAudio(next.result?.meta?.room);if(next.players.some(p=>p.sparks===0&&(prev.players.find(x=>x.id===p.id)?.sparks??0)>0))return 'freeze';return hasRoomMaterial(next.result?.meta?.room)?null:ROOM_RESULT.has(id)?'room-'+id:'correct';}if(next.phase==='challenge')return 'question';}if(next.phase==='lobby'&&next.players.length>prev.players.length)return 'join';if(next.challenge?.kind!=='radio-v2'&&next.challenge?.signal?.step!==prev.challenge?.signal?.step&&next.challenge?.signal?.current)return 'signal';if(next.answered>prev.answered&&next.turn===prev.turn)return 'answer';return null;}
export function ambientFor(s){if(!s||s.phase==='lobby')return 'lobby';if(s.phase==='transition'){const k=s.transition?.kind;if(['finale','pursuit','verdict'].includes(k))return 'final';if(k==='arrival')return 'prologue';if(['ready','blackout'].includes(k))return ROOM_RESULT.has(roomAudio(s.transition?.room?.id))?roomAudio(s.transition.room.id):'quiz';return 'quiz';}if(s.phase.startsWith('final')||s.phase.startsWith('tie')||s.phase==='complete')return 'final';const room=roomAudio(s.challenge?.room?.id);if(ROOM_RESULT.has(room))return room;if(s.phase==='questionIntro'&&storyFor(s).id==='prologue')return 'prologue';return 'quiz';}
// Horror Foley is event-driven. A loud surprise never competes with the question.
export function dramaticFor(prev,next){
 if(!prev||!next||prev.turn===next.turn||Number.isInteger(prev.turn)&&Number.isInteger(next.turn)&&next.turn!==prev.turn+1)return null;
 const entries=next.result?.entries??[],room=next.result?.meta?.room;
 if(next.phase==='challengeResult'){
  if(entries.some(p=>p.sparkDelta<0&&p.sparks===0)){
   const names=['scream-male','scream-female','scream-demon'],idx=((next.round??1)-1)%names.length;
   return {name:names[idx],duration:1800,delay:revealDelay(next.phase,room)};
  }
  if(entries.filter(p=>p.sparkDelta<0).length>=2||(room==='risk'&&next.result?.meta?.safe===false))return {name:'gasp',duration:1150,delay:revealDelay(next.phase,room)};
  if(room==='bluff'&&next.result?.meta?.votes?.some(v=>!v.correct&&v.count>=2))return {name:'laugh',duration:2350,delay:revealDelay(next.phase,room)};
 }
 if(['questionResult','finalResult'].includes(next.phase)&&entries.length>=2&&entries.every(x=>!x.good))return {name:'gasp',duration:1150,delay:revealDelay(next.phase)};
 return null;
}
export class StageAudio{
 constructor({makeAudio=src=>new Audio(src),now=()=>performance.now(),frame=fn=>requestAnimationFrame(fn),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){this.makeAudio=makeAudio;this.now=now;this.frame=frame;this.schedule=schedule;this.cancel=cancel;this.phaseTimers=[];this.currentDramatic=null;this.currentMaterial=null;this.materialKeys=new Set();this.materialGain=1;this.sfxOn=false;this.musicOn=false;this.voiceOn=false;this.sfxVolume=.46;this.musicVolume=.27;this.voiceVolume=.80;this.lastCue=null;this.lastTick='';this.currentCue=null;this.currentTick=null;this.currentMusic=null;this.currentVoice=null;this.musicName=null;this.scene='lobby';this.musicGeneration=0;this.voiceGeneration=0;this.voiceSpeaking=false;this.activeState=null;this.lastVoiceKey='';this.banterTurn=null;this.playingQueue=null;}
 effect(name){if(!this.sfxOn||!name||this.voiceSpeaking)return false;try{if(this.currentCue){this.currentCue.pause();this.currentCue.currentTime=0;}const a=this.makeAudio('/art/audio/sfx-'+name+'.ogg');a.volume=this.sfxVolume*(name==='tick'?.45:name==='join'||name==='answer'?.65:name==='midnight'?.71:1);this.currentCue=a;this.lastCue=name;Promise.resolve(a.play()).catch(()=>{});return true;}catch{return false;}}
 toggleEffects(){this.sfxOn=!this.sfxOn;if(this.sfxOn)this.effect('join');else{try{this.currentCue?.pause();this.currentTick?.pause();this.currentDramatic?.pause();this.currentMaterial?.pause();}catch{}}return this.sfxOn;}
 toggleMusic(){this.musicOn=!this.musicOn;if(this.musicOn)this.setScene(this.scene,true);else{this.musicGeneration++;try{this.currentMusic?.pause();}catch{}this.currentMusic=null;this.musicName=null;}return this.musicOn;}
 toggleVoice(){this.voiceOn=!this.voiceOn;if(this.voiceOn)this.speakStory(this.activeState,true);else this.stopVoice();return this.voiceOn;}
 toggleAll(){const on=!(this.sfxOn&&this.musicOn&&this.voiceOn);if(this.sfxOn!==on)this.toggleEffects();if(this.musicOn!==on)this.toggleMusic();if(this.voiceOn!==on)this.toggleVoice();return on;}
 setEffectsVolume(value){this.sfxVolume=clamp(value);if(this.currentCue)this.currentCue.volume=this.sfxVolume;if(this.currentMaterial)this.currentMaterial.volume=this.sfxVolume*this.materialGain;}
 setMusicVolume(value){this.musicVolume=clamp(value);if(this.currentMusic)this.currentMusic.volume=this.musicTarget();}
 setVoiceVolume(value){this.voiceVolume=clamp(value);if(this.currentVoice)this.currentVoice.volume=this.voiceVolume;}
 musicTarget(){return this.musicVolume*(this.voiceSpeaking?.30:1);}
 setDuck(on){this.voiceSpeaking=on;if(on)this.stopFoley();if(this.currentMusic)this.currentMusic.volume=this.musicTarget();}
 stopFoley(){for(const a of [this.currentCue,this.currentTick,this.currentDramatic,this.currentMaterial])try{a?.pause();}catch{}}
 stopVoice(){const old=this.playingQueue;this.playingQueue=null;if(old)this.voiceEvent?.(old.turn,old.kind,'done');this.voiceGeneration++;try{this.currentVoice?.pause();}catch{}this.currentVoice=null;this.setDuck(false);this.caption?.('');}
 speakStory(s,force=false){if(!s||!this.voiceOn)return;/* A live radio sequence cannot be interrupted by replaying the instruction. */if(s.phase==='challenge'&&s.challenge?.room?.id==='signal'&&s.readUntil!=null&&s.serverNow>=s.readUntil)return;const ids=speechPlan(s),key=s.turn+':'+ids.join(':');if(!force&&this.lastVoiceKey===key)return;this.lastVoiceKey=key;this.stopVoice();this.playVoiceIds(ids,'primary',s.turn);}
 playVoiceIds(ids,kind='primary',turn=this.activeState?.turn){if(!this.voiceOn||!ids.length)return;const gen=this.voiceGeneration;this.playingQueue={turn,kind};this.voiceEvent?.(turn,kind,'start');this.setDuck(true);const nextClip=()=>{if(gen!==this.voiceGeneration||!this.voiceOn)return;if(!ids.length){this.currentVoice=null;this.setDuck(false);this.caption?.('');const old=this.playingQueue;this.playingQueue=null;if(old)this.voiceEvent?.(old.turn,old.kind,'done');return;}const id=ids.shift();let a;try{const url=/^\/(?:art\/)?question-voice\/[qn]-[a-f0-9]{20}\.(?:ogg|mp3)$/.test(id)?id:'/art/voice/'+id+'.ogg';a=this.makeAudio(url);this.currentVoice=a;a.volume=this.voiceVolume;this.caption?.(LINES[id]??'',id);let done=false;const advance=()=>{if(done)return;done=true;if(gen===this.voiceGeneration){if(ids.length)this.schedule(nextClip,BEAT_PAUSE);else nextClip();}};a.onended=advance;a.onerror=advance;Promise.resolve(a.play()).catch(advance);}catch{if(gen===this.voiceGeneration)nextClip();}};nextClip();}
 setScene(name,force=false){this.scene=name;if(!this.musicOn||(!force&&this.musicName===name))return;const gen=++this.musicGeneration,old=this.currentMusic,oldVol=old?.volume??0;try{const next=this.makeAudio('/art/audio/amb-'+name+'.ogg');next.loop=true;next.volume=0;this.currentMusic=next;this.musicName=name;Promise.resolve(next.play()).catch(()=>{if(this.currentMusic===next){this.currentMusic=null;this.musicName=null;}});const start=this.now();const fade=t=>{if(gen!==this.musicGeneration){try{old?.pause();}catch{}return;}const k=Math.max(0,Math.min(1,(t-start)/550));next.volume=this.musicTarget()*k;if(old)old.volume=oldVol*(1-k);if(k<1)this.frame(fade);else try{old?.pause();}catch{}};this.frame(fade);}catch{}}
 cancelPhaseAudio(){for(const id of this.phaseTimers)this.cancel(id);this.phaseTimers=[];this.stopFoley();this.currentDramatic=null;this.currentMaterial=null;this.materialKeys.clear();}
 later(turn,fn,ms){if(ms<=0){fn();return;}this.phaseTimers.push(this.schedule(()=>{if(this.activeState?.turn===turn)fn();},ms));}
 dramatic(name){if(!this.sfxOn||this.voiceSpeaking)return;try{const a=this.makeAudio('/art/audio/sfx-horror-'+name+'.ogg');a.volume=this.sfxVolume*(name.startsWith('scream')?.90:.66);this.currentDramatic=a;Promise.resolve(a.play()).catch(()=>{});}catch{}}
 material(event){if(!event||!this.sfxOn||this.voiceSpeaking)return false;try{this.currentMaterial?.pause();const a=this.makeAudio('/art/audio/sfx-room-'+event.name+'.ogg');this.materialGain=event.gain;a.volume=this.sfxVolume*event.gain;this.currentMaterial=a;Promise.resolve(a.play()).catch(()=>{});return true;}catch{return false;}}
 queueMaterial(prev,next){for(const event of [roomMaterialEvent(prev,next),...keyLockMaterialEvents(prev,next)]){if(!event||this.materialKeys.has(event.key))continue;this.materialKeys.add(event.key);const queued=this.now(),turn=next.turn;if(!this.sfxOn)continue;this.later(turn,()=>{if(this.now()-queued<=event.delay+event.window)this.material(event);},event.delay);}}
 update(prev,next){this.activeState=next;this.setScene(ambientFor(next));const cue=cueFor(prev,next);if(!prev||prev.turn!==next.turn){
  this.cancelPhaseAudio();this.banterTurn=null;
  const drama=this.sfxOn?dramaticFor(prev,next):null;
  this.stopVoice();const turn=next.turn,age=Number.isFinite(next.serverNow)&&Number.isFinite(next.phaseStarted)?Math.max(0,next.serverNow-next.phaseStarted):0;
  const freshCue=(at,fn)=>{if(age>at+850)return;const delay=Math.max(0,at-age),queued=this.now();this.later(turn,()=>{if(this.now()-queued<=delay+850-Math.max(0,age-at))fn();},delay);};
  if(drama)freshCue(drama.delay,()=>{if(cue)this.effect(cue);this.dramatic(drama.name);});
  else if(next.phase.endsWith('Result'))freshCue(revealDelay(next.phase,next.result?.meta?.room),()=>{if(cue)this.effect(cue);});
  else if(cue)freshCue(0,()=>this.effect(cue));
  // Results must first be visible; foley and reveal complete before the line.
  const lead=revealLead(next);
  this.later(turn,()=>this.speakStory(this.activeState),lead);
 }else {if(cue&&!(this.voiceSpeaking&&cue==='answer'))this.effect(cue);if(this.voiceOn&&!this.voiceSpeaking&&this.banterTurn!==next.turn){const id=next.aside===undefined?midRoundBanter(prev,next):next.aside?.id;if(id){this.banterTurn=next.turn;const guest=addressedGuest(next,prev,id);this.playVoiceIds([next.aside===undefined?guest?.nameVoice:next.aside?.nameVoice,id].filter(Boolean),'aside',next.turn);}}}this.queueMaterial(prev,next);}
 countdown(turn,seconds,waiting){if(!this.sfxOn||!waiting||seconds<1||this.voiceSpeaking)return;const key=turn+':'+seconds;if(key===this.lastTick)return;this.lastTick=key;try{this.currentTick?.pause();const a=this.makeAudio('/art/audio/sfx-tick.ogg');a.volume=this.sfxVolume*(seconds<=5?.42:.12);this.currentTick=a;Promise.resolve(a.play()).catch(()=>{});}catch{}}
}
