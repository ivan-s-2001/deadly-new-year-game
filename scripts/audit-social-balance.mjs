/* Exhaustive game-design audit: this measures choice-space pressure, not human enjoyment. */
import {DYNAMIC_VARIANTS,makeConfiguredChallenge} from '../src/content.mjs';
import {auctionCost,auctionWinningBid} from '../public/auction-rules.js';
function multinom(n,a,b,c){const f=x=>x<2?1:x*f(x-1);return f(n)/(f(a)*f(b)*f(c));}
const rows=[];
for(const n of [2,3,4,5,6,7,8]){
 let total=0,allPossible=0,meanRandom=0,meanOptimal=0,allRandom=0;const traps=[];
 for(const variant of DYNAMIC_VARIANTS.boxes){
  const values=makeConfiguredChallenge('boxes',variant,()=>.5,Array(n).fill({})).choices.map(x=>x.value);
  const maxSafe=Math.min(n,values.reduce((s,v)=>s+Math.floor(v/120),0));
  meanOptimal+=maxSafe/n;allPossible+=Number(maxSafe===n);if(maxSafe<n)traps.push({variant:variant.label,values,maxSafe});
  for(let a=0;a<=n;a++)for(let b=0;b<=n-a;b++){const c=n-a-b,counts=[a,b,c],prob=multinom(n,a,b,c)/3**n;
   const safe=counts.reduce((s,x,i)=>s+(x&&Math.floor(values[i]/x)>=120?x:0),0);
   meanRandom+=(safe/n)*prob;allRandom+=Number(safe===n)*prob;
  }total++;
 }
 rows.push({players:n,boxes:{variantsAllCanSucceed:allPossible,variants:total,randomSuccess:meanRandom/total,randomEveryoneSuccess:allRandom/total,optimalSuccess:meanOptimal/total,traps}});
}
for(const row of rows){const n=row.players;
  // uniform independent 0..5 with adequate budget. At most one wins an auction.
  let anyWinner=0;for(let bid=1;bid<=5;bid++)anyWinner+=n/6*(bid/6)**(n-1);
  let newWinner=0,newCost=0;
  const fact=x=>x<2?1:x*fact(x-1);
  function dist(left,counts){if(counts.length===5){const all=[...counts,left],bids=all.flatMap((c,v)=>Array(c).fill(v)),b=auctionWinningBid(bids),prob=fact(n)/(all.reduce((a,x)=>a*fact(x),1)*6**n);if(b){newWinner+=prob;newCost+=prob*auctionCost(b);}return;}for(let k=0;k<=left;k++)dist(left-k,[...counts,k]);}
  dist(n,[]);
  row.auction={oldAllPay:{chanceOfAnyWinner:anyWinner,individualWin:anyWinner/n,expectedRandomCost:100,expectedPointsRandom:500*anyWinner/n-100},newHighestUnique:{chanceOfAnyWinner:newWinner,individualWin:newWinner/n,expectedRandomCost:newCost/n,expectedPointsRandom:(500*newWinner-newCost)/n}};
  row.unique={randomSuccess:DYNAMIC_VARIANTS.unique.map(v=>{const k=makeConfiguredChallenge('unique',v,()=>.5,Array(n).fill({})).choices.length;return (1-1/k)**(n-1)}).reduce((a,b)=>a+b)/12};
}
console.log(JSON.stringify(rows,null,2));
