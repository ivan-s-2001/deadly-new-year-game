/* Silent, locally packaged moving plates. The room and its door are still
   composed by the actual game state. Both video and still are optional art. */
export const MOTION_PLATES = Object.freeze({
  arrival: {file:'arrival.mp4', until:4200},
  corridor:{file:'corridor.mp4',until:2450},
});
export function plateMarkup(kind){
  const plate=MOTION_PLATES[kind];
  return plate ? `<video class="shot-video shot-video-${kind}" data-motion-plate="${kind}" src="/art/motion/${plate.file}" muted playsinline preload="auto" aria-hidden="true"></video>` : '';
}
export function plateTime(kind,elapsed,duration){
  const limit=MOTION_PLATES[kind]?.until??0;
  if(!Number.isFinite(elapsed)||elapsed<0||elapsed>=limit||!Number.isFinite(duration)||duration<=0)return null;
  return Math.min(elapsed/1000,Math.max(0,duration-.05));
}
export function bindMotionPlate(state,serverNow,doc=globalThis.document){
  const video=doc?.querySelector('[data-motion-plate]');
  if(!video||video.dataset.bound)return;
  video.dataset.bound='1';video.muted=true;
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const clock=()=>serverNow()-(state.phaseStarted??serverNow());
  const stop=()=>{video.pause();delete video.dataset.ready;};
  const start=()=>{
    if(!video.isConnected||reduced?.matches){stop();return;}
    const at=plateTime(video.dataset.motionPlate,clock(),video.duration);
    if(at===null){stop();return;}
    try { if(Math.abs(video.currentTime-at)>.16)video.currentTime=at;
      video.play().then(()=>{if(video.isConnected&&!reduced?.matches&&plateTime(video.dataset.motionPlate,clock(),video.duration)!==null)video.dataset.ready='true';else stop();}).catch(stop);
    } catch {stop();}
  };
  video.addEventListener('loadedmetadata',start,{once:true});
  video.addEventListener('error',stop,{once:true});
  if(video.readyState>=1)start();
}
export function syncMotionPlate(state,serverNow,doc=globalThis.document){
  const video=doc?.querySelector('[data-motion-plate]');
  if(!video||video.dataset.ready!=='true')return;
  const time=plateTime(video.dataset.motionPlate,serverNow()-(state.phaseStarted??serverNow()),video.duration);
  if(time===null||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    video.pause(); delete video.dataset.ready; return;
  }
  if(Math.abs(video.currentTime-time)>.35)try{video.currentTime=time;}catch{}
}
