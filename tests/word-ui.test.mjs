import test from 'node:test';
import assert from 'node:assert/strict';
import {words} from '../src/content.mjs';
import {wordPuzzle,usedTiles,wordBoard,wordController} from '../public/word-ui.js';
test('all 12 telegrams contain valid scrambled letter sets, not hidden answers',()=>{
 assert.equal(words.length,12);
 for(const w of words){const {letters,hint}=wordPuzzle(w.clue);
   assert.ok(letters.length>=4,w.clue);assert.ok(!hint.includes(letters.join('')),w.clue);
   assert.equal(usedTiles(letters,w.answer).size,[...w.answer].length,w.clue);
   assert.equal(letters.length-[...w.answer].length,w.clue.includes('Лишняя буква')?1:0,w.clue);
   assert.equal((wordBoard(w.clue).match(/class="telegram-tile"/g)||[]).length,letters.length);
   assert.equal((wordController(w.clue).match(/data-letter=/g)||[]).length,letters.length);
 }
});
test('repeated letters have independent inventory, manual Ё still matches Е',()=>{
 const l=['А','Б','А','Е'];assert.deepEqual([...usedTiles(l,'ааё')],[0,2,3]);assert.deepEqual([...usedTiles(l,'ааа')],[0,2]);assert.equal(usedTiles(l,'').size,0);
});
test('telegram board carries the opened prop into the playable scene',()=>{const html=wordBoard('Шифр: АБВГ.');assert.match(html,/prop-word-open\.webp/);assert.match(html,/telegram-desk/);assert.equal((html.match(/class="telegram-tile"/g)||[]).length,4)});
