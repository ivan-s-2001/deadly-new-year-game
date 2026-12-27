import {createKeyLock,KEYLOCK_VARIANTS} from '../src/keylock-room.mjs';
import {TRAIN_DISPATCH_VARIANTS,createTrainDispatch} from '../src/train-dispatch-room.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {LINES} from '../public/story-lines.js';
import {quizBank,finals,orders,words,bluffs,logic,sequences,estimates,DYNAMIC_VARIANTS,makeConfiguredChallenge} from '../src/content.mjs';
import {voiceId} from '../src/question-pack.mjs';
import {INVENTORY_VARIANTS,createInventoryChallenge} from '../src/inventory-room.mjs';
import {KITCHEN_SORT_VARIANTS,createKitchenSort} from '../src/kitchen-sort-room.mjs';
import {RADIO_SYMBOLS,radioQuestion} from '../src/radio-room-v2.mjs';
import {SNOWBALL_VARIANTS,createSnowballChallenge} from '../src/snowball-room.mjs';
import {GARLAND_VARIANTS,createGarlandChallenge} from '../src/garland-room.mjs';
const plan=JSON.parse(await readFile(new URL('../narration/question-voice-plan.json',import.meta.url)));
async function check(path,expected,story=false){
 const root=new URL('../public/art/'+path+'/',import.meta.url),m=JSON.parse(await readFile(new URL('manifest.json',root)));
 assert.equal(m.clips.length,expected.size,path+' clips count');
 const seen=new Set(m.clips.map(c=>c.id));assert.deepEqual(seen,expected,path+' id coverage');
 for(const c of m.clips){assert.equal(c.file,c.id+'.ogg');assert.ok(c.seconds>0.3&&c.seconds<30,c.id);const bytes=await readFile(new URL(c.file,root));assert.equal(bytes.subarray(0,4).toString('ascii'),'OggS');assert.equal(createHash('sha256').update(bytes).digest('hex'),c.sha256,c.id);if(story){assert.equal(c.speaker,'original-qwen-concierge',c.id+' wrong voice');assert.equal(c.text_sha256,createHash('sha256').update(LINES[c.id]).digest('hex'),c.id+' stale dialogue');}else {assert.equal(c.speaker,'original-qwen-concierge');if(roomExpected.has(c.id))assert.equal(c.text_sha256,createHash('sha256').update(roomExpected.get(c.id)).digest('hex'),c.id+' stale room voice');}}
 console.log(path,seen.size,'verified');
}
const roomPlan=JSON.parse(await readFile(new URL('../narration/room-voice-plan.json',import.meta.url)));
const more=JSON.parse(await readFile(new URL('../narration/new-room-voice-plan.json',import.meta.url)));
const radio=JSON.parse(await readFile(new URL('../narration/radio-voice-plan.json',import.meta.url)));
const active=JSON.parse(await readFile(new URL('../narration/mechanics-active-voice-plan.json',import.meta.url)));
const local=JSON.parse(await readFile(new URL('../narration/rybinsk-winter-voice-plan.json',import.meta.url)));
for(const c of local.lines)assert.equal(c.id,voiceId(c.canonicalText),'Stale local question voice ID');
const roomExpected=new Map([...roomPlan.lines,...more.lines,...radio.lines,...active.lines,...local.lines].map(c=>[c.id,c.text]));
const prompts=[...orders.map(x=>x.prompt),...words.map(x=>x.clue),...bluffs.map(x=>'Что означает «'+x.term+'» в архиве пансионата? Придумайте убедительную ложную версию.'),...logic.map(x=>x.text),...sequences.map(x=>x.text),...estimates.map(x=>x.prompt),...DYNAMIC_VARIANTS.signal.map(v=>makeConfiguredChallenge('signal',v,()=>.5,[]).prompt)];
for(const text of prompts)assert.equal(roomExpected.get(voiceId(text)),text,'Stale room prompt: '+text);
const actualActive=[createKeyLock(KEYLOCK_VARIANTS[0],()=>.4).prompt,createTrainDispatch(TRAIN_DISPATCH_VARIANTS[0]).prompt,...INVENTORY_VARIANTS.map(v=>createInventoryChallenge(v,()=>.4).prompt),...KITCHEN_SORT_VARIANTS.map(v=>createKitchenSort(v,()=>.4).prompt),...RADIO_SYMBOLS.map(target=>{const t=RADIO_SYMBOLS.filter(x=>x!==target);return radioQuestion({target,signals:[t[0],target,...t.slice(1)]})}),createSnowballChallenge(SNOWBALL_VARIANTS[0],()=>.4,[{id:'one',sparks:1,atRisk:true},{id:'two',sparks:2,atRisk:false}]).prompt,createGarlandChallenge(GARLAND_VARIANTS[0],()=>.4).prompt];
assert.deepEqual(new Set(active.lines.map(c=>c.id)),new Set(actualActive.map(voiceId)),'Missing spoken dynamic prompt');
for(const text of actualActive)assert.equal(roomExpected.get(voiceId(text)),text,'Stale active prompt: '+text);
const expected=new Set([...plan.lines,...roomPlan.lines,...more.lines,...radio.lines,...active.lines,...local.lines].map(c=>c.id));
for(const q of [...quizBank,...finals])assert.ok(expected.has(voiceId(q.text)),'No recorded question: '+q.text);
await check('voice',new Set(Object.keys(LINES)),true);
await check('question-voice',expected);
