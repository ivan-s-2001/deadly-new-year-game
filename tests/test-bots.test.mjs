import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../src/game.mjs';
import {TestBots} from '../src/test-bots.mjs';
import {createExtraChallenge,EXTRA_ROOMS} from '../src/extra-rooms.mjs';

const active=new Set(['question','challenge','bluffVote','finalQuestion','tieQuestion']);
function fixture(seed='full-party'){
  let time=1000;
  const g=new Game({now:()=>time,seed,directingTiming:false});
  const h=g.join({name:'Иван'});
  const bots=new TestBots(g,{seed:'bot:'+seed});
  return {g,h,bots,step:(ms=200)=>{time+=ms;g.tick();bots.tick();},now:()=>time};
}
function hostValue(g,h){
  if(g.phase==='question'||g.phase==='finalQuestion'){
    return (g.phase==='question'?g.quizPlan[g.index]:g.finalPlan[g.finalIndex]).options[0].id;
  }
  if(g.phase==='tieQuestion')return g.tieData.min;
  const {room,data:d}=g.currentChallenge;
  if(g.phase==='bluffVote')return d.votes.find(v=>!d.authorship.get(v.id)?.includes(h.playerId)).id;
  switch(room.id){
    case 'memory':case 'risk':case 'unique':case 'order':return room.id==='order'?[...d.choices]:d.choices[0];
    case 'boxes':case 'logic':case 'sequence':return d.choices[0].id;
    case 'auction':return 0;
    case 'word':return 'мандарин';
    case 'bluff':return 'Секретный приказ Деда Мороза';
    case 'estimate':return d.min;
    case 'signal':return g.signalNow()?.current===d.target?'catch':undefined;
    case 'dial':return '0'.repeat(d.digits);
    case 'route':return [d.start];
    case 'receipt':return [d.items[0].id];
  }
}
function play(seed){
  const {g,h,bots,step,now}=fixture(seed);
  const added=bots.add(h.token,4);
  assert.equal(added.playerIds.length,4);
  assert.equal(g.hostId,h.playerId);
  const moves=[];
  const oldAnswer=g.answer.bind(g);
  g.answer=(token,input)=>{
    if(bots.isBotToken(token)){
      const p=g.who(token),room=g.currentChallenge?.room.id;
      if(g.phase==='bluffVote')assert.ok(!g.currentChallenge.data.authorship.get(input.value)?.includes(p.id),'self-vote');
      assert.ok(now()<g.deadline);
      assert.ok(!g.readUntil||now()>=g.readUntil);
      moves.push({phase:g.phase,room,turn:g.turn,id:p.id,value:input.value,delay:now()-g.phaseStarted});
    }
    return oldAnswer(token,input);
  };
  g.setConfig(h.token,{rounds:15});
  g.start(h.token);
  const rooms=new Set();
  let tickCount=0;
  while(g.phase!=='complete'){
    assert.ok(++tickCount<19000,`stalled ${g.phase}`);
    const s=g.publicState(h.token);
    if(g.phase==='challenge')rooms.add(g.currentChallenge.room.id);
    assert.equal(s.players.length,5);
    assert.equal(s.hostId,h.playerId);
    assert.ok(s.players.every(p=>!('token' in p)));
    assert.ok(s.players.filter(p=>p.id!==h.playerId).every(p=>p.connected));
    if(active.has(g.phase)){
      if(!g.answers.has(h.playerId)&&(g.phase!=='tieQuestion'||g.tieLeaders.includes(h.playerId))&&(!g.readUntil||now()>=g.readUntil)){
        const value=hostValue(g,h);
        if(value!==undefined)g.answer(h.token,{turn:g.turn,value});
      }
      step();
    }else if(['preview','transition'].includes(g.phase))step();
    else g.next(h.token);
  }
  assert.equal(rooms.size,15);
  for(const room of rooms)assert.ok(moves.some(m=>m.phase==='challenge'&&m.room===room),room);
  assert.ok(moves.some(m=>m.phase==='bluffVote'));
  assert.ok(moves.some(m=>m.phase==='finalQuestion'));
  assert.equal(g.result.entries.length,5);
  assert.equal(g.result.entries.filter(x=>x.rank===1).length,1);
  assert.equal(g.result.entries[0].id,g.winner);
  return {moves,score:g.result.entries.map(({id,score,rank})=>({id,score,rank}))};
}
test('1 телефон + 4 бота: 15 комнат, финал и единственный победитель, одинаковый seed',()=>{
  assert.deepEqual(play('reproduce'),play('reproduce'));
});
test('плейтест 60 партий: разнообразные результаты, ни одного самоголосования',()=>{
  let scores=new Set();
  for(let i=0;i<60;i++){
    const p=play('party:'+i);scores.add(JSON.stringify(p.score));
  }
  assert.equal(scores.size,60);
});
test('боты создаются только настоящим хостом в лобби, вместимость 8, добавление атомарно',()=>{
  const {g,h,bots}=fixture();
  const other=g.join({name:'Наташа'});
  const third=g.join({name:'Саша'});
  assert.throws(()=>bots.add(other.token,1),{status:403});
  for(const count of [0,-1,1.2,NaN,6])assert.throws(()=>bots.add(h.token,count),{status:400});
  assert.equal(g.players.length,3);
  const result=bots.add(h.token,5);
  assert.deepEqual(Object.keys(result).sort(),['count','playerIds']);
  assert.equal(g.players.length,8);
  assert.equal(result.count,5);
  assert.throws(()=>bots.add(h.token,1),{status:400});
  assert.ok(!bots.isBotToken(third.token));
  const bot=g.players.find(p=>p.bot);
  assert.ok(bots.isBotToken(bot.token));
  assert.throws(()=>bots.remove(h.token,third.playerId),{status:404});
  assert.throws(()=>bots.remove(bot.token,result.playerIds[0]),{status:403});
  bots.remove(h.token,result.playerIds[0]);
  assert.equal(g.players.length,7);
  assert.ok(!bots.isBotToken(bot.token));
  const replacement=bots.add(h.token,1);
  assert.equal(new Set(g.players.map(p=>p.id)).size,8);
  assert.ok(replacement.playerIds.every(id=>g.players.some(p=>p.id===id&&p.bot)));
  g.start(h.token);
  assert.throws(()=>bots.add(h.token,1),{status:409});
  assert.throws(()=>bots.remove(h.token,result.playerIds[1]),{status:409});
});
test('реальные игроки могут войти и переподключиться, боты сохраняют личности',()=>{
  const {g,h,bots,step}=fixture();
  bots.add(h.token,4);
  const ids=g.players.map(p=>p.id);
  const second=g.join({name:'Полина'});
  assert.equal(g.join({token:h.token}).playerId,h.playerId);
  assert.equal(g.join({token:second.token}).playerId,second.playerId);
  step(60000);
  assert.equal(g.publicState().hostOffline,true);
  assert.equal(g.hostId,h.playerId);
  assert.deepEqual(g.players.slice(0,5).map(p=>p.id),ids);
  g.join({token:h.token});
  assert.equal(g.publicState().hostOffline,false);
});
test('во время чтения голосом не отвечают; при смене turn старый план удаляется',()=>{
  const {g,h,bots,step,now}=fixture();
  bots.add(h.token,4);
  g.start(h.token);g.next(h.token);
  const first=g.turn;
  step();
  g.readUntil=now()+13000;g.deadline=g.readUntil+35000;
  for(let i=0;i<45;i++)step(200);
  assert.equal(g.answers.size,0);
  assert.equal(g.turn,first);
  step(4100);
  assert.equal(g.answers.size,0,'должны подождать после окончания озвучки');
  g.setPhase('question',35);
  const second=g.turn;
  assert.notEqual(second,first);
  step(100);
  assert.equal(g.answers.size,0);
  for(let i=0;i<35;i++)step(200);
  assert.equal(g.turn,second);
  assert.equal(g.answers.size,4);
  // Real host reconnect does not resubmit any of the four bot answers.
  assert.equal(g.join({token:h.token}).playerId,h.playerId);
  step(200);
  assert.equal(g.answers.size,4);
});
test('тай-брейк: боты вне группы лидеров не отвечают, точный ответ не раскрывается',()=>{
  const {g,h,bots,step}=fixture();
  const ids=bots.add(h.token,4).playerIds;
  g.start(h.token);
  g.tieLeaders=[h.playerId,ids[0],ids[2]];
  g.tieData={min:0,max:1000,target:582,prompt:'Оцените число'};
  g.setPhase('tieQuestion',25);
  for(let i=0;i<35;i++)step(200);
  assert.deepEqual([...g.answers.keys()].sort(),[ids[0],ids[2]].sort());
  assert.equal(g.publicState(h.token).tie.target,undefined);
  assert.ok([...g.answers.values()].every(v=>v>=0&&v<=1000&&v!==582));
});

