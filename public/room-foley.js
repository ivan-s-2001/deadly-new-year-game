/* Material events have one stable server-timeline key and no private data.
   Late polling or reconnects never replay a backlog of physical sounds. */
import {revealDelay} from './cinema.js';
const RESULT={
 order:'kitchen-sort',estimate:'inventory-stamp',dial:'rotary-result',
 signal:'radio-result',snowball:'snowball-hit',route:'route-steps',receipt:'receipt-print'
};
export const hasRoomMaterial=id=>Object.hasOwn(RESULT,id)||id==='garland';
const elapsed=s=>Number.isFinite(s.serverNow)&&Number.isFinite(s.phaseStarted)?Math.max(0,s.serverNow-s.phaseStarted):0;
export function roomMaterialEvent(prev,next){
 if(!prev||!next)return null;
 const changed=prev.turn!==next.turn;
 if(changed&&next.turn!==prev.turn+1)return null; // a reconnect cannot replay a missed scene
 const c=next.challenge??{},before=prev.challenge??{};
 const event=(name,at,tag=name,gain=.75,window=650)=>{
   const age=elapsed(next)-at;
   return age>window?null:{name,key:next.turn+':'+tag,delay:Math.max(0,-age),window:Math.max(0,window-Math.max(0,age)),gain};
 };
 if(changed&&next.phase==='challengeResult'){
   const room=next.result?.meta?.room;
   if(!hasRoomMaterial(room))return null;
   const name=room==='garland'?(next.result.meta.witness?.good?'garland-lit':'garland-open'):RESULT[room];
   // Snow hits the banks at the first pose, players react at 1200ms.
   return event(name,room==='snowball'?620:revealDelay(next.phase,room),'result',.83,750);
 }
 if(changed&&next.phase==='complete'){
   const winner=next.players?.find(x=>x.id===next.winner);
   return winner?.sparks===0?event('winner-thaw',460,'winner-thaw',.82,500):null;
 }
 if(next.phase==='preview'&&c.kind==='inventory'&&c.batch){
   const b=c.batch,old=changed?-1:before.batch?.index??-1;
   if(b.index!==old+1||!Number.isFinite(b.duration))return null;
   // Identical sound regardless of target or number of objects.
   return event('inventory-pass',Number.isFinite(b.startMs)?b.startMs:b.index*b.duration,'batch-'+b.index,.58,800);
 }
 if(changed&&next.phase==='preview'&&c.room?.id==='dial')return event('rotary-preview',70,'dial',.65,700);
 if(next.phase==='challenge'&&c.kind==='radio-v2'&&c.signal){
   const sig=c.signal,old=changed?-1:before.signal?.step??-1;
   if(sig.step!==old+1)return null;
   const start=Math.max(0,(next.readUntil??next.phaseStarted)-next.phaseStarted);
   // Radio publishes 1.2s lead, 2.2s per sign; no symbol-specific acoustic clue.
   if(sig.active&&sig.current)return event('radio-step',start+1200+sig.step*2200,'radio-'+sig.step,.60,600);
   if(sig.ready&&sig.step===sig.total)return event('radio-ready',start+1200+sig.total*2200,'radio-end',.60,600);
 }
 return null;
}
