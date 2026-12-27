import {celSpec,FOOT} from './puppet-cels.js';
/* Original modular wardrobe art, fixed to the eight normalized 360×480
 * sprite canvases. Landmarks are measured on EACH distinct authored pose,
 * not centered by an arbitrary percentage. Equipment is never baked into the
 * body art; it moves with the drawing and survives phase changes. */
export const HATS=Object.freeze([{id:0,name:'Без головного убора'},{id:1,name:'Колпак'},{id:2,name:'Ушанка'},{id:3,name:'Корона'},{id:4,name:'Цилиндр'},{id:8,name:'Наушники'}]);
export const DETAILS=Object.freeze([{id:0,name:'Без аксессуара'},{id:5,name:'Бабочка'},{id:6,name:'Шарф'},{id:7,name:'Очки'}]);
export const validHat=n=>HATS.some(v=>v.id===n);
export const validDetail=n=>DETAILS.some(v=>v.id===n);
// [left button x/y, right button x/y, crown x/y, neck x/y]. All measured
// against the native sprites, with the ray from each pair of buttons to the crown.
const TRACKS={
 calm:[[154,193,207,193,180,95,180,242],[140,224,220,224,180,171,180,285],[148,220,212,220,180,103,180,275],[135,213,223,213,179,130,180,285],[144,168,215,168,180,111,180,224],[140,260,223,260,182,189,180,327],[147,168,215,168,181,114,180,224],[140,196,224,196,182,105,182,248]],
 thinking:[[140,203,194,188,139,94,175,241],[120,229,202,211,149,163,173,288],[131,225,195,205,126,96,180,271],[125,221,215,204,154,127,190,285],[135,185,205,165,153,114,181,240],[133,270,212,243,149,186,181,321],[132,184,200,163,147,113,176,232],[135,204,221,186,158,99,182,251]],
 answered:[[154,195,207,195,180,95,180,247],[140,224,221,224,180,170,181,283],[148,221,212,221,180,101,180,281],[135,212,223,212,179,128,180,283],[144,169,216,169,180,110,180,224],[141,261,223,261,182,188,181,327],[147,168,215,168,181,111,180,223],[141,196,223,196,182,104,182,251]],
 happy:[[153,192,207,192,180,94,180,236],[140,220,220,220,180,171,180,279],[147,215,212,215,180,99,180,272],[135,212,223,212,179,131,180,284],[144,168,215,168,180,111,180,224],[141,259,223,259,182,188,180,324],[147,167,215,167,181,112,180,224],[141,193,222,193,182,105,182,251]],
 sad:[[153,212,207,223,204,102,180,269],[135,254,213,242,162,172,181,300],[144,245,212,248,184,107,178,292],[132,243,219,228,159,138,182,297],[148,197,217,213,201,127,180,255],[135,284,214,269,156,181,176,335],[145,212,211,200,163,125,179,255],[135,220,217,227,186,104,180,276]]
};
// Hat seat distance from eye-line; brim width; headset w/h; bow/scarf width.
const FIT=[[40,96,116,116,60,84],[29,164,205,114,86,126],[42,110,150,124,75,108],[47,182,246,145,92,145],[39,120,146,91,68,96],[35,145,193,125,71,104],[38,115,142,94,68,99],[40,116,231,142,86,127]];
const ASPECT={1:320/241,2:320/270,3:320/216,4:320/282,5:320/180,6:305/320,7:320/123,8:320/269};
const asset=id=>'/art/wearable-'+String(id).padStart(2,'0')+'.webp';
const rad=a=>a*Math.PI/180;
const rotatePoint=(x,y,cx,cy,angle,dy=0)=>({x:cx+(x-cx)*Math.cos(rad(angle))-(y-cy)*Math.sin(rad(angle)),y:cy+(x-cx)*Math.sin(rad(angle))+(y-cy)*Math.cos(rad(angle))+dy});
const track=(id,pose)=>TRACKS[pose]?.[Number(id)-1];
export function puppetAnchor(id,mood='calm',col=6){
 const c=celSpec(mood,col),a=track(id,c.pose);if(!a)return null;
 const p=rotatePoint(a[4],a[5],FOOT.x,FOOT.y,c.angle,c.dy);return {x:Math.round(p.x*100)/100,y:Math.round(p.y*100)/100};
}
export function puppetPinStyle(id,mood='calm',col=6){const p=puppetAnchor(id,mood,col);return p?`--puppet-head-x:${p.x/360*100}%;--puppet-head-y:${p.y/480*100}%`:'';}
export function wardrobeGeometry(p,mood='calm',col=6){
 const cel=celSpec(mood,col),a=track(p.avatar,cel.pose),fit=FIT[Number(p.avatar)-1];
 if(!a||!fit)return null;
 const [lx,ly,rx,ry,cx,cy,nx,ny]=a,[seat,hatW,headphoneW,headphoneH,bowW,scarfW]=fit;
 const eyeX=(lx+rx)/2,eyeY=(ly+ry)/2,angle=Math.atan2(ry-ly,rx-lx)*180/Math.PI;
 const eyeGap=Math.hypot(rx-lx,ry-ly),crownGap=Math.hypot(cx-eyeX,cy-eyeY),items=[];
 const headTransform=`translate(${eyeX} ${eyeY}) rotate(${angle})`;
 const put=(slot,id,x,y,width,height,transform,preserve='xMidYMid meet',file=null,layer='front')=>items.push({slot,id,x,y,width,height,transform,preserve,file,layer});
 const body=Number(p.avatar),big=[2,4,6,8].includes(body),eyeR=big?20:16;
 // Separate sewn patterns for every skull/neck section. The image file is
 // selected by anatomy; pose transforms still come from measured landmarks.
 const tailored=name=>name+'-body-'+String(body).padStart(2,'0');
 const padHeight=[1.05,.96,1.08,.94,1.07,.91,1,.95][body-1],flapHeight=[1.08,.92,1.12,.94,1.02,.92,1.06,.94][body-1];
 if(validHat(p.hat)&&p.hat){
  // Actual ear-pad and flap layers are kept OUTSIDE the eye buttons. They
  // can be spread across wildly different head shapes without hiding faces.
  const neutral=TRACKS.calm[Number(p.avatar)-1];
  const neutralGap=Math.hypot(neutral[4]-(neutral[0]+neutral[2])/2,neutral[5]-(neutral[1]+neutral[3])/2);
  const contact=seat+(crownGap-neutralGap)*.75;
  if(p.hat===8){
   const w=[28,49,35,53,35,44,33,49][Number(p.avatar)-1],h=w*166/127*padHeight;
   const side=eyeGap/2+eyeR+w/2+3,bandW=side*2+w*.28,archTop=-Math.min(crownGap,90)-9;
   // The band is BEHIND the original head; the pads lie beside it.
   put('hat-band',8,-bandW/2,archTop,bandW,-h*.23-archTop,headTransform,'none',tailored('wearable-08-band'),'back');
   put('hat-left',8,-side-w/2,-h*.50,w,h,headTransform,'none',tailored('wearable-08-left'));
   put('hat-right',8,side-w/2,-h*.50,w,h,headTransform,'none',tailored('wearable-08-right'));
  }else if(p.hat===2){
   const w=hatW,flapW=w*.32,flapH=flapW*138/105*flapHeight;
   const side=eyeGap/2+eyeR+flapW*.42+3,capW=Math.max(w,2*(side-flapW*.10)),h=capW*167/275,flapY=-contact-h*.17;
   put('hat-left',2,-side-flapW/2,flapY,flapW,flapH,headTransform,'none',tailored('wearable-02-left'));
   put('hat-right',2,side-flapW/2,flapY,flapW,flapH,headTransform,'none',tailored('wearable-02-right'));
   put('hat-cap',2,-capW/2,-contact-h,capW,h,headTransform,'none',tailored('wearable-02-cap'));
  }else{
   const w=p.hat===3?hatW*.9:p.hat===4?hatW*.91:hatW,h=w/ASPECT[p.hat];
   put('hat',p.hat,-w/2,-contact-h*.94,w,h,headTransform,'none',tailored('wearable-'+String(p.hat).padStart(2,'0')));
  }
 }
 if(validDetail(p.detail)&&p.detail){
  if(p.detail===7){
   // Each button gets its own fitted ring, not an inflexible two-eye stamp.
   // Lens aspect and diameter reflect each sewn face. The bridge stretches
   // between inner rims without changing the lens centres.
   const frame=[1.00,.96,1.04,1.0,1.02,.98,1.01,.95][body-1],aspect=[1.07,.98,1.02,.94,1.06,1.01,1.04,.98][body-1];
   const sl=eyeGap/160*frame,sr=sl*[1,.99,1.02,1.02,.99,1.01,1.01,.98][body-1],hl=123*sl*aspect,hr=123*sr*aspect;
   const bl=-eyeGap/2+57*sl,br=eyeGap/2-57*sr,bw=Math.max(9,br-bl),bh=43*(sl+sr)/2;
   put('detail-bridge',7,(bl+br-bw)/2,-bh*.66,bw,bh,headTransform,'none','wearable-07-bridge');
   put('detail-left',7,-eyeGap/2-80*sl,-hl/2,146*sl,hl,headTransform,'none','wearable-07-left');
   put('detail-right',7,eyeGap/2-66*sr,-hr/2,146*sr,hr,headTransform,'none','wearable-07-right');
  }else if(p.detail===6){
   const w=scarfW*.81,h=w/ASPECT[6],x=nx-w/2,y=ny-h*.14;
   // Centre the woven collar around the throat; only the tailored fabric
   // tails lean. Rear wrap goes behind the actual neck, front knot goes above.
   put('detail-back',6,x,y,w,h,'','none',tailored('wearable-06-back'),'back');
   put('detail-front',6,x,y,w,h,'','none',tailored('wearable-06-front'));
  }else{
   const w=bowW,h=w/ASPECT[5];put('detail',5,nx-w/2,ny+7-h/2,w,h,'','none',tailored('wearable-05'));
  }
 }
 return {items,frameTransform:`translate(0 ${cel.dy}) rotate(${cel.angle} ${FOOT.x} ${FOOT.y})`,pin:puppetAnchor(p.avatar,mood,col)};
}
function partMarkup(v){return `<g data-wearable-slot="${v.slot}" transform="${v.transform}"><image href="${v.file?'/art/'+v.file+'.webp':asset(v.id)}" x="${v.x}" y="${v.y}" width="${v.width}" height="${v.height}" preserveAspectRatio="${v.preserve}"/></g>`;}
export function wardrobeLayers(p,mood='calm'){
 const g=wardrobeGeometry(p,mood);if(!g?.items.length)return '';
 return ['back','front'].filter(layer=>g.items.some(v=>v.layer===layer)).map(layer=>`<svg class="wearable-overlay wearable-${layer}" viewBox="0 0 360 480" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><g class="wardrobe-frame" transform="${g.frameTransform}">${g.items.filter(v=>v.layer===layer).map(partMarkup).join('')}</g></svg>`).join('');
}
// Change only positions/transforms, not image URLs or nodes, at a cel cut. No
// re-decoding a hat 60 times a second and no drift against the animation atlas.
export function setWardrobeFrame(img,mood,col=6){
 const wrap=img?.closest?.('.avatar-layered');if(!wrap)return;
 const g=wardrobeGeometry({avatar:Number(img.dataset.avatar),hat:Number(wrap.dataset.wearHat),detail:Number(wrap.dataset.wearDetail)},mood,col);if(!g)return;
 wrap.dataset.pinX=String(g.pin.x);wrap.dataset.pinY=String(g.pin.y);wrap.style.setProperty('--puppet-head-x',g.pin.x/360*100+'%');wrap.style.setProperty('--puppet-head-y',g.pin.y/480*100+'%');
 for(const group of wrap.querySelectorAll('.wardrobe-frame'))group.setAttribute('transform',g.frameTransform);
 for(const v of g.items){const slot=wrap.querySelector(`[data-wearable-slot="${v.slot}"]`),art=slot?.querySelector('image');if(!art)continue;slot.setAttribute('transform',v.transform);for(const k of ['x','y','width','height'])art.setAttribute(k,String(v[k]));}
}
export function wardrobePicker(p){
 if(p.avatar>8)return '';
 const safe=(items,key,label)=>`<section class="wardrobe-row"><h3>${label}</h3><div class="wardrobe-shelf" data-shelf="${key}" role="group" aria-label="${label}">${items.map(x=>`<button class="wearable-choice ${(p[key]??0)===x.id?'selected':''}" type="button" data-${key}="${x.id}" aria-pressed="${(p[key]??0)===x.id}" aria-label="${x.name}">${x.id?`<img src="${asset(x.id)}" alt="">`:'<span class="bare-wearable" aria-hidden="true">∅</span>'}<span>${x.id?x.name:'Без него'}</span></button>`).join('')}</div></section>`;
 return `<section class="wardrobe" aria-label="Наряды">${safe(HATS,'hat','Головной убор')}${safe(DETAILS,'detail','Деталь')}</section>`;
}
