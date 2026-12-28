// Decorative stage fittings in the TV layer. Anchors are measured from the
// actual rendered doll's 360×480 canvas, not the surrounding label box.
// This also follows the current authored cel and wardrobe/frozen state.
const SVG='http://www.w3.org/2000/svg';
const root=document.querySelector('#app');
let frame=0,last='';
function node(name,attrs){const n=document.createElementNS(SVG,name);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
function poly(svg,x1,y1,x2,y2,cls){svg.append(node('line',{x1,y1,x2,y2,class:cls}));}
function pin(wrap){
 const r=wrap.getBoundingClientRect();const style=getComputedStyle(wrap),px=parseFloat(style.getPropertyValue('--puppet-head-x')),py=parseFloat(style.getPropertyValue('--puppet-head-y'));
 // A room cast wrapper is wider than its contained portrait. Constrain the
 // anchor to the actual object-fit:contain image rectangle, bottom-centred.
 const img=wrap.querySelector('img[data-avatar]');if(!img)return null;
 const ir=img.getBoundingClientRect();const w=Math.min(ir.width,ir.height*.75),h=w/0.75;
 if(!Number.isFinite(px)||!Number.isFinite(py))return {x:r.x+r.width*.5,y:r.y+r.height*.12};
 if(wrap.querySelector('img.frozen'))return {x:ir.x+ir.width*.5,y:ir.bottom-h+h*.06};
 return {x:ir.x+(ir.width-w)*.5+w*px*.01,y:ir.bottom-h+h*py*.01};
}
function draw(){
 frame=0;const tv=root?.querySelector('.tv');if(!tv)return;
 const route=tv.querySelector('.route-mounted-board');
 if(route){const board=route.querySelector('.route-board'),r=board.getBoundingClientRect(),scale=r.height/Math.max(1,board.offsetHeight);const target=tv.getBoundingClientRect().top+tv.getBoundingClientRect().height*.94;const height=Math.max(r.height*.46,Math.min(r.height*.83,target-r.bottom+r.height*.02));const value=Math.round(height/Math.max(.05,scale))+'px';if(route.style.getPropertyValue('--route-support-height')!==value)route.style.setProperty('--route-support-height',value);}
 const scene=tv.querySelector(':scope > .room-theatre[data-layout="ring"]');const cast=tv.querySelector(':scope > .cast');
 let svg=tv.querySelector(':scope > .room-grounding');
 if(!scene||!cast||cast.children.length<5){svg?.remove();last='';return;}
 const tr=tv.getBoundingClientRect(),width=tr.width,height=tr.height;
 const groups=[[],[]];
 for(const actor of [...cast.querySelectorAll(':scope > .guest')].slice(4)){
  const wrap=actor.querySelector('.avatar-layered');if(!wrap)continue;const p=pin(wrap);if(!p)continue;
  const x=p.x-tr.x,y=p.y-tr.y;if(y<height*.35||x<0||x>width)continue;
  groups[x<width*.5?0:1].push({x,y,id:actor.dataset.player});
 }
 const spec=JSON.stringify([width,height,groups.map(g=>g.map(p=>[Math.round(p.x*10),Math.round(p.y*10),p.id]))]);
 if(svg&&spec===last)return;last=spec;
 if(!svg){svg=node('svg',{class:'room-grounding','aria-hidden':'true',focusable:'false'});tv.insertBefore(svg,cast);}
 svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.replaceChildren();
 // The two fittings are fixed to the side wall, clear of the main prop.
 // Mount below the timer and upper shelf; the vertical string reaches the
 // hat or the top of a cold block instead of drawing over its face.
 for(const group of groups){
  if(!group.length)continue;
  const scale=Math.max(.8,Math.min(1.7,height/720)),margin=Math.min(width*.032,25*scale);
  const min=Math.max(9,Math.min(...group.map(p=>p.x))-margin),max=Math.min(width-9,Math.max(...group.map(p=>p.x))+margin);
  const railY=Math.min(height*.30,Math.min(...group.map(p=>p.y))-height*.16);
  poly(svg,min,railY,max,railY,'grounding-rail-shadow');poly(svg,min,railY,max,railY,'grounding-rail');poly(svg,min,railY-1,max,railY-1,'grounding-rail-shine');
  for(const x of [min,max])svg.append(node('circle',{cx:x,cy:railY,r:2.6*scale,class:'grounding-eyelet'}));
  for(const p of group){poly(svg,p.x,railY,p.x,p.y,'grounding-string-shadow');poly(svg,p.x-.25,railY,p.x-.25,p.y,'grounding-string');svg.append(node('circle',{cx:p.x,cy:railY,r:1.7*scale,class:'grounding-eyelet'}));}
 }
}
function queue(){if(!frame)frame=requestAnimationFrame(draw);}
if(root&&location.pathname==='/tv'){
 // app renders are whole-tree replacements. Avoid re-triggering on our own
 // SVG subtree while still noticing live cel pin and wrapper updates.
 new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('.room-grounding')))queue();}).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class','data-pin-x','data-pin-y']});
 addEventListener('resize',queue);queue();
}
