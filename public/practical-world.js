/* Painted environments stay locked to the camera. Practical light sources and
   snowfall are registered against the original 1672×941 art, not the viewport.
   Coordinates are percent of artwork; each source has an independent rhythm. */
export const PRACTICALS={
 auction:{lights:[[89,16,12],[82,32,8],[95,53,10]],windows:[[0,1,16,56]]},
 bluff:{lights:[[8,49,15]],windows:[[90,0,10,31]]},
 boxes:{lights:[[13,19,15]],windows:[[90,0,10,59]]},
 corridor:{lights:[[12,13,16],[28,32,8],[37,44,5],[81,25,11]],windows:[[77,3,7,54],[90,0,10,65]]},
 dial:{lights:[[14,25,7],[85,26,10]],windows:[[91,0,9,65]]},
 estimate:{lights:[[86,62,11]],windows:[[91,0,9,62]]},
 'final-open':{lights:[[8,59,12],[84,47,19]],outdoor:true},
 final:{lights:[[8,59,12],[83,47,16]],outdoor:true},
 lobby:{lights:[[27,38,19],[83,11,7],[93,8,7]],windows:[[87,5,13,51]]},
 logic:{lights:[[80,27,12]],windows:[[91,9,9,48]]},
 memory:{lights:[[12,16,17]],windows:[[87,52,13,16]]},
 order:{lights:[[94,17,14]],windows:[[1,0,14,48]]},
 quiz:{lights:[[15,19,14],[86,18,14]],windows:[[91,12,9,51]]},
 receipt:{lights:[[19,18,12]],windows:[[0,1,15,51]]},
 risk:{lights:[[11,28,12],[15,66,13]],windows:[[89,14,11,39]]},
 route:{lights:[[16,29,12],[82,13,12],[94,57,14]],outdoor:true},
 sequence:{lights:[[23,34,17]],windows:[[83,3,17,57]]},
 signal:{lights:[[64,11,15],[9,65,13]],windows:[[18,0,10,49],[89,0,11,64]]},
 'story-exterior':{lights:[[50,33,8],[46,57,12],[22,52,7],[76,52,7]],outdoor:true},
 'story-table':{lights:[[22,32,16],[36,50,8],[84,12,8],[94,8,8]],windows:[[88,2,12,52]]},
 unique:{lights:[[21,26,12],[80,25,12]],windows:[[91,0,9,63]]},
 word:{lights:[[15,13,12],[89,77,11]],windows:[[87,5,13,58]]}
};
export function practicalMarkup(scene){
 const a=PRACTICALS[scene];if(!a)return '';
 const lights=a.lights.map(([x,y,r],i)=>`<i class="practical-lamp" style="--x:${x}%;--y:${y}%;--r:${r}%;--period:${3.2+i*.93}s;--phase:-${i*1.27+.2}s"></i>`).join('');
 const snow=a.outdoor?'':(a.windows??[]).map(([x,y,w,h],i)=>`<i class="practical-window" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;--phase:-${i*2.7}s"></i>`).join('');
 return `<div class="practical-stage" aria-hidden="true">${idlePlateMarkup(scene)}${lights}${snow}</div>`;
}
/* Gemini's locked-camera source includes stray particles in the room. Keep
   only the useful physical regions, with feathered boundaries. At the end
   the original painting remains in precisely the same location. */
export function idlePlateMarkup(scene){
 return scene==='lobby'?'<video class="practical-plate" data-idle-plate="lobby" muted playsinline preload="auto" src="/art/motion/lobby.mp4" aria-hidden="true"></video>':'';
}
export function startIdlePlate(layer){
 const v=layer.querySelector('[data-idle-plate]');if(!v)return;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const start=()=>{if(!v.isConnected||!layer.classList.contains('visible'))return;v.muted=true;
 v.play().then(()=>{if(v.isConnected&&layer.classList.contains('visible'))v.dataset.ready='true';else v.pause();}).catch(()=>{});
 };
 const stop=()=>{delete v.dataset.ready;v.pause();};
 v.addEventListener('ended',stop,{once:true});v.addEventListener('error',stop,{once:true});
 if(v.readyState>=2)start();else v.addEventListener('canplay',start,{once:true});
}
