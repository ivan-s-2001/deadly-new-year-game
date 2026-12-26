// Original local scores, foley and prerecorded narrator. Audio is unlocked by a TV click.
import {revealDelay} from './cinema.js';
import {storyFor} from './story.js';
import {resultBanter,midRoundBanter,addressedGuest} from './banter.js';
const ROOM_RESULT=new Set(['boxes','memory','risk','word','order','bluff','logic','signal','auction','unique','estimate','sequence']);
const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));
export function cueFor(prev,next){if(!prev||!next)return null;if(prev.turn!==next.turn){if(next.phase==='complete')return 'midnight';if(['questionIntro','challengeIntro','finalIntro','tieIntro'].includes(next.phase))return 'room';if(['question','finalQuestion','tieQuestion'].includes(next.phase))return 'question';if(next.phase==='preview')return 'memory';if(next.phase==='bluffVote')return 'paper';if(['questionResult','finalResult','tieResult'].includes(next.phase)){return next.result?.entries?.some(x=>x.good)?'correct':'wrong';}if(next.phase==='challengeResult'){const id=next.result?.meta?.room;if(next.players.some(p=>p.sparks===0&&(prev.players.find(x=>x.id===p.id)?.sparks??0)>0))return 'freeze';return ROOM_RESULT.has(id)?'room-'+id:'correct';}if(next.phase==='challenge')return 'question';}if(next.phase==='lobby'&&next.players.length>prev.players.length)return 'join';if(next.challenge?.signal?.step!==prev.challenge?.signal?.step&&next.challenge?.signal?.current)return 'signal';if(next.answered>prev.answered&&next.turn===prev.turn)return 'answer';return null;}
export function ambientFor(s){if(!s||s.phase==='lobby')return 'lobby';if(s.phase.startsWith('final')||s.phase.startsWith('tie')||s.phase==='complete')return 'final';const room=s.challenge?.room?.id;if(ROOM_RESULT.has(room))return room;if(s.phase==='questionIntro'&&storyFor(s).id==='prologue')return 'prologue';return 'quiz';}
// Horror Foley is event-driven. A loud surprise never competes with the question.
export function dramaticFor(prev,next){
 if(!prev||!next||prev.turn===next.turn)return null;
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
 constructor({makeAudio=src=>new Audio(src),now=()=>performance.now(),frame=fn=>requestAnimationFrame(fn),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){this.makeAudio=makeAudio;this.now=now;this.frame=frame;this.schedule=schedule;this.cancel=cancel;this.phaseTimers=[];this.currentDramatic=null;this.sfxOn=false;this.musicOn=false;this.voiceOn=false;this.sfxVolume=.46;this.musicVolume=.27;this.voiceVolume=.80;this.lastCue=null;this.lastTick='';this.currentCue=null;this.currentTick=null;this.currentMusic=null;this.currentVoice=null;this.musicName=null;this.scene='lobby';this.musicGeneration=0;this.voiceGeneration=0;this.voiceSpeaking=false;this.activeState=null;this.lastVoiceKey='';this.banterTurn=null;}
 effect(name){if(!this.sfxOn||!name)return false;try{if(this.currentCue){this.currentCue.pause();this.currentCue.currentTime=0;}const a=this.makeAudio('/art/audio/sfx-'+name+'.ogg');a.volume=this.sfxVolume*(name==='tick'?.45:name==='join'||name==='answer'?.65:name==='midnight'?.71:1);this.currentCue=a;this.lastCue=name;Promise.resolve(a.play()).catch(()=>{});return true;}catch{return false;}}
 toggleEffects(){this.sfxOn=!this.sfxOn;if(this.sfxOn)this.effect('join');else{try{this.currentCue?.pause();this.currentTick?.pause();this.currentDramatic?.pause();}catch{}}return this.sfxOn;}
 toggleMusic(){this.musicOn=!this.musicOn;if(this.musicOn)this.setScene(this.scene,true);else{this.musicGeneration++;try{this.currentMusic?.pause();}catch{}this.currentMusic=null;this.musicName=null;}return this.musicOn;}
 toggleVoice(){this.voiceOn=!this.voiceOn;if(this.voiceOn)this.speakStory(this.activeState,true);else this.stopVoice();return this.voiceOn;}
 toggleAll(){const on=!(this.sfxOn&&this.musicOn&&this.voiceOn);if(this.sfxOn!==on)this.toggleEffects();if(this.musicOn!==on)this.toggleMusic();if(this.voiceOn!==on)this.toggleVoice();return on;}
 setEffectsVolume(value){this.sfxVolume=clamp(value);if(this.currentCue)this.currentCue.volume=this.sfxVolume;}
 setMusicVolume(value){this.musicVolume=clamp(value);if(this.currentMusic)this.currentMusic.volume=this.musicTarget();}
 setVoiceVolume(value){this.voiceVolume=clamp(value);if(this.currentVoice)this.currentVoice.volume=this.voiceVolume;}
 musicTarget(){return this.musicVolume*(this.voiceSpeaking?.30:1);}
 setDuck(on){this.voiceSpeaking=on;if(this.currentMusic)this.currentMusic.volume=this.musicTarget();}
 stopVoice(){this.voiceGeneration++;try{this.currentVoice?.pause();}catch{}this.currentVoice=null;this.setDuck(false);}
 speakStory(s,force=false){if(!s||!this.voiceOn)return;const story=storyFor(s),reaction=resultBanter(s),questionVoice=['question','finalQuestion'].includes(s.phase)?s.question?.voice:null,key=s.turn+':'+(questionVoice??reaction??story.id??'');if(!force&&this.lastVoiceKey===key)return;this.lastVoiceKey=key;this.stopVoice();const guest=addressedGuest(s,null,reaction);const ids=questionVoice?[questionVoice]:reaction?[guest?.nameVoice,reaction,story.id,story.follow].filter(Boolean):[guest?.nameVoice,story.id,story.follow].filter(Boolean);this.playVoiceIds(ids);}
 playVoiceIds(ids){if(!this.voiceOn||!ids.length)return;const gen=this.voiceGeneration;this.setDuck(true);const nextClip=()=>{if(gen!==this.voiceGeneration||!this.voiceOn)return;if(!ids.length){this.currentVoice=null;this.setDuck(false);return;}const id=ids.shift();let a;try{const url=/^\/(?:art\/)?question-voice\/[qn]-[a-f0-9]{20}\.(?:ogg|mp3)$/.test(id)?id:'/art/voice/'+id+'.ogg';a=this.makeAudio(url);this.currentVoice=a;a.volume=this.voiceVolume;let done=false;const advance=()=>{if(done)return;done=true;if(gen===this.voiceGeneration)nextClip();};a.onended=advance;a.onerror=advance;Promise.resolve(a.play()).catch(advance);}catch{if(gen===this.voiceGeneration)nextClip();}};nextClip();}
 setScene(name,force=false){this.scene=name;if(!this.musicOn||(!force&&this.musicName===name))return;const gen=++this.musicGeneration,old=this.currentMusic,oldVol=old?.volume??0;try{const next=this.makeAudio('/art/audio/amb-'+name+'.ogg');next.loop=true;next.volume=0;this.currentMusic=next;this.musicName=name;Promise.resolve(next.play()).catch(()=>{if(this.currentMusic===next){this.currentMusic=null;this.musicName=null;}});const start=this.now();const fade=t=>{if(gen!==this.musicGeneration){try{old?.pause();}catch{}return;}const k=Math.max(0,Math.min(1,(t-start)/550));next.volume=this.musicTarget()*k;if(old)old.volume=oldVol*(1-k);if(k<1)this.frame(fade);else try{old?.pause();}catch{}};this.frame(fade);}catch{}}
 cancelPhaseAudio(){for(const id of this.phaseTimers)this.cancel(id);this.phaseTimers=[];try{this.currentDramatic?.pause();}catch{}this.currentDramatic=null;}
 later(turn,fn,ms){if(ms<=0){fn();return;}this.phaseTimers.push(this.schedule(()=>{if(this.activeState?.turn===turn)fn();},ms));}
 dramatic(name){if(!this.sfxOn)return;try{const a=this.makeAudio('/art/audio/sfx-horror-'+name+'.ogg');a.volume=this.sfxVolume*(name.startsWith('scream')?.90:.66);this.currentDramatic=a;Promise.resolve(a.play()).catch(()=>{});}catch{}}
 update(prev,next){this.activeState=next;this.setScene(ambientFor(next));const cue=cueFor(prev,next);if(!prev||prev.turn!==next.turn){
  this.cancelPhaseAudio();this.banterTurn=null;
  const drama=this.sfxOn?dramaticFor(prev,next):null;
  if(drama){
   this.stopVoice();const turn=next.turn;
   this.later(turn,()=>{if(cue)this.effect(cue);this.dramatic(drama.name);},drama.delay);
   this.later(turn,()=>this.speakStory(this.activeState),drama.delay+drama.duration);
  }else if(cue&&next.phase==='challengeResult'&&this.sfxOn){
   this.stopVoice();const turn=next.turn,delay=revealDelay(next.phase,next.result?.meta?.room);
   this.later(turn,()=>this.effect(cue),Math.max(0,delay-180));this.later(turn,()=>this.speakStory(this.activeState),delay+220);
  }else{if(cue)this.effect(cue);this.speakStory(next);}
 }else {if(cue)this.effect(cue);if(this.voiceOn&&!this.voiceSpeaking&&this.banterTurn!==next.turn){const id=midRoundBanter(prev,next);if(id){this.banterTurn=next.turn;const guest=addressedGuest(next,prev,id);this.playVoiceIds([guest?.nameVoice,id].filter(Boolean));}}}}
 countdown(turn,seconds,waiting){if(!this.sfxOn||!waiting||seconds<1||this.voiceSpeaking&&seconds>5)return;const key=turn+':'+seconds;if(key===this.lastTick)return;this.lastTick=key;try{this.currentTick?.pause();const a=this.makeAudio('/art/audio/sfx-tick.ogg');a.volume=this.sfxVolume*(seconds<=5?.42:.12);this.currentTick=a;Promise.resolve(a.play()).catch(()=>{});}catch{}}
}
