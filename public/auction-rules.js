/* Ставки — виртуальные игровые очки, не деньги.
   Первый жетон бесплатный; платит только победитель. */
export const AUCTION_MAX=5;
export const auctionCost=bid=>Math.max(0,Number(bid)-1)*40;
export const maxAuctionBid=score=>Math.min(AUCTION_MAX,1+Math.floor(Math.max(0,Number(score)||0)/40));
export function auctionWinningBid(bids){
 const counts=new Map();
 for(const bid of bids)if(Number.isInteger(bid)&&bid>0&&bid<=AUCTION_MAX)counts.set(bid,(counts.get(bid)??0)+1);
 return Math.max(0,...[...counts].filter(([,n])=>n===1).map(([v])=>v));
}
