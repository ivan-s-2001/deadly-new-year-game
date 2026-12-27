import {storyFor} from './story.js';
import {resultBanter,addressedGuest} from './banter.js';
import {revealDelay} from './cinema.js';
// Every scene has exactly one authored speech queue.  No unrelated random
// lines can enter it.  The same queue determines the host's advance window.
export const BEAT_PAUSE=430;
export const AFTER_SPEECH=750;
export const READ_PAD=2.4;
export const isAdvancePhase=s=>['questionIntro','questionResult','challengeIntro','challengeResult','finalIntro','finalResult','tieIntro','tieResult','complete'].includes(s?.phase);
export function revealLead(s){
 const r=s.result?.entries??[],room=s.result?.meta?.room;
 const reveal=revealDelay(s.phase,room);
 if(s.phase==='challengeResult'){
  if(r.some(p=>p.sparkDelta<0&&p.sparks===0))return reveal+1800+300;
  if(r.filter(p=>p.sparkDelta<0).length>=2||(room==='risk'&&s.result?.meta?.safe===false))return reveal+1150+300;
  if(room==='bluff'&&s.result?.meta?.votes?.some(v=>!v.correct&&v.count>=2))return reveal+2350+300;
  return reveal+(room==='risk'?1800:1500)+300;
 }
 if(['questionResult','finalResult'].includes(s.phase)&&r.length>=2&&r.every(x=>!x.good))return reveal+1450;
 if(s.phase.endsWith('Result'))return reveal+1200;
 if(s.phase==='complete')return 7850;
 if(['questionIntro','challengeIntro','finalIntro','tieIntro'].includes(s.phase))return 1100;
 if(['question','finalQuestion','challenge'].includes(s.phase))return 800;
 if(s.phase==='bluffVote')return 900;
 return 0;
}
export function speechPlan(s){
 if(!s)return [];
 const story=storyFor(s),reaction=resultBanter(s);
 if(['question','finalQuestion'].includes(s.phase))return s.question?.voice?[s.question.voice]:[];
 if(s.phase==='challenge')return s.challenge?.voice?[s.challenge.voice]:[];
 if(s.phase==='challengeIntro'){
  const roles=s.players??[];
  const role=roles.some(p=>p.atRisk&&p.sparks>0)&&roles.some(p=>!p.atRisk&&p.sparks>0)?'banter-safe-room':null;
  // Role briefing only once; later rooms are allowed to breathe.
  return [s.challenge?.stormWarn,story.id,s.challenge?.knownRoom?null:story.follow,s.round===1?role:null].filter(Boolean);
 }
 if(s.phase==='challengeResult'){
  // Reveal and reaction first.  The evidence is a separate beat; do not
  // repeat a generic death line after the actual death reaction.
  const guest=addressedGuest(s,null,reaction);
  return [guest?.nameVoice,['freeze-again','thaw'].includes(story.follow)?story.follow:reaction,s.result?.newClue===false?null:story.id].filter(Boolean);
 }
 if(s.phase==='finalIntro')return [story.id,(s.round??1)<5?'final-revelation':null,story.follow].filter(Boolean);
 if(s.phase==='questionResult'||s.phase==='finalResult'||s.phase==='tieResult'){
  const guest=addressedGuest(s,null,reaction);
  return [guest?.nameVoice,reaction].filter(Boolean);
 }
 const guest=addressedGuest(s,null,reaction);
 return [guest?.nameVoice,story.id,story.follow].filter(Boolean);
}
export function directedAdvance(s,secondsFor){
 if(!isAdvancePhase(s))return null;
 const beats=speechPlan(s);
 const secs=beats.reduce((n,id)=>n+Math.max(0,Number(secondsFor(id))||0),0);
 if(!secs)return s.phaseStarted+revealLead(s)+1500;
 return s.phaseStarted+revealLead(s)+secs*1000+Math.max(0,beats.length-1)*BEAT_PAUSE+AFTER_SPEECH;
}
