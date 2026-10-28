/** Axiom domain layer: deterministic, exchange-independent, PAPER ONLY. */
export const INITIAL_CASH = 10_000;
export const DEFAULT_RISK = Object.freeze({
  maxStake: 100, maxPerMarket: 350, maxExposure: 2000, maxPositions: 6,
  maxDailyRealizedLoss: 150, minCashReserve: 500, maxBuysPerHour: 4,
  cooldownMinutes: 15, minNetEdgePP: 4, maxSpreadPP: 2,
  minVolume24h: 50000, maxQuoteAgeSeconds: 60, minBookDepthUSD: 100,
  maxCloseBufferHours: 24, paperFeeBps: 50, categories: ['Crypto','Politics','Sports','Economics','Technology','Other']
});
export const n = v => Number(v);
export const moneyRound = v => Math.round((v + Number.EPSILON) * 1e6) / 1e6;
export function validateRisk(settings) {
  const rules = { maxStake:[1,10000], maxPerMarket:[1,100000], maxExposure:[1,100000], maxPositions:[1,30],
    maxDailyRealizedLoss:[1,50000], minCashReserve:[0,100000], maxBuysPerHour:[1,100], cooldownMinutes:[0,1440],
    minNetEdgePP:[0,50], maxSpreadPP:[0.1,50], minVolume24h:[0,1e10], maxQuoteAgeSeconds:[5,300],
    minBookDepthUSD:[0,100000], maxCloseBufferHours:[0,168], paperFeeBps:[0,1000]};
  const errors=[];
  for (const [key,[lo,hi]] of Object.entries(rules)) if(!Number.isFinite(settings?.[key])||settings[key]<lo||settings[key]>hi)errors.push(`${key}: must be ${lo}–${hi}`);
  for(const key of ['maxPositions','maxBuysPerHour','cooldownMinutes','maxQuoteAgeSeconds'])if(!Number.isInteger(settings?.[key]))errors.push(`${key}: must be whole number`);
  if(settings?.maxStake>settings?.maxPerMarket)errors.push('maxStake must not exceed maxPerMarket');
  if(settings?.maxPerMarket>settings?.maxExposure)errors.push('maxPerMarket must not exceed maxExposure');
  if(!Array.isArray(settings?.categories)||!settings.categories.length||settings.categories.some(c=>!['Crypto','Politics','Sports','Economics','Technology','Other'].includes(c)))errors.push('categories: select valid category');
  return errors;
}
export function validQuote(book, risk, now = Date.now()) {
  if(!book || !Number.isFinite(book.timestamp))return 'Quote has no trusted timestamp';
  const age=now-book.timestamp;
  if(age< -5000 || age>risk.maxQuoteAgeSeconds*1000)return 'Order book is stale or future-dated';
  if(!Number.isFinite(book.bestBid)||!Number.isFinite(book.bestAsk)||book.bestBid<=0||book.bestAsk>=1||book.bestAsk<=book.bestBid)return 'Order book is crossed, empty or invalid';
  if((book.bestAsk-book.bestBid)*100>risk.maxSpreadPP+1e-9)return 'Spread exceeds limit';
  return null;
}
/** Book levels are price / shares. Partial fills are supported; price levels are walked in best-price order. */
export function fillBuy(asks, budgetUSD) {
  if(!Number.isFinite(budgetUSD)||budgetUSD<=0)throw Error('Invalid budget');
  let remaining=budgetUSD, shares=0, spent=0;
  for(const level of [...asks].sort((a,b)=>a.price-b.price)){
    const {price,size}=level;
    if(!Number.isFinite(price)||price<=0||price>=1||!Number.isFinite(size)||size<=0)continue;
    const take=Math.min(size,remaining/price);
    if(take<=1e-10)break;
    shares+=take;spent+=take*price;remaining-=take*price;
    if(remaining<=1e-8)break;
  }
  return {shares,notional:spent,avgPrice:shares>0?spent/shares:0,unfilled:Math.max(0,budgetUSD-spent),partial:remaining>0.001};
}
export function fillSell(bids, sellShares) {
  if(!Number.isFinite(sellShares)||sellShares<=0)throw Error('Invalid share count');
  let remaining=sellShares,shares=0,proceeds=0;
  for(const level of [...bids].sort((a,b)=>b.price-a.price)){
    const {price,size}=level;
    if(!Number.isFinite(price)||price<=0||price>=1||!Number.isFinite(size)||size<=0)continue;
    const take=Math.min(size,remaining);
    shares+=take;proceeds+=take*price;remaining-=take;
    if(remaining<=1e-8)break;
  }
  return {shares,proceeds,avgPrice:shares>0?proceeds/shares:0,remaining:Math.max(0,sellShares-shares),partial:remaining>1e-6};
}
export const feeAmount=(notional,risk)=>notional*(risk.paperFeeBps/10000);
export function netEdgePP(fairYes, side, buyPrice, risk) {
  if(!Number.isFinite(fairYes)||fairYes<=0||fairYes>=1)return null;
  const fair=side==='YES'?fairYes:1-fairYes;
  return (fair-buyPrice*(1+risk.paperFeeBps/10000))*100;
}
export function validateBuy({account,risk,market,book,side,stake,positions,buysLastHour,dailyRealized,forecast,source='MANUAL',now=Date.now()}) {
  if(account.emergency)return 'Emergency stop is engaged';
  if(!market||market.closed||!market.active)return 'Market unavailable or closed';
  if(side!=='YES'&&side!=='NO')return 'Invalid side';
  if(!Number.isFinite(stake)||stake<1||Math.abs(stake*100-Math.round(stake*100))>1e-7)return 'Stake must be at least $1, with at most two decimals';
  if(stake>risk.maxStake+1e-6)return 'Maximum stake exceeded';
  if(!risk.categories.includes(market.category))return 'Category not permitted';
  if(market.volume24h<risk.minVolume24h)return '24h volume below limit';
  if(!Number.isFinite(Date.parse(market.endDate))||Date.parse(market.endDate)-now<=risk.maxCloseBufferHours*3600000)return 'Market too close to closing';
  const quoteError=validQuote(book,risk,now);
  if(quoteError)return quoteError;
  if(buysLastHour>=risk.maxBuysPerHour)return 'Hourly order limit reached';
  if(dailyRealized<=-risk.maxDailyRealizedLoss)return 'Daily realized-loss limit reached';
  const costExposure=positions.reduce((t,p)=>t+p.costBasis,0);
  if(costExposure+stake*(1+risk.paperFeeBps/10000)>risk.maxExposure+1e-6)return 'Maximum exposure exceeded';
  const perMarket=positions.filter(p=>p.marketId===market.id).reduce((t,p)=>t+p.costBasis,0);
  if(perMarket+stake*(1+risk.paperFeeBps/10000)>risk.maxPerMarket+1e-6)return 'Per-market limit exceeded';
  if(positions.some(p=>p.marketId===market.id&&p.side!==side))return 'Close opposite side first';
  if(!positions.some(p=>p.marketId===market.id&&p.side===side)&&positions.length>=risk.maxPositions)return 'Maximum positions reached';
  if(account.cash-stake*(1+risk.paperFeeBps/10000)<risk.minCashReserve-1e-6)return 'Minimum cash reserve exceeded';
  if(source==='BOT'&&!forecast)return 'User forecast required for bot';
  if(source==='BOT'&&netEdgePP(forecast.fairYes,side,book.bestAsk,risk)<risk.minNetEdgePP)return 'Insufficient net forecast edge';
  return null;
}
export function markPosition(p,bestBid,feeBps) {
  if(!Number.isFinite(bestBid)||bestBid<=0||bestBid>=1)return null;
  const proceeds=p.shares*bestBid*(1-feeBps/10000);
  return {value:proceeds,unrealized:proceeds-p.costBasis};
}
export function portfolioTotals(cash,positions,marks) {
  let value=0,unknown=0;
  for(const p of positions){const mark=marks[p.marketId+':'+p.side];if(mark===undefined||mark===null){unknown++;continue;}value+=p.shares*mark;}
  return {cash,markedPositionsValue:value,equity:cash+value,unpricedPositions:unknown};
}
