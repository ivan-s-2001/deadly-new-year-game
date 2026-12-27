/* The stage belongs to the event, not to an app layout.
   Every shot uses the room's authored set plus independent physical props. */
import {escapeText as esc} from './game-ui.js';

export const ROOM_LAYOUT=Object.freeze({
 memory:'ring',signal:'ring',dial:'ring',risk:'ring',estimate:'ring',
 route:'court',snowball:'court',garland:'folio',word:'table',order:'table',boxes:'table',auction:'table',
 receipt:'table',logic:'folio',sequence:'folio',unique:'doors',bluff:'folio'
});
export {roomBackdrop} from './locations.js';
const tableRooms=new Set(['boxes','auction','receipt','sequence','estimate','signal','dial']);

/* Actual clock dial remains the generated sprite; the independently
   pivoted hands are a tiny practical animation, not a baked decoration. */
export function physicalClock(art,cls='sequence-prop'){
 return `<div class="physical-clock" aria-hidden="true">${art('prop-room-clock',cls)}<i class="clock-hand-hour"></i><i class="clock-hand-minute"></i><i class="clock-hand-pin"></i></div>`;
}
export function roomSurface(room,art){
 return tableRooms.has(room)?art(['signal','dial','auction'].includes(room)?'prop-room-worktable':'prop-room-shelf','room-surface '+(['signal','dial','auction'].includes(room)?'room-surface-full':'room-surface-wide')): '';
}
export function roomSetup(s,content,screenPrompt,clock,count,art,preview=false){
 const k=s.challenge.room.id;
 const layout=s.phase==='bluffVote'?'vote':ROOM_LAYOUT[k]??'ring';
 return `<section class="stage ${preview?'preview-stage':'room-play'} room-theatre room-live-shot ${screenPrompt.length>105?'long-prompt':''}" data-layout="${layout}" data-phase="${s.phase}" data-room="${esc(k)}">
   <div class="stage-content room-live-content">
    <div class="room-task q-header"><h2>${esc(screenPrompt)}</h2>${s.challenge?.stormTrial?`<small class="storm-warning live-storm-warning">Метель · все тёплые под угрозой · провал −${s.heat?.loss??2}</small>`:''}</div>
    <div class="room-action"><div class="room-set">${roomSurface(k,art)}${content}</div></div>
    <div class="room-time">${clock}</div>
    <div class="room-readiness">${count}</div>
   </div>
 </section>`;
}
export function roomOutcome(s,headline,scene,caption,next,art,grouped=false){
 const r=s.result,k=r.meta?.room;
 const layout=grouped?'grouped':ROOM_LAYOUT[k]??'ring';
 const noChoice=grouped&&r.entries?.length&&r.entries.every(e=>e.answer==null);
 const oneChoice=grouped&&r.entries?.length>1&&r.entries[0].answer!=null&&r.entries.every(e=>e.answer===r.entries[0].answer);
 // Inventory's stamped count is a clocked physical event. Its text must
 // settle on the same timeline on reconnect; preserve other room timing.
 const outcomeDelay=(s.outcomeDelay??450)-(k==='estimate'?Math.max(0,Number(s.serverNow??0)-Number(s.phaseStarted??0)):0);
 return `<section class="stage result-stage room-theatre room-outcome-shot" data-phase="challengeResult" data-room="${esc(k)}" data-layout="${layout}"${noChoice?' data-no-choice="true"':''}${oneChoice?' data-all-same="true"':''} style="--outcome-delay:${outcomeDelay}ms">
  <div class="result-content room-outcome-content">
    <h2 class="room-outcome-title">${esc(headline)}</h2>
    <div class="room-action"><div class="room-set">${grouped?'':roomSurface(k,art)}${scene}</div></div>
    ${r.note?`<p class="result-copy room-outcome-note">${esc(r.note)}</p>`:''}
    ${caption}${next}
  </div>
 </section>`;
}
