import test from 'node:test';
import assert from 'node:assert/strict';
import {paperOptions} from '../public/game-ui.js';
test('archive ballot uses a large vertical list when four answers fit',()=>{
 const answers=Array.from({length:4},(_,i)=>({id:i,label:'Версия '+i+' с длинным объяснением для проверки читаемости'}));
 const html=paperOptions(answers,null,'bluff');assert.match(html,/bluff-answers bluff-sparse/);assert.equal((html.match(/class="tv-option /g)||[]).length,4);
 assert.doesNotMatch(paperOptions(answers,null,'quiz'),/bluff-(sparse|medium|dense)/);
});
test('dense archive ballot preserves every escaped answer and stable order',()=>{
 const answers=Array.from({length:9},(_,i)=>({id:i,label:'Вариант '+i+' <с подробным объяснением для всех гостей пансионата>'}));
 const html=paperOptions(answers,null,'bluff');assert.match(html,/bluff-answers bluff-dense/);assert.equal((html.match(/class="tv-option /g)||[]).length,9);assert.equal((html.match(/&lt;с подробным/g)||[]).length,9);
 assert.match(html,/Вариант 0[\s\S]*Вариант 8/);
});
