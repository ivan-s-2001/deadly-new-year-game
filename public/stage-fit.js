/* Fit the authored scene inside the real TV stage, not the viewport.
   Measure after fonts/layout; never clip content or cover the cast. */
let observer;
const selector='.final-intro-content,.room-intro > .intro-composition,.question-stage,.preview-stage[data-room="memory"] > .stage-content,.room-play > .stage-content,.result-stage > .result-content';
export function fitStage(doc=globalThis.document){
 const box=doc?.querySelector(selector),stage=box?.closest('.stage');
 if(!box||!stage||stage.clientHeight<1)return;
 box.style.zoom='1';
 const available=Math.max(1,stage.clientHeight-20);
 const natural=Math.max(box.offsetHeight,box.scrollHeight);
 if(natural<=available)return;
 let scale=Math.max(.56,Math.min(1,available/natural));
 // Zoom changes layout width and wrapping; remeasure and correct as needed.
 for(let i=0;i<4;i++){
  box.style.zoom=String(scale);
  const height=Math.max(box.offsetHeight,box.scrollHeight)*scale;
  if(height<=available+1||scale<=.56)break;
  scale=Math.max(.56,scale*available/height);
 }
}
export function bindStageFit(doc=globalThis.document){
 observer?.disconnect();
 fitStage(doc);
 const box=doc?.querySelector(selector),stage=box?.closest('.stage');
 if(!stage)return;
 if(globalThis.ResizeObserver){observer=new ResizeObserver(()=>fitStage(doc));observer.observe(stage);}
 doc.fonts?.ready.then(()=>{if(stage.isConnected)fitStage(doc);});
}
