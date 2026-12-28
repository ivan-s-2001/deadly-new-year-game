/* Painted environments stay locked to the camera. Practical light sources and
   snowfall are registered against the original 1672×941 art, not the viewport.
   Coordinates are percent of artwork; each source has an independent rhythm. */
export const PRACTICALS={
 auction:{lights:[[50,12,16]],windows:[]},
 bluff:{lights:[[50,11,15]],windows:[[18,0,17,14],[69,0,19,14]]},
 boxes:{lights:[[50,10,15]],windows:[]},
 corridor:{lights:[[12,13,16],[28,32,8],[37,44,5],[81,25,11]],windows:[[77,3,7,54],[90,0,10,65]]},
 dial:{lights:[[50.5,9,13]],windows:[[92,5,7.5,52]]},
 estimate:{lights:[[50,11.4,15]],windows:[[0.8,13,3.8,42]]},
 'final-open':{lights:[[8,59,12],[84,47,19]],outdoor:true},
 'final-race':{lights:[[8,56,12]],outdoor:true},
 final:{lights:[[8,59,12],[83,47,16]],outdoor:true},
 'lobby-new':{lights:[[4.5,36,13]],windows:[[95.7,2,4.3,50]]},
 lobby:{lights:[[27,38,19],[83,11,7],[93,8,7]],windows:[[87,5,13,51]]},
 'location-square':{lights:[],outdoor:true},
 'location-tower':{lights:[],outdoor:true},
 'location-station':{lights:[],outdoor:true},
 'location-arcades':{lights:[],outdoor:true},
 'location-exchange':{lights:[],outdoor:true},
 'location-old-bourse':{lights:[],outdoor:true},
 'location-theatre':{lights:[],outdoor:true},
 'location-volga':{lights:[],outdoor:true},
 'location-rink':{lights:[],outdoor:true},
 'location-fair':{lights:[],outdoor:true},
 'location-sailboat':{lights:[],outdoor:true},
 snowball:{lights:[[20.5,43,7],[96.5,39.6,7],[55,52,10],[66,51,10]],outdoor:true},
 garland:{lights:[[50,10,16]],windows:[[0,2,11,64]]},
 logic:{lights:[[50.5,13,15]],windows:[]},
 memory:{lights:[[50.6,10.8,14]],windows:[[1.5,2,8.5,57]]},
 order:{lights:[[50,14,16]],windows:[[0,8,12,37]]},
 'quiz-new':{lights:[[5.7,32,12],[94,32,12]],windows:[[45.6,51,1.3,12],[52.4,51,1.3,12]]},
 quiz:{lights:[[15,19,14],[86,18,14]],windows:[[91,12,9,51]]},
 receipt:{lights:[[50.2,12.1,14]],windows:[]},
 risk:{lights:[[50.8,9.5,17]],windows:[]},
 route:{lights:[[17,38,10],[83,38,10]],outdoor:true},
 sequence:{lights:[[50,10,14]],windows:[]},
 'train-station-hall':{lights:[[50,9,14],[13,38,7],[87,38,7]],windows:[[0,2,12,60],[88,2,12,60]]},
 signal:{lights:[[51.3,9.1,14]],windows:[[1.5,2,9.3,52]]},
 'story-exterior':{lights:[[50,33,8],[46,57,12],[22,52,7],[76,52,7]],outdoor:true},
 'story-table':{lights:[[22,32,16],[36,50,8],[84,12,8],[94,8,8]],windows:[[88,2,12,52]]},
 unique:{lights:[[50,13,16],[97,42,6]],windows:[[1,23,5,34]]},
 word:{lights:[[50,13,16],[11,15,9]],windows:[[15,0,20,16],[38,0,26,16],[67,0,19,16]]}
};
export function practicalMarkup(scene){
 const a=PRACTICALS[scene];if(!a)return '';
 const lights=a.lights.map(([x,y,r],i)=>`<i class="practical-lamp" style="--x:${x}%;--y:${y}%;--r:${r}%;--period:${3.2+i*.93}s;--phase:-${i*1.27+.2}s"></i>`).join('');
 const snow=(a.outdoor?[[0,0,100,100]]:(a.windows??[])).map(([x,y,w,h],i)=>`<i class="practical-window ${a.outdoor?'outdoors':''}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;--phase:-${i*2.7}s"></i>`).join('');
 return `<div class="practical-stage" aria-hidden="true">${idlePlateMarkup(scene)}${lights}${snow}</div>`;
}
/* Gemini's locked-camera source includes stray particles in the room. Keep
   only the useful physical regions, with feathered boundaries. At the end
   the original painting remains in precisely the same location. */
export function idlePlateMarkup(scene){
 return ''; // The fixed room is alive through its local stop-motion effects.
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
