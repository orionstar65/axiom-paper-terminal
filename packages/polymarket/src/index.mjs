/** Read-only Polymarket Gamma and CLOB adapters. NEVER authenticated signing/order endpoints. */
export const GAMMA_URL='https://gamma-api.polymarket.com';
export const CLOB_URL='https://clob.polymarket.com';
const num=x=>Number(x);
export function arr(v){if(Array.isArray(v))return v;if(typeof v!=='string')return [];try{const p=JSON.parse(v);return Array.isArray(p)?p:[]}catch{return []}}
function category(raw){
  const c=String(raw.category||'').toLowerCase();const t=String(raw.question||'').toLowerCase();
  if(/bitcoin|ethereum|solana|crypto|btc|eth\b|token|defi/.test(c+' '+t))return 'Crypto';
  if(/nba|nfl|soccer|football|basketball|tennis|ufc|baseball|nhl|sports|match|league/.test(c+' '+t))return 'Sports';
  if(/election|president|senate|congress|government|politic|minister/.test(c+' '+t))return 'Politics';
  if(/inflation|fed |interest rate|gdp|jobs report|econom|unemployment|cpi\b/.test(c+' '+t))return 'Economics';
  if(/ai\b|artificial intelligence|openai|nvidia|spacex|technology|tesla/.test(c+' '+t))return 'Technology';
  return 'Other';
}
export function normalizeMarket(raw){
  if(!raw||!raw.id||!raw.question||raw.closed||!raw.active||raw.enableOrderBook===false)return null;
  const outcomes=arr(raw.outcomes).map(x=>String(x).toLowerCase());
  const tokens=arr(raw.clobTokenIds).map(String);
  const yes=outcomes.indexOf('yes'),no=outcomes.indexOf('no');
  if(yes<0||no<0||!tokens[yes]||!tokens[no]||!/^[0-9]{8,85}$/.test(tokens[yes])||!/^[0-9]{8,85}$/.test(tokens[no]))return null;
  const end=new Date(raw.endDate||raw.endDateIso||'');
  if(!Number.isFinite(end.getTime()))return null;
  const endDate=end.toISOString();
  const volume24h=num(raw.volume24hr??raw.volume24h??0);
  const liquidity=num(raw.liquidityNum??raw.liquidity??0);
  const prices=arr(raw.outcomePrices);
  const indicativeYes=prices[yes]===undefined?null:num(prices[yes]);
  return {id:String(raw.id),conditionId:String(raw.conditionId||''),title:String(raw.question).slice(0,500),slug:String(raw.slug||''),description:String(raw.description||'').slice(0,10000),category:category(raw),endDate,yesTokenId:tokens[yes],noTokenId:tokens[no],indicativeYes:Number.isFinite(indicativeYes)&&indicativeYes>=0&&indicativeYes<=1?indicativeYes:null,volume24h:Number.isFinite(volume24h)?volume24h:0,liquidity:Number.isFinite(liquidity)?liquidity:0,active:true,closed:false};
}
export async function fetchJSON(url,{fetchFn=fetch,timeout=9000,retries=2}={}) {
  let last;
  for(let attempt=0;attempt<=retries;attempt++){
    try{
      const response=await fetchFn(url,{headers:{Accept:'application/json','User-Agent':'AxiomPaperResearch/1.0'},cache:'no-store',signal:AbortSignal.timeout(timeout)});
      if(!response.ok){const err=Error('Upstream HTTP '+response.status);err.status=response.status;if(response.status<500&&response.status!==429)throw err;throw err;}
      return await response.json();
    }catch(err){last=err;if((err.status||0)>=400&&(err.status||0)<500&&err.status!==429)break;if(attempt<retries)await new Promise(r=>setTimeout(r,250*(2**attempt)));}
  }
  throw new Error('Market data provider unavailable: '+(last?.message||'network error'));
}
export async function discoverMarkets({limit=100,pages=2,fetchFn=fetch}={}){
  const all=[];
  for(let p=0;p<Math.min(5,pages);p++){
    const url=new URL('/markets',GAMMA_URL);
    url.searchParams.set('active','true');url.searchParams.set('closed','false');url.searchParams.set('limit',String(Math.min(100,limit)));url.searchParams.set('offset',String(p*Math.min(100,limit)));
    url.searchParams.set('order','volume24hr');url.searchParams.set('ascending','false');
    const raw=await fetchJSON(url,{fetchFn});
    if(!Array.isArray(raw))throw Error('Gamma response was not a market array');
    for(const item of raw){try{const m=normalizeMarket(item);if(m)all.push(m);}catch{/* malformed upstream row */}}
    if(raw.length<Math.min(100,limit))break;
  }
  return [...new Map(all.map(m=>[m.id,m])).values()];
}
export function parseBookTimestamp(raw){
  if(raw===null||raw===undefined||raw==='')return NaN;
  const number=Number(raw);
  if(Number.isFinite(number))return number<1e11?number*1000:number;
  return Date.parse(String(raw));
}
export function normalizeBook(raw,tokenId){
  if(!raw||String(raw.asset_id||'')!==String(tokenId))throw Error('Order book token ID mismatch');
  const levels=side=>(Array.isArray(raw[side])?raw[side]:[]).map(x=>({price:num(x.price),size:num(x.size)})).filter(x=>Number.isFinite(x.price)&&x.price>0&&x.price<1&&Number.isFinite(x.size)&&x.size>0);
  const bids=levels('bids').sort((a,b)=>b.price-a.price);
  const asks=levels('asks').sort((a,b)=>a.price-b.price);
  const timestamp=parseBookTimestamp(raw.timestamp);
  return {tokenId:String(tokenId),conditionId:String(raw.market||''),timestamp,bestBid:bids[0]?.price??NaN,bestAsk:asks[0]?.price??NaN,bids,asks,hash:String(raw.hash||''),bidDepthUSD:bids.reduce((s,l)=>s+l.price*l.size,0),askDepthUSD:asks.reduce((s,l)=>s+l.price*l.size,0)};
}
export async function getBook(tokenId,{fetchFn=fetch}={}){
  if(!/^[0-9]{8,85}$/.test(String(tokenId)))throw Error('Invalid CLOB token ID');
  const url=new URL('/book',CLOB_URL);url.searchParams.set('token_id',String(tokenId));
  const raw=await fetchJSON(url,{fetchFn});return normalizeBook(raw,tokenId);
}
