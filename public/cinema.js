/* A fixed scenery layer survives every TV render. Loading a new scene never
   replaces an already-visible background before its decoded image arrives. */
export function worldMood(scene,phase){
 if(phase==='complete')return 'release';
 if(['story-exterior','story-exterior-new','final','final-open','final-race'].includes(scene))return 'winter';
 if(scene==='risk')return 'boiler';
 if(scene==='signal')return 'radio';
 if(scene==='boxes'||scene==='story-table'||scene==='memory')return 'warm';
 return 'quiet';
}
export function revealDelay(phase,room){
 if(phase==='challengeResult')return ({boxes:1300,risk:850,memory:500,order:650,word:600,logic:1450,signal:600,auction:650,unique:800,estimate:700,sequence:5200,bluff:650,dial:850,route:950,receipt:1100,snowball:1200}[room]??450);
 return phase==='questionResult'||phase==='finalResult'?330:phase==='complete'?600:0;
}
export function clueCount(s){if(Number.isInteger(s.evidenceCount))return s.phase==='lobby'?0:s.evidenceCount;const n=Math.max(0,Number(s.total)||0);if(!n||s.phase==='lobby')return 0;if(s.phase?.startsWith('final')||s.phase?.startsWith('tie')||s.phase==='complete')return n;return Math.min(n,Math.max(0,(Number(s.round)||1)-1+(s.phase==='challengeResult'?1:0)));}
export class Cinema{
 constructor({makeLayer,load,apply,reduce=()=>false}={}){this.makeLayer=makeLayer;this.load=load;this.apply=apply;this.reduce=reduce;this.generation=0;this.scene='';this.active=0;this.layers=null;}
 async show(scene,phase){
  if(scene===this.scene){this.apply?.(null,worldMood(scene,phase));return false;}
  this.scene=scene;const generation=++this.generation;
  if(!this.layers)this.layers=[this.makeLayer(0),this.makeLayer(1)];
  let url=await this.load(scene);
  if(generation!==this.generation)return false;
  if(!url)url=await this.load('quiz');
  if(generation!==this.generation||!url)return false;
  const next=1-this.active;this.apply?.({previous:this.layers[this.active],next:this.layers[next],url,instant:this.reduce()||generation===1},worldMood(scene,phase));
  this.active=next;return true;
 }
}
