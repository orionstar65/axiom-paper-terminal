import {query,transaction,ensureAccount,activity,loadMarket,saveQuote,saveMarkets,listMarkets,marketFromRow} from '@axiom/db';
import {discoverMarkets,getBook,fetchJSON,GAMMA_URL,arr} from '@axiom/polymarket';
import {DEFAULT_RISK,INITIAL_CASH,validQuote,fillBuy,fillSell,feeAmount,netEdgePP,validateBuy,validateRisk,markPosition} from '@axiom/core';

const asNumber=x=>Number(x);
function appError(message,status=400){const err=new Error(message);err.status=status;return err;}
const rowAccount=r=>({cash:asNumber(r.cash),initialCash:asNumber(r.initial_cash),realizedPnl:asNumber(r.realized_pnl),botEnabled:r.bot_enabled,emergency:r.emergency,lastScanAt:r.last_scan_at?new Date(r.last_scan_at).toISOString():null});
const toPos=r=>({id:r.id,marketId:r.market_id,side:r.side,shares:asNumber(r.shares),costBasis:asNumber(r.cost_basis),title:r.title,slug:r.slug,category:r.category,tokenId:r.side==='YES'?r.yes_token_id:r.no_token_id,bookTime:r.book_timestamp?new Date(r.book_timestamp).toISOString():null,bestBid:r.best_bid===null?null:asNumber(r.best_bid),endDate:r.end_date?new Date(r.end_date).toISOString():null});
async function readRisk(db=query){const r=await db('SELECT rules FROM risk_settings WHERE account_id=1');return {...DEFAULT_RISK,...r.rows[0]?.rules};}
export async function syncMarkets(){await ensureAccount();const all=await discoverMarkets({pages:3});if(!all.length)throw appError('Market provider returned no supported active YES/NO markets',502);await saveMarkets(all);return {synced:all.length,source:'Polymarket Gamma',at:new Date().toISOString()};}
export async function maybeSyncMarkets(){const result=await query('SELECT max(last_seen_at) AS updated,count(*)::int AS count FROM markets');const row=result.rows[0];if(!row.count||!row.updated||Date.now()-new Date(row.updated).getTime()>10*60*1000)return syncMarkets();return {synced:row.count,cached:true,at:new Date(row.updated).toISOString()};}
export async function marketsView(filters){await ensureAccount();let sync=null;try{sync=await maybeSyncMarkets();}catch(e){sync={error:e.message};}const markets=await listMarkets(filters);return {markets,sync};}
export async function liveQuote(marketId,side,stake){
  const m=await loadMarket(marketId);if(!m)throw appError('Unknown market',404);
  if(!['YES','NO'].includes(side))throw appError('Side must be YES or NO');
  const book=await getBook(side==='YES'?m.yesTokenId:m.noTokenId);
  await saveQuote(m.id,side,book);
  const risk=await readRisk();const ageSeconds=(Date.now()-book.timestamp)/1000;
  const issue=validQuote(book,risk);
  let preview=null;
  if(Number.isFinite(stake)&&stake>0){const f=fillBuy(book.asks,stake);preview={...f,estimatedFee:feeAmount(f.notional,risk),estimatedCash:f.notional+feeAmount(f.notional,risk)};}
  return {market:m,side,book:{timestamp:book.timestamp,bestBid:Number.isFinite(book.bestBid)?book.bestBid:null,bestAsk:Number.isFinite(book.bestAsk)?book.bestAsk:null,spreadPP:Number.isFinite(book.bestBid)&&Number.isFinite(book.bestAsk)?(book.bestAsk-book.bestBid)*100:null,bidDepthUSD:book.bidDepthUSD,askDepthUSD:book.askDepthUSD,hash:book.hash},ageSeconds,stale:!!issue,issue,preview};
}
async function positionRows(client){const {rows}=await client.query(`SELECT p.*,m.title,m.slug,m.category,m.yes_token_id,m.no_token_id,m.end_date,
 q.best_bid,q.book_timestamp FROM positions p JOIN markets m ON m.id=p.market_id
 LEFT JOIN quotes q ON q.market_id=p.market_id AND q.side=p.side WHERE p.account_id=1 ORDER BY p.opened_at DESC`);return rows.map(toPos);}
