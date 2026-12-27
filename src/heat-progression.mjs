/* The cold is an attrition system, not a round limit. Correct performance
 * never costs warmth. A warm guest cannot farm recovery, a genuinely frozen
 * guest has one earned rescue, and the storm gets worse if no one leaves the
 * warm population. All guests always remain eligible for the game/finale. */
export const HEAT_RULES=Object.freeze({frostAfter:3,blizzardAfter:4,maxLoss:3,reviveNeed:2,allowShield:true,trialAfter:3,groupQuota:2,preferStormRooms:true,rareShield:true,twoPlayerCoat:true,stormExcludedRooms:Object.freeze(['auction','snowball']),stormPreferredRooms:Object.freeze(['boxes','unique']),shieldRooms:Object.freeze(['memory','word'])});
const clampHeat=x=>Math.max(0,Math.min(3,Number.isFinite(x)?Math.trunc(x):0));
export const newHeatLedger=()=>({reviveUsed:false,reviveProgress:0,shieldGranted:false});
export function initialHeat(playerCount,rules=HEAT_RULES){const shield=Boolean(rules.allowShield&&rules.twoPlayerCoat&&playerCount===2);return {sparks:3,shield,ledger:{...newHeatLedger(),shieldGranted:shield}};}
export function canEarnShield(roomId,rules=HEAT_RULES){return Boolean(rules.allowShield&&(!rules.rareShield||(rules.shieldRooms??['memory','word']).includes(roomId)));}
export const newStorm=()=>({level:0,stalled:0,trialActive:false,trialStartWarm:null,trialGoal:null});
export function stormLoss(storm,rules=HEAT_RULES){return Math.max(1,Math.min(rules.maxLoss??3,1+Math.max(0,Math.min(2,storm?.level??0))));}
export function advanceStorm(storm,beforeWarm,afterWarm,rules=HEAT_RULES){
 const prev=storm??newStorm();
 let stalled=afterWarm<beforeWarm?0:(prev.stalled??0)+1;
 let trialActive=Boolean(prev.trialActive),trialStartWarm=prev.trialStartWarm??null,trialGoal=prev.trialGoal??null;
 if(trialActive){
  // In larger companies the announced storm ends once its whole warm-group
  // target has been reduced, not after a single transient freeze/revival.
  if(afterWarm<=Math.max(1,trialStartWarm-trialGoal)){trialActive=false;trialStartWarm=null;trialGoal=null;stalled=0;}
  else stalled=(prev.stalled??0)+1;
 }
 const next=stalled>=(rules.blizzardAfter??7)?2:stalled>=(rules.frostAfter??3)?1:0;
 const level=Math.max(prev.level??0,Math.min((rules.maxLoss??3)-1,next));
 if(!trialActive&&level>=1&&Number.isFinite(rules.trialAfter)&&stalled>=rules.trialAfter&&afterWarm>1){
  trialActive=true;trialStartWarm=afterWarm;trialGoal=rules.groupQuota?Math.min(afterWarm-1,Math.max(1,Math.ceil(afterWarm/rules.groupQuota))):1;
 }
 return {level,stalled,trialActive,trialStartWarm,trialGoal};
}
/* A weather event is an announced real trial, not an automatic loss. This
 * is a temporary role twist when the route has stopped progressing; ordinary
 * trivia winners are still safe in non-storm rooms. */
export function stormTrial(storm,rules=HEAT_RULES){return Boolean(storm?.trialActive);}
export function stormTrialForRoom(storm,roomId,rules=HEAT_RULES){return stormTrial(storm,rules)&&!(rules.stormExcludedRooms??['auction']).includes(roomId);}
// Reorder only the STILL UNUSED room cycle: never repeat a room, invent a
// disallowed one, or force a single-winner game on a storm-threatened group.
export function stormRoomIndex(cycle,lastRoom,storm,rules=HEAT_RULES){if(!rules.preferStormRooms||!stormTrial(storm,rules))return 0;const pref=rules.stormPreferredRooms??['boxes','unique'];const index=cycle.findIndex(r=>pref.includes(r.id??r)&&(r.id??r)!==lastRoom);return Math.max(0,index);}
export function heatOutcome({sparks,atRisk=false,good=false,rawPoints=0,shield=false,roomId,shieldEligible,ledger=newHeatLedger(),storm=newStorm()},rules=HEAT_RULES){
 const before=clampHeat(sparks),next={...newHeatLedger(),...ledger};let after=before,protectedHit=false,shieldEarned=false,rejoined=false,kept=false,shieldRemaining=Boolean(shield),reviveProgressed=false;
 const earned=Boolean(good)&&rawPoints>0,eligible=shieldEligible??(roomId===undefined?true:canEarnShield(roomId,rules));
 if(before===0){
  if(earned&&!next.reviveUsed){
   next.reviveProgress=Math.min(rules.reviveNeed??2,next.reviveProgress+1);reviveProgressed=true;
   if(next.reviveProgress>=(rules.reviveNeed??2)){after=1;next.reviveUsed=true;rejoined=true;}
  }
 }else if(good){
  kept=atRisk;
  // One last-spark reward for a genuinely successful threatened trial; it
  // never heals the actor and cannot be farmed by repeated recovery.
  if(rules.allowShield&&eligible&&atRisk&&earned&&before===1&&!next.shieldGranted&&!shieldRemaining&&!next.reviveUsed){next.shieldGranted=true;shieldRemaining=true;shieldEarned=true;}
 }else if(atRisk){
  if(shieldRemaining){shieldRemaining=false;protectedHit=true;next.shieldGranted=true;}
  else after=Math.max(0,before-stormLoss(storm,rules));
 }
 return {sparks:after,delta:after-before,ledger:next,shield:shieldRemaining,shieldEarned,shieldUsed:protectedHit,rejoined,kept,reviveProgressed};
}
export function heatStatus(storm,rules=HEAT_RULES){
 const level=Math.max(0,Math.min(2,storm?.level??0)),loss=stormLoss(storm,rules);
 return {level,stage:level+1,loss,trial:stormTrial(storm,rules),trialGoal:storm?.trialGoal??null,trialStartWarm:storm?.trialStartWarm??null,trialTarget:storm?.trialActive?Math.max(1,storm.trialStartWarm-storm.trialGoal):null,stalled:storm?.stalled??0,reviveNeed:rules.reviveNeed??2,label:['Мороз','Метель усилилась','Ледяная буря'][level],warning:`Провал под угрозой: −${loss} ${loss===1?'искра':loss<5?'искры':'искр'} тепла`};
}
