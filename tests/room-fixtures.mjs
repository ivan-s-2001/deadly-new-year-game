import {solveKeyLock} from '../src/keylock-room.mjs';
import {evaluateTrainDispatch} from '../src/train-dispatch-room.mjs';
// Real room data only. Solvers are intentionally independent of scoring so tests
// verify a feasible warm playthrough, rather than mutating heat or result.
import {radioCorrect,RADIO_BROADCAST_MS} from '../src/radio-room-v2.mjs';
export const BROADCAST_WAIT=RADIO_BROADCAST_MS+1;
export const correctRadio=radioCorrect;
export function routeSolution(d){const cells=new Map(d.cells.map(c=>[c.id,c])),q=[[d.start]];while(q.length){const path=q.shift(),a=cells.get(path.at(-1));if(a.id===d.goal)return path;if(path.length>d.maxSteps)continue;for(const b of d.cells)if(b.type!=='blocked'&&!path.includes(b.id)&&Math.abs(a.row-b.row)+Math.abs(a.col-b.col)===1)q.push([...path,b.id]);}throw Error('Несуществующий маршрут');}
export function receiptSolution(d){for(let mask=1;mask<2**d.items.length;mask++){const c=d.items.filter((_,i)=>mask&(1<<i));if(c.reduce((s,x)=>s+x.value,0)===d.target)return c.map(v=>v.id);}throw Error('Несуществующий чек');}
export function trainSolution(d){for(let a=0;a<=d.slots-d.trains[0].length;a++)for(let b=0;b<=d.slots-d.trains[1].length;b++)for(let c=0;c<=d.slots-d.trains[2].length;c++)if(evaluateTrainDispatch(d,[a,b,c]).delivered===3)return [a,b,c];throw Error('Не существует полного плана');}
export function perfectRoomChoice(g,i){const {room,data:d}=g.currentChallenge,p=g.players[i];switch(room.id){case'logic':return solveKeyLock(d);case'memory':case'word':case'dial':return d.correct;case'boxes':return d.choices.flatMap(x=>Array(Math.floor(x.value/120)).fill(x.id))[i];case'risk':return 1;case'auction':return 0;case'unique':return d.choices[i];case'order':return d.correct.slice();case'signal':return radioCorrect(d);case'bluff':return 'Версия '+i;case'estimate':return d.target;case'route':return routeSolution(d);case'receipt':return receiptSolution(d);case'garland':return d.solution.slice();case'sequence':return trainSolution(d);case'snowball':return d.roles[p.id]==='hide'?{type:'hide',bank:d.banks[i%d.banks.length].id,cover:true}:{type:'throw',bank:d.banks[i%d.banks.length].id};default:throw Error(room.id);}}
export function wrongRadio(d){return radioCorrect(d).slice().reverse();}