test('код запоминается только с публичного preview, переживает transition, затем ошибки естественны',()=>{
  let remembered=0,forgotten=0,misses=0;
  for(let i=0;i<30;i++){
    for(const seen of [true,false]){
      const {g,h,bots,step}=fixture('dial:'+i);
      bots.add(h.token,4);
      g.start(h.token);
      const data=createExtraChallenge('dial','dial-01');
      g.currentChallenge={room:EXTRA_ROOMS.find(r=>r.id==='dial'),data};
      if(seen){
        g.setPhase('preview',8);
        assert.equal(g.publicState().challenge.preview.join(''),'0739');
        bots.tick();
      }
      g.setPhase('transition');
      assert.equal(bots.tick(),0);
      g.setPhase('challenge',35);
      assert.equal(g.publicState(h.token).challenge.preview,undefined);
      assert.equal(g.publicState(h.token).challenge.correct,undefined);
      // A deliberately unreadable private key: bot must rely on the public
      // preview or a random guess only. Human has not answered yet, so
      // Game.answer validates by digits and does not resolve the room.
      Object.defineProperty(data,'correct',{get(){throw new Error('Hidden dial solution read');}});
      for(let j=0;j<35;j++)step(200);
      assert.equal(g.answers.size,4);
      for(const value of g.answers.values()){
        assert.match(value,/^[0-9]{4}$/);
        if(value==='0739')seen?remembered++:forgotten++;
        else if(seen)misses++;
      }
    }
  }
  assert.ok(remembered>30&&remembered<100,'moderate recall '+remembered);
  assert.ok(misses>20,'must make mistakes');
  assert.ok(forgotten<4,'unseen codes must not be known: '+forgotten);
});
test('новые механики route/receipt: все 24 варианта × 4 бота, валидны и без идеального знания',()=>{
  for(const kind of ['route','receipt']){
    let correct=0,misses=0;
    for(let i=1;i<=12;i++){
      const {g,h,bots,step}=fixture(kind+':'+i);
      bots.add(h.token,4);g.start(h.token);
      const d=createExtraChallenge(kind,kind+'-'+String(i).padStart(2,'0'));
      g.currentChallenge={room:EXTRA_ROOMS.find(r=>r.id===kind),data:d};
      g.setPhase('challenge',35);
      for(let j=0;j<35;j++)step(200);
      assert.equal(g.answers.size,4);
      for(const v of g.answers.values()){
        let good;
        if(kind==='route'){
          assert.equal(v[0],d.start);
          assert.equal(new Set(v).size,v.length);
          assert.ok(v.length<=d.maxSteps+1);
          const cells=new Map(d.cells.map(c=>[c.id,c]));
          assert.ok(v.every((id,i)=>cells.has(id)&&cells.get(id).type!=='blocked'&&(i===0||Math.abs(cells.get(id).row-cells.get(v[i-1]).row)+Math.abs(cells.get(id).col-cells.get(v[i-1]).col)===1)));
          good=v.at(-1)===d.goal;
        }else{
          assert.ok(v.length>0&&v.length<=7&&new Set(v).size===v.length);
          assert.ok(v.every(id=>d.items.some(item=>item.id===id)));
          good=v.reduce((n,id)=>n+d.items.find(item=>item.id===id).value,0)===d.target;
        }
        good?correct++:misses++;
      }
    }
    assert.ok(correct>8&&misses>8,kind+' correct '+correct+' wrong '+misses);
  }
});
