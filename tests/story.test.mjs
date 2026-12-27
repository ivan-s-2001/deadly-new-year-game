import {createKeyLock,KEYLOCK_VARIANTS,solveKeyLock} from '../src/keylock-room.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {rooms} from '../src/content.mjs';
import {ACTS,actLengths,storyPlan,storyFor,emptyEffects} from '../public/story.js';
import {LINES} from '../public/story-lines.js';
import {Game} from '../src/game.mjs';
function game(){const g=new Game({seed:'effects'}),ps=[g.join({name:'Первый'}),g.join({name:'Второй'})];g.start(ps[0].token);return {g,ps};}
function room(g,id){g.currentChallenge={room:rooms.find(r=>r.id===id),data:{}};g.setPhase('challenge');}
function logic(g,good){room(g,'logic');g.currentChallenge.data=createKeyLock(KEYLOCK_VARIANTS[0],g.rng);g.answers.set(g.players[0].id,good?solveKeyLock(g.currentChallenge.data):[null,null,null,null]);g.resolveChallenge();}
test('сюжет в трёх актах для любой длины, без повторных комнат',()=>{
 for(let n=4;n<=12;n++){const plan=storyPlan(rooms,n,a=>a);assert.equal(plan.length,n);assert.equal(new Set(plan.map(r=>r.id)).size,n);assert.ok(ACTS.every((a,i)=>plan.filter(r=>a.rooms.includes(r.id)).length===actLengths(n)[i]));}
 assert.equal(storyFor({phase:'questionIntro',round:1,total:12}).follow,'prologue-rules');
 for(const r of rooms){for(const [phase,prefix] of [['challengeIntro','room-'],['challengeResult','clue-']])assert.equal(storyFor({phase,round:1,total:12,challenge:{room:r}}).id,prefix+r.id);}
 for(const r of rooms)assert.equal(storyFor({phase:'challengeIntro',round:1,total:12,challenge:{room:r}}).follow,'rule-'+r.id);
 assert.equal(storyFor({phase:'bluffVote',round:1,total:12,challenge:{room:{id:'bluff'}}}).id,'rule-bluff-vote');
 assert.equal(storyFor({phase:'complete',round:12,total:12}).id,'winner');
});
test('варежка защищает один раз, мандарин и ледышка меняют только очки',()=>{
 const {g}=game(),p=g.players[0];p.sparks=1;p.atRisk=true;logic(g,true);assert.equal(p.effects.shield,true);assert.equal(p.sparks,1);
 p.atRisk=true;logic(g,false);assert.equal(p.sparks,1);assert.equal(p.effects.shield,false);p.atRisk=true;logic(g,false);assert.equal(p.sparks,0);
 room(g,'word');g.currentChallenge.data={correct:'снег',accept:['снег']};g.answers.set(p.id,'снег');g.resolveChallenge();assert.ok(p.effects.boost);
 logic(g,true);assert.equal(g.result.entries[0].delta,290);assert.equal(p.effects.boost,false);
 room(g,'risk');g.currentChallenge.data={capacity:1};g.answers.set(p.id,3);g.resolveChallenge();assert.ok(p.effects.frost);
 logic(g,true);assert.equal(g.result.entries[0].delta,200);assert.equal(p.effects.frost,false);
 p.effects.echo=true;g.setPhase('question');g.answers.set(p.id,g.quizPlan[g.index].correct);g.resolveQuiz(false);assert.equal(g.result.entries[0].delta,75);assert.equal(p.effects.echo,false);assert.equal(g.result.entries[0].good,true);
 p.effects.boost=true;p.effects.shield=true;p.effects.echo=true;g.prepareFinal();assert.deepEqual(p.effects,emptyEffects());
});
test('все сюжетные реплики содержатся в подписанном локальном пакете',()=>{
 const root=new URL('../public/art/voice/',import.meta.url),m=JSON.parse(readFileSync(new URL('manifest.json',root)));
 assert.equal(m.skipped.length,0);assert.deepEqual(new Set(m.clips.map(c=>c.id)),new Set(Object.keys(LINES)));
 for(const c of m.clips)assert.equal(createHash('sha256').update(readFileSync(new URL(c.file,root))).digest('hex'),c.sha256);
});
