import {locationForRoom} from './locations.js';
// Visual staging for the room introductions. Every composition uses the
// actual illustrated objects that will be played with, not generic icons.
// Entries: [placement, primary object, supporting object(s)].
export const ROOM_STAGING={
 memory:['left','room-tree','ornament-01','ornament-03'],
 boxes:['right','box-gold','box-blue','box-red'],
 order:['left','room-book','letter-open','room-clock'],
 word:['right','word-open'],
 dial:['left','room-dial'],
 risk:['right','boiler','token-pile'],
 bluff:['left','room-mask','room-book'],
 signal:['right','room-radio'],
 auction:['left','room-gavel','token-pile'],
 receipt:['right','room-register','coin'],
 logic:['left','room-lock','room-key'],
 unique:['right','door-red','door-blue','door-green'],
 estimate:['left','room-book','coin'],
 sequence:['right','train-steam','train-clock'],
 route:['left','final-gate'],
 snowball:['left','snowbank-drift','snowbank-fir'],
 garland:['left','room-garland'],
};
import {escapeText as esc} from './game-ui.js';
export const introAsset=p=>p.startsWith('ornament-')||p.startsWith('snowbank-')||p.startsWith('train-')?p:'prop-'+p;
export function roomIntro(s,art,caption,nextHint){
 const c=s.challenge,room=c.room,[side,...props]=ROOM_STAGING[room.id]??['left',room.prop];
 const tabletop= !['route','unique'].includes(room.id);
 // A briefing must not leak the actual riddle before the round starts.
 const label=['memory','word','order','logic','sequence','estimate','bluff','dial'].includes(room.id)?null:c.variantLabel;
 const still=props.map((p,i)=>art(introAsset(p),'intro-object intro-object-'+i)).join('');
 return `<section class="stage room-intro room-still-life room-theatre room-briefing" data-layout="brief" data-phase="challengeIntro" data-room="${esc(room.id)}"><div class="stage-content intro-composition intro-${side}"><div class="intro-visual ${tabletop?'intro-on-table':''}" data-props="${props.length}" aria-hidden="true"><div class="intro-shadow"></div>${tabletop?art('prop-room-shelf','intro-table'):''}${still}${room.id==='word'?'<span class="envelope-opening" aria-hidden="true"></span>':''}</div><div class="intro-copy"><span class="eyebrow room-location-label">${esc(locationForRoom(room)?.name??'Рыбинск')} <i>·</i> испытание ${String(s.round).padStart(2,'0')}</span><h1>${esc(room.name)}</h1>${label?`<span class="variant-caption">${esc(label)}</span>`:''}${caption}<div class="intro-rule-paper"><span class="intro-rule-title">Условие спасения</span>${c.stormTrial?`<p class="storm-warning">Ледяная буря: все тёплые под угрозой. Провал −${s.heat?.loss??2} искры.</p>`:''}<p class="room-criterion">${esc(room.criterion)}</p></div>${nextHint}</div></div></section>`;
}
