// Visual staging for the room introductions. Every composition uses the
// actual illustrated objects that will be played with, not generic icons.
// Entries: [placement, primary object, supporting object(s)].
export const ROOM_STAGING={
 memory:['left','tree','ornament','branch'],
 boxes:['right','box-gold','box-blue','box-red'],
 order:['left','ledger','letter-open','clock'],
 word:['right','word-open'],
 dial:['left','dial'],
 risk:['right','thermal-dial','token-pile'],
 bluff:['left','mask','ledger'],
 signal:['right','radio-glass'],
 auction:['left','gavel','token-pile'],
 receipt:['right','receipt','coin'],
 logic:['left','keyhole','key'],
 unique:['right','door-red','door-blue','door-green'],
 estimate:['left','ledger','coin'],
 sequence:['right','clock','ledger'],
 route:['left','route'],
};
import {escapeText as esc} from './game-ui.js';
export function roomIntro(s,art,caption,nextHint){
 const c=s.challenge,room=c.room,[side,...props]=ROOM_STAGING[room.id]??['left',room.prop];
 const tabletop= !['route','unique'].includes(room.id);
 // A briefing must not leak the actual riddle before the round starts.
 const label=['word','order','logic','sequence','estimate','bluff'].includes(room.id)?null:c.variantLabel;
 const still=props.map((p,i)=>art('prop-'+p,'intro-object intro-object-'+i)).join('');
 return `<section class="stage room-intro room-still-life" data-phase="challengeIntro" data-room="${esc(room.id)}"><div class="stage-content intro-composition intro-${side}"><div class="intro-visual ${tabletop?'intro-on-table':''}" data-props="${props.length}" aria-hidden="true"><div class="intro-shadow"></div>${tabletop?art('prop-stage-table','intro-table'):''}${still}${room.id==='word'?'<span class="envelope-opening" aria-hidden="true"></span>':''}</div><div class="intro-copy"><span class="eyebrow">${esc(room.tag)} · Комната ${s.round}</span><h1>${esc(room.name)}</h1>${label?`<span class="variant-caption">${esc(label)}</span>`:''}${caption}<div class="intro-rule-paper"><span class="intro-rule-title">Условие спасения</span><p class="room-criterion">${esc(room.criterion)}</p></div>${nextHint}</div></div></section>`;
}