async function positionRiskRows(client){const {rows}=await client.query('SELECT market_id,side,shares,cost_basis FROM positions WHERE account_id=1');return rows.map(r=>({marketId:r.market_id,side:r.side,shares:asNumber(r.shares),costBasis:asNumber(r.cost_basis)}));}
async function dailyRealized(client){const r=await client.query("SELECT COALESCE(SUM(realized_pnl),0)::float8 AS total FROM paper_orders WHERE account_id=1 AND action IN ('CLOSE','SETTLE') AND created_at >= date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'");return Number(r.rows[0].total);}
async function buysLastHour(client){const r=await client.query("SELECT count(*)::int AS total FROM paper_orders WHERE account_id=1 AND action='BUY' AND created_at > now()-interval '1 hour'");return r.rows[0].total;}
function validateMarketFreshness(m){if(Date.now()-new Date(m.lastSeenAt).getTime()>12*3600000)throw appError('Market metadata stale. Refresh scanner and retry.',409);}
export async function executePaperBuy({marketId,side,stake,source='MANUAL',clientOrderId=null}){
  if(!['MANUAL','BOT'].includes(source))throw appError('Invalid source');
  if(!Number.isFinite(stake)||stake<=0||stake>10000)throw appError('Invalid stake');
  const market=await loadMarket(marketId);if(!market)throw appError('Market not synced',404);
  validateMarketFreshness(market);
  const book=await getBook(side==='YES'?market.yesTokenId:market.noTokenId);
  if(book.conditionId&&market.conditionId&&book.conditionId!==market.conditionId)throw appError('CLOB condition does not match Gamma market',409);
  await saveQuote(market.id,side,book);
  return transaction(async client=>{
    const ar=await client.query('SELECT * FROM accounts WHERE id=1 FOR UPDATE');if(!ar.rows[0])throw appError('Paper account not initialized',500);
    const account=rowAccount(ar.rows[0]);
    const rr=await client.query('SELECT rules FROM risk_settings WHERE account_id=1');const risk={...DEFAULT_RISK,...rr.rows[0].rules};
    if(clientOrderId){const old=await client.query('SELECT id FROM paper_orders WHERE client_order_id=$1',[clientOrderId]);if(old.rows.length)return {ok:true,duplicate:true,orderId:old.rows[0].id};}
    const positions=await positionRiskRows(client),hourly=await buysLastHour(client),daily=await dailyRealized(client);
    const fr=await client.query('SELECT fair_yes,updated_at,last_bot_traded_at FROM forecasts WHERE account_id=1 AND market_id=$1',[marketId]);
    const forecast=fr.rows[0]?{fairYes:asNumber(fr.rows[0].fair_yes),updatedAt:fr.rows[0].updated_at,lastBotTradedAt:fr.rows[0].last_bot_traded_at}:null;
    if(source==='BOT'){
      if(!account.botEnabled)throw appError('Bot is paused',409);
      if(forecast?.lastBotTradedAt&&new Date(forecast.lastBotTradedAt)>=new Date(forecast.updatedAt))throw appError('Forecast version already traded by bot',409);
    }
    const error=validateBuy({account,risk,market,book,side,stake,positions,buysLastHour:hourly,dailyRealized:daily,forecast,source,now:Date.now()});
    if(error)throw appError(error,409);
    if(book.askDepthUSD < risk.minBookDepthUSD)throw appError('Insufficient order-book depth',409);
    const fill=fillBuy(book.asks,stake);
    if(fill.notional<1||fill.shares<=0)throw appError('Not enough executable paper liquidity',409);
    const fee=feeAmount(fill.notional,risk),total=fill.notional+fee;
    if(source==='BOT'&&netEdgePP(forecast.fairYes,side,fill.avgPrice,risk)<risk.minNetEdgePP)throw appError('Net edge fell below limit after walking book',409);
    const old=positions.find(p=>p.marketId===marketId&&p.side===side);
    if(old){await client.query('UPDATE positions SET shares=shares+$1,cost_basis=cost_basis+$2,updated_at=now() WHERE account_id=1 AND market_id=$3 AND side=$4',[fill.shares,total,marketId,side]);}
    else{await client.query('INSERT INTO positions(account_id,market_id,side,shares,cost_basis) VALUES(1,$1,$2,$3,$4)',[marketId,side,fill.shares,total]);}
    await client.query('UPDATE accounts SET cash=cash-$1,updated_at=now() WHERE id=1',[total]);
    const saved=await client.query(`INSERT INTO paper_orders(account_id,market_id,side,action,source,requested_amount,filled_notional,shares,avg_price,fee,partial,book_timestamp,book_hash,client_order_id)
       VALUES(1,$1,$2,'BUY',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,[marketId,side,source,stake,fill.notional,fill.shares,fill.avgPrice,fee,fill.partial,new Date(book.timestamp),book.hash,clientOrderId]);
    if(source==='BOT')await client.query('UPDATE forecasts SET last_bot_traded_at=now() WHERE account_id=1 AND market_id=$1',[marketId]);
    await activity(client,'trade',`${source} paper BUY ${side} · ${market.title} · $${fill.notional.toFixed(2)}${fill.partial?' (partial book fill)':''}`,{marketId,orderId:saved.rows[0].id,requested:stake,filled:fill.notional,bookTimestamp:book.timestamp});
    return {ok:true,orderId:saved.rows[0].id,fill:{...fill,fee},cashSpent:total};
  });
}
export async function executePaperClose({marketId,side,clientOrderId=null}){
  if(!['YES','NO'].includes(side))throw appError('Invalid side');
  const market=await loadMarket(marketId);if(!market)throw appError('Unknown market',404);
  const book=await getBook(side==='YES'?market.yesTokenId:market.noTokenId);
  if(book.conditionId&&market.conditionId&&book.conditionId!==market.conditionId)throw appError('CLOB condition mismatch',409);
  await saveQuote(marketId,side,book);
  return transaction(async client=>{
    await client.query('SELECT id FROM accounts WHERE id=1 FOR UPDATE');
    if(clientOrderId){const old=await client.query('SELECT id FROM paper_orders WHERE client_order_id=$1',[clientOrderId]);if(old.rows.length)return {ok:true,duplicate:true,orderId:old.rows[0].id};}
    const pr=await client.query('SELECT * FROM positions WHERE account_id=1 AND market_id=$1 AND side=$2 FOR UPDATE',[marketId,side]);
    if(!pr.rows.length)throw appError('No open position',404);
    const p=pr.rows[0],shares=Number(p.shares),cost=Number(p.cost_basis),risk=await readRisk((q,vals)=>client.query(q,vals));
    // A close is allowed under emergency stop, but stale books are still rejected.
    if(!Number.isFinite(book.timestamp)||Date.now()-book.timestamp>risk.maxQuoteAgeSeconds*1000||Date.now()<book.timestamp-5000)throw appError('Stale exit order book. Retry when CLOB is available.',409);
    const fill=fillSell(book.bids,shares);
    if(fill.shares<=0||fill.proceeds<0.01)throw appError('No executable bid depth. Cannot close position now.',409);
    const fee=feeAmount(fill.proceeds,risk),basisClosed=cost*fill.shares/shares,realized=fill.proceeds-fee-basisClosed;
    if(fill.shares>=shares-1e-8){await client.query('DELETE FROM positions WHERE id=$1',[p.id]);}
    else{await client.query('UPDATE positions SET shares=shares-$1,cost_basis=cost_basis-$2,updated_at=now() WHERE id=$3',[fill.shares,basisClosed,p.id]);}
    await client.query('UPDATE accounts SET cash=cash+$1,realized_pnl=realized_pnl+$2,updated_at=now() WHERE id=1',[fill.proceeds-fee,realized]);
    const saved=await client.query(`INSERT INTO paper_orders(account_id,market_id,side,action,source,requested_amount,filled_notional,shares,avg_price,fee,realized_pnl,partial,book_timestamp,book_hash,client_order_id)
      VALUES(1,$1,$2,'CLOSE','MANUAL',0,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,[marketId,side,fill.proceeds,fill.shares,fill.avgPrice,fee,realized,fill.partial,new Date(book.timestamp),book.hash,clientOrderId]);
    await activity(client,'trade',`Paper CLOSE ${side} · ${market.title} · realized $${realized.toFixed(2)}`,{marketId,orderId:saved.rows[0].id,partial:fill.partial});
    return {ok:true,orderId:saved.rows[0].id,fill:{...fill,fee},realized};
  });
}
export async function settleVerifiedMarket(marketId){
  // Settlement is never inferred from an indicative quote. Require Gamma closed + definitive 1/0 outcome.
  const m=await loadMarket(marketId);if(!m)throw appError('Unknown market',404);
  const raw=await fetchJSON(`${GAMMA_URL}/markets/${encodeURIComponent(marketId)}`);
  if(!raw?.closed)throw appError('Gamma does not mark this market closed',409);
  const outcomes=arr(raw.outcomes).map(x=>String(x).toUpperCase());const prices=arr(raw.outcomePrices).map(Number);
  const yi=outcomes.indexOf('YES'),ni=outcomes.indexOf('NO');
  if(yi<0||ni<0||!((prices[yi]===1&&prices[ni]===0)||(prices[yi]===0&&prices[ni]===1)))throw appError('Gamma has not published a definitive binary 1/0 outcome',409);
  const winner=prices[yi]===1?'YES':'NO';
  return transaction(async client=>{
    await client.query('SELECT id FROM accounts WHERE id=1 FOR UPDATE');
    const ps=await client.query('SELECT * FROM positions WHERE account_id=1 AND market_id=$1 FOR UPDATE',[marketId]);
    if(!ps.rows.length)throw appError('No unsettled paper position',404);
    const orders=[];
    for(const p of ps.rows){const shares=Number(p.shares),cost=Number(p.cost_basis),pay=p.side===winner?shares:0,realized=pay-cost;
      await client.query('UPDATE accounts SET cash=cash+$1,realized_pnl=realized_pnl+$2,updated_at=now() WHERE id=1',[pay,realized]);
      const saved=await client.query(`INSERT INTO paper_orders(account_id,market_id,side,action,source,requested_amount,filled_notional,shares,avg_price,fee,realized_pnl,partial,book_timestamp)
        VALUES(1,$1,$2,'SETTLE','MANUAL',0,$3,$4,$5,0,$6,false,now()) RETURNING id`,[marketId,p.side,pay,shares,p.side===winner?1:0,realized]);
      orders.push(saved.rows[0].id);
    }
    await client.query('DELETE FROM positions WHERE account_id=1 AND market_id=$1',[marketId]);
    await client.query('UPDATE markets SET closed=true,active=false WHERE id=$1',[marketId]);
    await client.query("INSERT INTO ai_event_labels(market_id,resolved_yes,source) VALUES($1,$2,$3) ON CONFLICT(market_id) DO NOTHING",
      [marketId,winner==='YES','Polymarket Gamma definitive 1/0 after settlement']);
    await activity(client,'settle',`Gamma-verified paper settlement: ${marketId}, ${winner} won`,{winner,orderIds:orders});
    return {ok:true,winner,orderIds:orders};
  });
}
export async function refreshPositionQuotes(){
  const result=await query(`SELECT DISTINCT p.market_id,p.side,m.yes_token_id,m.no_token_id FROM positions p JOIN markets m ON m.id=p.market_id WHERE p.account_id=1 LIMIT 20`);
  const work=result.rows.map(async p=>{const token=p.side==='YES'?p.yes_token_id:p.no_token_id;const book=await getBook(token);await saveQuote(p.market_id,p.side,book);return book;});
  const settled=await Promise.allSettled(work);return {updated:settled.filter(x=>x.status==='fulfilled').length,failed:settled.filter(x=>x.status==='rejected').length};
}
export async function dashboard(){
  await ensureAccount();
  let syncError=null;
  try{await maybeSyncMarkets();}catch(err){syncError=err.message;}
  let refreshError=null;
  try{const refreshed=await refreshPositionQuotes();if(refreshed.failed)refreshError=`${refreshed.failed} position quote(s) unavailable`;}catch(err){refreshError=err.message;}
  const [ar,rr,pr,order,events,forecast,stats,snapshots]=await Promise.all([
    query('SELECT * FROM accounts WHERE id=1'),query('SELECT rules FROM risk_settings WHERE account_id=1'),
    query(`SELECT p.*,m.title,m.slug,m.category,m.yes_token_id,m.no_token_id,m.end_date,q.best_bid,q.book_timestamp FROM positions p JOIN markets m ON m.id=p.market_id LEFT JOIN quotes q ON q.market_id=p.market_id AND q.side=p.side WHERE p.account_id=1 ORDER BY p.opened_at DESC`),
    query('SELECT o.*,m.title FROM paper_orders o JOIN markets m ON m.id=o.market_id WHERE o.account_id=1 ORDER BY o.created_at DESC LIMIT 100'),
    query('SELECT id,kind,message,metadata,created_at FROM activity WHERE account_id=1 ORDER BY id DESC LIMIT 100'),
    query('SELECT market_id,fair_yes,rationale,updated_at FROM forecasts WHERE account_id=1'),
    query("SELECT (SELECT count(*)::int FROM markets WHERE active AND NOT closed) AS market_count, (SELECT count(*)::int FROM paper_orders WHERE account_id=1 AND action='BUY' AND created_at>now()-interval '1 hour') AS buys_hour, (SELECT COALESCE(SUM(realized_pnl),0)::float8 FROM paper_orders WHERE account_id=1 AND action IN ('CLOSE','SETTLE') AND created_at >= date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS daily_realized"),
    query('SELECT equity,stale,created_at FROM equity_snapshots WHERE account_id=1 ORDER BY id DESC LIMIT 90')
  ]);
  const account=rowAccount(ar.rows[0]);const risk={...DEFAULT_RISK,...rr.rows[0].rules};
  const positions=pr.rows.map(toPos);let value=0,staleCount=0;
  for(const p of positions){const fresh=p.bookTime&&Date.now()-new Date(p.bookTime).getTime()<=risk.maxQuoteAgeSeconds*1000;
    const marked=fresh?markPosition(p,p.bestBid,risk.paperFeeBps):null;
    if(!marked){staleCount++;p.mark=null;p.unrealized=null;value+=p.costBasis;}else{p.mark=marked.value;p.unrealized=marked.unrealized;value+=marked.value;}
    p.stale=!fresh||!marked;
  }
  const equity=account.cash+value;const exposure=positions.reduce((s,p)=>s+p.costBasis,0);
  const estimate=staleCount>0;
  try{const last=snapshots.rows[0];if(!last||Date.now()-new Date(last.created_at).getTime()>60000){await query('INSERT INTO equity_snapshots(account_id,equity,stale) VALUES(1,$1,$2)',[equity,estimate]);}}catch{/* chart sampling is non-critical */}
  return {account,risk,positions,orders:order.rows.map(o=>({id:o.id,marketId:o.market_id,title:o.title,action:o.action,side:o.side,source:o.source,requested:Number(o.requested_amount),notional:Number(o.filled_notional),shares:Number(o.shares),avgPrice:Number(o.avg_price),fee:Number(o.fee),realized:Number(o.realized_pnl),partial:o.partial,at:new Date(o.created_at).toISOString()})),events:events.rows.map(e=>({...e,created_at:new Date(e.created_at).toISOString()})),forecasts:forecast.rows.map(f=>({marketId:f.market_id,fairYes:Number(f.fair_yes),rationale:f.rationale,updatedAt:new Date(f.updated_at).toISOString()})),metrics:{equity,provisional:estimate,staleCount,cash:account.cash,exposure,realized:account.realizedPnl,unrealized:positions.reduce((s,p)=>s+(p.unrealized||0),0),pnl:equity-account.initialCash,openPositions:positions.length,marketCount:stats.rows[0].market_count,buysHour:stats.rows[0].buys_hour,dailyRealized:Number(stats.rows[0].daily_realized)},history:snapshots.rows.reverse().map(r=>({equity:Number(r.equity),at:new Date(r.created_at).toISOString(),stale:r.stale})),syncError,refreshError};
}
export async function saveForecast(marketId,fairYes,rationale=''){
  if(!Number.isFinite(fairYes)||fairYes<=0||fairYes>=1)throw appError('Fair YES probability must be between 0 and 1');
  if(typeof rationale!=='string'||rationale.length>2000)throw appError('Rationale too long');
  if(!await loadMarket(marketId))throw appError('Unknown market',404);
  await query(`INSERT INTO forecasts(account_id,market_id,fair_yes,rationale,updated_at) VALUES(1,$1,$2,$3,now()) ON CONFLICT(account_id,market_id) DO UPDATE SET fair_yes=EXCLUDED.fair_yes,rationale=EXCLUDED.rationale,updated_at=now(),last_bot_traded_at=NULL`,[marketId,fairYes,rationale]);
  await query('INSERT INTO activity(account_id,kind,message) VALUES(1,$1,$2)',['forecast',`Saved your ${Math.round(fairYes*1000)/10}% YES forecast for ${marketId}`]);
  return {ok:true};
}
export async function removeForecast(marketId){await query('DELETE FROM forecasts WHERE account_id=1 AND market_id=$1',[marketId]);return {ok:true};}
export async function setWatchlist(marketId,watch){
  if(!await loadMarket(marketId))throw appError('Unknown market',404);
  if(watch)await query('INSERT INTO watchlist(account_id,market_id) VALUES(1,$1) ON CONFLICT DO NOTHING',[marketId]);
  else await query('DELETE FROM watchlist WHERE account_id=1 AND market_id=$1',[marketId]);return {ok:true};
}
export async function setRisk(settings){const risk={...DEFAULT_RISK,...settings};const errors=validateRisk(risk);if(errors.length)throw appError(errors.join('; '));
  return transaction(async client=>{await client.query('SELECT id FROM accounts WHERE id=1 FOR UPDATE');await client.query('UPDATE risk_settings SET rules=$1::jsonb,updated_at=now() WHERE account_id=1',[JSON.stringify(risk)]);await activity(client,'risk','Paper-trading risk settings updated');return {ok:true,risk};});
}
export async function setBotEnabled(enabled){return transaction(async client=>{
  const ar=await client.query('SELECT emergency FROM accounts WHERE id=1 FOR UPDATE');if(!ar.rows.length)throw appError('Account not initialized',500);
  if(enabled&&ar.rows[0].emergency)throw appError('Emergency stop engaged',409);
  await client.query('UPDATE accounts SET bot_enabled=$1,updated_at=now() WHERE id=1',[!!enabled]);
  await activity(client,'bot',enabled?'Scheduled paper bot enabled':'Paper bot paused');return {ok:true,enabled:!!enabled};
});}
export async function setEmergency(rearm=false,confirmation=''){return transaction(async client=>{
  await client.query('SELECT id FROM accounts WHERE id=1 FOR UPDATE');
  if(rearm&&confirmation!=='REARM PAPER')throw appError('Explicit REARM PAPER confirmation required');
  await client.query('UPDATE accounts SET emergency=$1,bot_enabled=false,updated_at=now() WHERE id=1',[!rearm]);
  await activity(client,rearm?'risk':'stop',rearm?'Emergency stop re-armed; bot remains disabled':'EMERGENCY STOP: bot disabled and all buys blocked');return {ok:true,emergency:!rearm};
});}
export async function scanBot(){
  await ensureAccount();
  const a=await query('SELECT bot_enabled,emergency FROM accounts WHERE id=1');
  if(!a.rows[0].bot_enabled||a.rows[0].emergency)return {ok:true,skipped:true,reason:a.rows[0].emergency?'Emergency stop':'Bot paused'};
  try{await maybeSyncMarkets();}catch(err){await query('INSERT INTO activity(account_id,kind,message) VALUES(1,$1,$2)',['error','Market sync error: '+err.message]);}
  const {rows}=await query(`SELECT f.market_id,f.fair_yes,m.yes_token_id,m.no_token_id,m.title FROM forecasts f JOIN markets m ON m.id=f.market_id
     WHERE f.account_id=1 AND (f.last_bot_traded_at IS NULL OR f.last_bot_traded_at<f.updated_at)
     AND m.active AND NOT m.closed AND m.end_date>now()+interval '1 day' ORDER BY m.volume_24h DESC LIMIT 8`);
  let attempted=0;const rejections=[];
  const risk=await readRisk();
  const deadline=Date.now()+35000; // Bound Vercel function work; next scan can continue.
  for(const f of rows){
    if(Date.now()>deadline){rejections.push('Scan time budget reached');break;}
    try{
      const [yes,no]=await Promise.all([getBook(f.yes_token_id),getBook(f.no_token_id)]);
      const fair=Number(f.fair_yes);
      const candidates=[{side:'YES',book:yes},{side:'NO',book:no}].filter(x=>!validQuote(x.book,risk))
        .map(x=>({...x,edge:netEdgePP(fair,x.side,x.book.bestAsk,risk)})).sort((a,b)=>b.edge-a.edge);
      for(const c of candidates){if(c.edge<risk.minNetEdgePP)break;
        attempted++;
        try{const result=await executePaperBuy({marketId:f.market_id,side:c.side,stake:Math.min(risk.maxStake,50),source:'BOT'});
          await query('UPDATE accounts SET last_scan_at=now() WHERE id=1');return {ok:true,scanned:rows.length,attempted,order:result};}
        catch(err){rejections.push(`${f.market_id}/${c.side}: ${err.message}`)}
      }
    }catch(err){rejections.push(`${f.market_id}: ${err.message}`)}
  }
  await query('UPDATE accounts SET last_scan_at=now() WHERE id=1');
  await query('INSERT INTO activity(account_id,kind,message,metadata) VALUES(1,$1,$2,$3::jsonb)',
    ['scan',`Paper bot scan: ${rows.length} forecast markets evaluated, no order`,JSON.stringify({attempted,rejections:rejections.slice(0,8)})]);
  return {ok:true,scanned:rows.length,attempted,rejections:rejections.slice(0,8)};
}


/** Research-only market snapshots. Separate from trade scanning and independent of bot arm state. */
export async function snapshotResearchMarkets(){
 await ensureAccount();
 try{await maybeSyncMarkets();}catch{/* Keep using indexed listings when upstream Gamma is unavailable. */}
 const found=await query("SELECT id,yes_token_id FROM markets WHERE active AND NOT closed AND end_date>now()+interval '1 day' AND volume_24h>1000 ORDER BY md5(id || to_char(date_trunc('hour',now()),'YYYYMMDDHH24')) LIMIT 12");
 let saved=0,failures=0;
 for(const row of found.rows){
  try{
   const book=await getBook(row.yes_token_id);
   await saveQuote(row.id,'YES',book);
   saved++;
  }catch{failures++}
 }
 return {ok:true,scanned:found.rows.length,saved,failures,readOnly:true};
}

/** Verify objective binary resolutions for research labels, without touching the paper ledger. */
export async function verifyResearchOutcomes(){
 const r=await query("SELECT m.id FROM markets m LEFT JOIN ai_event_labels l ON l.market_id=m.id WHERE l.market_id IS NULL AND m.end_date<now()-interval '2 hours' ORDER BY m.end_date DESC LIMIT 10");
 let verified=0,unresolved=0;
 for(const item of r.rows){
  try{
   const market=await fetchJSON(GAMMA_URL+'/markets/'+encodeURIComponent(item.id));
   if(!market?.closed){unresolved++;continue}
   const outcomes=arr(market.outcomes).map(x=>String(x).toUpperCase());
   const prices=arr(market.outcomePrices).map(Number);
   const yes=outcomes.indexOf('YES'),no=outcomes.indexOf('NO');
   if(yes<0||no<0||!((prices[yes]===1&&prices[no]===0)||(prices[yes]===0&&prices[no]===1))){unresolved++;continue}
   await query("INSERT INTO ai_event_labels(market_id,resolved_yes,source) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
       [item.id,prices[yes]===1,'Polymarket Gamma definitive binary outcome']);
   await query('UPDATE markets SET active=false,closed=true WHERE id=$1',[item.id]);
   verified++;
  }catch{unresolved++}
 }
 return {verified,unresolved,checked:r.rows.length};
}

/** Advisory monitoring only, no automatic closes or trading. */
export async function monitorPaperPositions(){
 const r=await query("SELECT p.market_id,p.side,m.title,m.end_date,q.book_timestamp,q.best_bid,p.cost_basis,p.shares FROM positions p JOIN markets m ON m.id=p.market_id LEFT JOIN quotes q ON q.market_id=p.market_id AND q.side=p.side WHERE p.account_id=1 LIMIT 100");
 const alerts=[];
 for(const p of r.rows){
  const until=new Date(p.end_date).getTime()-Date.now();
  if(until<24*3600*1000)alerts.push({marketId:p.market_id,kind:'closing_soon',message:p.title+' closes within 24h'});
  if(!p.book_timestamp||Date.now()-new Date(p.book_timestamp).getTime()>5*60*1000)alerts.push({marketId:p.market_id,kind:'stale_mark',message:p.title+' has a stale paper valuation'});
 }
 for(const a of alerts.slice(0,12)){
  const dedupe=await query("SELECT 1 FROM activity WHERE account_id=1 AND kind='monitor' AND metadata->>'marketId'=$1 AND metadata->>'kind'=$2 AND created_at>now()-interval '6 hours' LIMIT 1",[a.marketId,a.kind]);
  if(!dedupe.rowCount)await query("INSERT INTO activity(account_id,kind,message,metadata) VALUES(1,'monitor',$1,$2::jsonb)",[a.message,JSON.stringify(a)]);
 }
 return {checked:r.rows.length,alerts:alerts.length,advisoryOnly:true};
}
