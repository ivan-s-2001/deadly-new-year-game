export function keylock(c){
 function walk(i,path){if(i===4)return path;for(const k of c.keys)if(!path.includes(k.id)&&c.locks[i].rules.every(([f,v])=>k.shape[f]===v)){const a=walk(i+1,[...path,k.id]);if(a)return a;}}
 const result=walk(0,[]);if(!result)throw Error('No visible key matching');return result;
}
// Solve only visible labels/tiles, never read hidden server challenge answers.
export function kitchen(c){
 return c.items.filter(x=>{const n=x.tags.filter(t=>c.rules.includes(t)).length;return c.mode==='either'?n>=1:c.mode==='one'?n===1:n===2;}).map(x=>x.id);
}
const base={straight:5,elbow:3,tee:7,cross:15};
const mask=(t,r)=>((base[t.type]<<r)|(base[t.type]>>(4-r)))&15;
const dirs=[[-1,0,1,4],[0,1,2,8],[1,0,4,1],[0,-1,8,2]];
export function garland(c){
 // Search a simple reciprocal route through the visible tile types; preserve
 // the orientations of unrelated tiles. No use of private authored solution.
 const initial=c.tiles.map(t=>t.rotation);
 function walk(i,entry,seen,rotations){
   for(let r=0;r<4;r++){
     const m=mask(c.tiles[i],r);if(!(m&entry))continue;
     const next=[...rotations];next[i]=r;
     if(i===c.goal&&(m&2))return next;
     for(const [dy,dx,out,enter] of dirs){
       if(!(m&out)||out===entry)continue;
       const y=Math.floor(i/c.cols)+dy,x=i%c.cols+dx,j=y*c.cols+x;
       if(y<0||y>=c.rows||x<0||x>=c.cols||seen.has(j))continue;
       const result=walk(j,enter,new Set([...seen,j]),next);if(result)return result;
     }
   }return null;
 }
 const result=walk(c.source,8,new Set([c.source]),initial);
 if(!result)throw new Error('Видимая гирлянда не имеет решения');return result;
}
export function radio(observed,target){
 if(observed.length!==5||Array.from(observed).some(x=>!x)||new Set(observed).size!==5)throw new Error('Не наблюдали все пять знаков радио');
 const i=observed.indexOf(target);if(i<1||i>3)throw new Error('Контрольный знак вне эфира');return [observed[i-1],observed[i+1]];
}
export function snowball(c,i){
 if(!['hide','throw'].includes(c.role))throw new Error('Нет личной роли');
 const bank=c.banks[i%c.banks.length].id;
 return c.role==='hide'?{type:'hide',bank,cover:i%2===0}:{type:'throw',bank};
}
export function train(c){
 // Enumerate the printed toy intervals, not a private solution key.
 for(let a=0;a<=c.slots-c.trains[0].length;a++)for(let b=0;b<=c.slots-c.trains[1].length;b++)for(let z=0;z<=c.slots-c.trains[2].length;z++){
  const p=[a,b,z];if(p.every((start,i)=>start+c.trains[i].length>=c.trains[i].arrival[0]&&start+c.trains[i].length<=c.trains[i].arrival[1]&&!p.some((other,j)=>j!==i&&Math.max(start,other)<Math.min(start+c.trains[i].length,other+c.trains[j].length))))return p;
 }
 throw Error('Нет расписания по видимым правилам');
}
