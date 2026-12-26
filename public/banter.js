import {LINES} from './story-lines.js';

const bank={
 allWrong:['banter-allwrong-1','banter-allwrong-2','banter-allwrong-3'],
 allRight:['banter-allright-1','banter-allright-2','banter-allright-3'],
 half:['banter-mixed-1','banter-mixed-2','banter-mixed-3'],
 timeout:['banter-timeout-1','banter-timeout-2'],
 freeze:['banter-freeze-1','banter-freeze-2','banter-freeze-3'],
 sharedGift:['banter-gift-1','banter-gift-2'],
 risk:['banter-risk-1','banter-risk-2'],
 tieBid:['banter-auction-1','banter-auction-2'],
 success:['banter-success-1','banter-success-2','banter-success-3'],
 failure:['banter-failure-1','banter-failure-2','banter-failure-3'],
 waiting:['banter-wait-1','banter-wait-2','banter-wait-3'],
 first:['banter-first-1','banter-first-2']
};
export const BANTER_IDS=Object.values(bank).flat();
const pick=(group,s)=>{const a=bank[group];return a[(Math.max(0,s.round??1)+Math.max(0,s.finalRound??0)+Math.max(0,s.turn??0))%a.length];};
export function resultBanter(s){
 if(!['questionResult','challengeResult','finalResult','tieResult'].includes(s.phase))return null;
 const entries=s.result?.entries??[];if(!entries.length)return null;
 const good=entries.filter(p=>p.good).length,missing=entries.filter(p=>p.answer==null).length;
 if(s.phase==='challengeResult'){
  if(entries.some(p=>p.sparkDelta<0&&p.sparks===0))return pick('freeze',s);
  const m=s.result?.meta;
  if(m?.room==='boxes'&&m.boxes?.some(b=>b.count>=3))return pick('sharedGift',s);
  if(m?.room==='risk'&&m.safe===false)return pick('risk',s);
  if(m?.room==='auction'&&m.max>0&&!m.winner)return pick('tieBid',s);
  return pick(good>0?'success':'failure',s);
 }
 if(missing===entries.length)return pick('timeout',s);
 if(good===entries.length)return pick('allRight',s);
 if(good===0)return pick('allWrong',s);
 return pick('half',s);
}
export function midRoundBanter(prev,s){
 if(!prev||prev.turn!==s.turn||s.phase!=='question'||typeof s.deadline!=='number'||typeof s.serverNow!=='number')return null;
 const elapsed=s.serverNow-Math.max(s.phaseStarted,s.readUntil??0),remaining=s.deadline-s.serverNow;
 if(remaining<9000||s.answered>=s.required)return null;
 if(prev.answered===0&&s.answered===1&&elapsed>=0&&elapsed<6500&&(s.round??0)%3===1)return pick('first',s);
 if(s.answered===0&&elapsed>=14500&&elapsed<=17500)return pick('waiting',s);
 return null;
}
export function banterLine(id){return LINES[id]??''}

// Use an individually recorded vocative only when an event actually identifies
// exactly one guest. Unknown nicknames never trigger external TTS.
export function addressedGuest(s,prev=null,event=null){
 const players=s.players??[];if(s.phase==='complete')return players.find(p=>p.id===s.winner)??null;
 if(event?.startsWith('banter-first')&&prev){const first=players.filter(p=>p.answered&&!prev.players?.some(x=>x.id===p.id&&x.answered));return first.length===1?first[0]:null;}
 const entries=s.result?.entries??[];if(s.phase==='challengeResult'){const frozen=entries.filter(p=>p.sparkDelta<0&&p.sparks===0);if(frozen.length===1)return players.find(p=>p.id===frozen[0].id)??null;}
 if(s.phase==='questionResult'||s.phase==='finalResult'){const good=entries.filter(p=>p.good);if(good.length===1)return players.find(p=>p.id===good[0].id)??null;}
 return null;
}
