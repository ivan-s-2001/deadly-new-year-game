// Real server-driven stand. All runtime room observations are public state;
// known quiz answers come from the editor content, not the current private round.
import {createServer} from '../src/server.mjs';
import {kitchen,garland,radio,snowball,train} from './visible-playtest.mjs';
import {words,bluffs,logic} from '../src/content.mjs';
const {port,game}=await createServer({port:Number(process.env.PORT??8732),gameOptions:{seed:'demo-2027',seconds:{question:20,challenge:20,bluffVote:15,preview:5,finalQuestion:15}}});
const guests=['Гость','Саша','Полина','Тестостерон300х','Наташа'].map((name,i)=>game.join({name,avatar:i+1}));
const host=guests[0].token;
const total=game.publicState().totalRoomTypes;
game.setConfig(host,{rounds:total});
const editor=await fetch('http://127.0.0.1:'+port+'/api/editor/bank').then(r=>r.json());
const questions=new Map([...editor.pack.quiz,...editor.pack.final].map(q=>[q.text,q.correct]));
console.log('Демонстрационный эфир: http://127.0.0.1:'+port+'/tv');
console.log('Пять виртуальных гостей автоматически сыграют '+total+' испытаний. Ctrl+C — остановить.');
const delay=ms=>new Promise(r=>setTimeout(r,ms));await delay(4000);game.start(host);
let oldTurn=-1,phaseAt=Date.now(),sent=new Set(),preview=[],inventory=0,inventoryTotal=0,visited=new Set(),broadcast=[];
function route(c){
 const queue=[[c.start]],cells=new Map(c.cells.map(x=>[x.id,x]));
 while(queue.length){const path=queue.shift(),last=path.at(-1),a=cells.get(last);if(last===c.goal)return path;if(path.length>c.maxSteps)continue;for(const b of cells.values())if(b.type!=='blocked'&&!path.includes(b.id)&&Math.abs(a.row-b.row)+Math.abs(a.col-b.col)===1)queue.push([...path,b.id]);}
 throw Error('Нет видимого маршрута');
}
function receipt(c){
 for(let bits=1;bits<1<<c.items.length;bits++){const items=c.items.filter((_,i)=>bits&(1<<i));if(items.reduce((s,x)=>s+x.value,0)===c.target)return items.map(x=>x.id);}throw Error('Нет видимого чека');
}
function answer(s,me,i){
 const c=me.challenge,r=c.room.id;const good=i===0;
 if(s.phase==='bluffVote'){const truth=bluffs.find(x=>x.term===c.term)?.truth,choices=c.choices.filter(x=>x.id!==c.own);return choices.find(x=>(x.label===truth)===good)?.id??choices[0].id;}
 switch(r){
 case'memory':return c.choices.find(x=>preview.includes(x)===good);
 case'boxes':return c.choices[i%c.choices.length].id;
 case'risk':return i%3+1;
 case'order':return good?kitchen(c):c.items.slice(0,i).map(x=>x.id);
 case'word':return good?words.find(x=>x.clue===c.prompt)?.answer??'Мандарин':'Мандарин';
 case'bluff':return 'Гостиничная легенда номер '+(i+1);
 case'sequence':return good?train(c):c.trains.map((t,j)=>i%2===0?0:j===i%3?null:0);
 case'logic':{const correct=logic.find(x=>x.text===c.prompt)?.correct;return good&&correct!==undefined?correct:c.choices.find(x=>x.id!==correct).id;}
 case'signal':{const pair=radio(broadcast,c.signal.target);return good?pair:pair.reverse();}
 case'auction':return Math.min(i%4,c.maxBid);
 case'unique':return c.choices[i%c.choices.length];
 case'estimate':if(!inventoryTotal||visited.size!==inventoryTotal)throw Error('Не наблюдали всю опись');return Math.min(c.max,inventory+i);
 case'dial':return good?preview.join(''):'0'.repeat(c.digits);
 case'route':return good?route(c):[c.start];
 case'receipt':return good?receipt(c):[c.items[i%c.items.length].id];
 case'snowball':return snowball(c,i);
 case'garland':return good?garland(c):c.tiles.map(x=>x.rotation);
 default:throw Error('Неизвестная комната '+r);
 }
}
const timer=setInterval(()=>{try{
 const s=game.publicState(),views=guests.map(p=>game.publicState(p.token));
 if(views.some(x=>x.turn!==s.turn))return;
 if(oldTurn!==s.turn){oldTurn=s.turn;phaseAt=Date.now();sent.clear();if(s.phase==='preview'){preview=[];inventory=0;inventoryTotal=0;visited.clear();}if(s.phase==='challenge')broadcast=[];}
 const elapsed=Date.now()-phaseAt,phase=s.phase;
 if(phase==='complete'){clearInterval(timer);console.log('Демонстрационная партия завершена. Победитель:',s.result.entries.find(e=>e.rank===1)?.name);return;}
 if(['questionIntro','questionResult','challengeIntro','challengeResult','finalIntro','finalResult','tieIntro','tieResult'].includes(phase)){if(elapsed>2000&&(!s.advanceAfter||Date.now()>=s.advanceAfter))game.next(host,s.turn);return;}
 if(phase==='preview'){
   const c=s.challenge;if(c.kind==='inventory'){const b=c.batch;if(b&&!visited.has(b.index)){inventoryTotal=b.total;visited.add(b.index);inventory+=b.items.filter(x=>x.name===c.targetItem.name).length;}}else preview=c.preview;
   return;
 }
 if(phase==='transition')return;
 if(phase==='challenge'&&s.challenge?.kind==='radio-v2'){const sig=s.challenge.signal;if(sig.active)broadcast[sig.step]=sig.current;if(!sig.ready)return;}
 if(s.readUntil&&Date.now()<s.readUntil)return;
 for(const [i,p] of guests.entries()){
   if(sent.has(p.playerId)||elapsed<1100+i*450)continue;
   let v;
   if(phase==='question'||phase==='finalQuestion'){const c=s.question,correct=questions.get(c.text);v=i%3===0?c.options.find(x=>x.id!==correct).id:correct;}
   else if(phase==='tieQuestion'){if(!views[i].me.canTie)continue;v=Math.min(s.tie.max,s.tie.min+i);}
   else if(phase==='challenge'||phase==='bluffVote')v=answer(s,views[i],i);
   else continue;
   if(v===undefined)throw Error('Нет ответа: '+phase+' '+s.challenge?.room?.id);
   game.answer(p.token,{turn:s.turn,value:v});sent.add(p.playerId);if(game.publicState().turn!==s.turn)break;
 }
}catch(e){console.error('Демо:',e.stack);clearInterval(timer);process.exitCode=1;}},120);
