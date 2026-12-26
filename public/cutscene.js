/* Authored, server-timed interstitials. No answers or secrets are sent during a shot. */
export const SHOTS={
 arrival:{seconds:4.2,label:'Последний рейс',scene:'story-exterior',cue:'shot-arrival'},
 corridor:{seconds:3.8,label:'Следующая комната',scene:'corridor',cue:'shot-corridor'},
 return:{seconds:2.6,label:'В журнал внесена улика',scene:'corridor',cue:'shot-return'},
 question:{seconds:1.55,label:'Следующий вопрос',scene:'quiz',cue:'shot-question'},
 ready:{seconds:1.05,label:'Начинаем испытание',scene:null,cue:'question'},
 blackout:{seconds:1.15,label:'Запись исчезла',scene:null,cue:'shot-blackout'},
 finale:{seconds:4.0,label:'К воротам',scene:'final',cue:'shot-finale'},
 pursuit:{seconds:1.35,label:'До ворот',scene:'final',cue:'question'},
 verdict:{seconds:2.8,label:'Последняя подпись',scene:'final-open',cue:'shot-verdict'}
};
export function shotMeta(kind,to,{room=null,fromRoom=null}={}){
 const x=SHOTS[kind];if(!x)throw Error('Unknown shot');
 return {kind,to,seconds:x.seconds,label:kind==='corridor'&&room?room.name:x.label,room:room?{id:room.id,name:room.name,prop:room.prop}:null,fromRoom:fromRoom?.id??null};
}
export function shotElapsed(s){return Math.max(0,Math.min((s.transition?.seconds??0)*1000,(s.serverNow??s.phaseStarted??0)-(s.phaseStarted??0)));}
export function shotWorld(s){const t=s.transition;if(!t)return null;return t.kind==='corridor'||t.kind==='ready'||t.kind==='blackout'?t.room?.id??'quiz':SHOTS[t.kind]?.scene??'quiz';}
