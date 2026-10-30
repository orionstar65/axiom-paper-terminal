import {query,transaction,loadMarket} from '@axiom/db';
import {liveQuote,executePaperBuy,executePaperClose} from '@axiom/engine';
import {validateBuy,validQuote,fillBuy,fillSell,feeAmount,DEFAULT_RISK} from '@axiom/core';
import {getBook} from '@axiom/polymarket';
import {newOrderKey,validId} from './ai-state.mjs';

const reject=message=>Object.assign(Error(message),{status:409});
const invalid=message=>Object.assign(Error(message),{status:400});
export async function preparePaperAction(input){
 const action=String(input.action||''), side=String(input.side||'');
 const marketId=String(input.marketId||'');
 const stake=Number(input.stake);
 if(!['BUY','CLOSE'].includes(action)||!['YES','NO'].includes(side)||!marketId||marketId.length>100)throw invalid('Invalid action, side or market');
 if(action==='BUY'&&(!Number.isFinite(stake)||stake<1||stake>10000||Math.abs(Math.round(stake*100)-stake*100)>1e-7))throw invalid('Invalid paper stake');
 const market=await loadMarket(marketId);
 if(!market)throw reject('Market not found');
 const riskResult=await query('SELECT rules FROM risk_settings WHERE account_id=1');
 const risk={...DEFAULT_RISK,...riskResult.rows[0]?.rules};
 const accountResult=await query('SELECT cash,emergency FROM accounts WHERE id=1');
 if(!accountResult.rows[0])throw reject('Paper account not initialized');
 let preview;
 if(action==='BUY'){
   const q=await liveQuote(marketId,side,stake);
   if(q.issue)throw reject(q.issue);
   if(q.book.askDepthUSD<risk.minBookDepthUSD)throw reject('Insufficient Ask depth');
   const [positions,buys,day]=await Promise.all([
     query('SELECT market_id AS "marketId",side,cost_basis::float8 AS "costBasis" FROM positions WHERE account_id=1'),
     query("SELECT count(*)::int AS cnt FROM paper_orders WHERE account_id=1 AND action='BUY' AND created_at>now()-interval '1 hour'"),
     query("SELECT coalesce(sum(realized_pnl),0)::float8 AS total FROM paper_orders WHERE account_id=1 AND action IN ('CLOSE','SETTLE') AND created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'")
   ]);
   const book={timestamp:Number(q.book.timestamp),bestBid:q.book.bestBid,bestAsk:q.book.bestAsk};
   const err=validateBuy({account:{cash:Number(accountResult.rows[0].cash),emergency:accountResult.rows[0].emergency},risk,market,book,side,stake,
     positions:positions.rows,buysLastHour:buys.rows[0].cnt,dailyRealized:day.rows[0].total,source:'MANUAL'});
   if(err)throw reject(err);
   preview={marketTitle:market.title,action,side,stake,quote:q.book,estimatedFill:q.preview,
     warning:'This is a non-binding quote. Approval will re-fetch the order book and re-check every risk rule.'};
 }else{
   const positions=await query('SELECT shares::float8,cost_basis::float8 FROM positions WHERE account_id=1 AND market_id=$1 AND side=$2',[marketId,side]);
   if(!positions.rows[0])throw reject('No open position to close');
   const book=await getBook(side==='YES'?market.yesTokenId:market.noTokenId);
   if(!Number.isFinite(book.timestamp)||Math.abs(Date.now()-book.timestamp)>risk.maxQuoteAgeSeconds*1000)throw reject('Stale Exit book');
   const fill=fillSell(book.bids,Number(positions.rows[0].shares));
   if(fill.shares<=0)throw reject('No executable Bid depth');
   preview={marketTitle:market.title,action,side,position:positions.rows[0],estimatedFill:fill,estimatedFee:feeAmount(fill.proceeds,risk),
     warning:'Close may be partial. Execution requires refreshed book and available bids.'};
 }
 const orderKey=newOrderKey();
 const inserted=await query("INSERT INTO ai_action_proposals(account_id,market_id,action,side,stake,preview,client_order_id,expires_at) VALUES(1,$1,$2,$3,$4,$5::jsonb,$6,now()+interval '120 seconds') RETURNING id,expires_at",
 [marketId,action,side,action==='BUY'?stake:null,JSON.stringify(preview),orderKey]);
 return {id:inserted.rows[0].id,expiresAt:inserted.rows[0].expires_at,preview,status:'PENDING',paperOnly:true};
}
export async function resolvePaperAction(id,decision){
 if(!validId(id)||!['APPROVE','REJECT'].includes(decision))throw invalid('Invalid approval');
 if(decision==='REJECT'){
  const r=await query("UPDATE ai_action_proposals SET status='REJECTED',updated_at=now() WHERE id=$1 AND account_id=1 AND status='PENDING' RETURNING id",[id]);
  if(!r.rows.length)throw reject('Proposal unavailable or already resolved');
  return {ok:true,status:'REJECTED'};
 }
 const r=await query("UPDATE ai_action_proposals SET status='EXECUTING',updated_at=now() WHERE id=$1 AND account_id=1 AND status='PENDING' AND expires_at>now() RETURNING *",[id]);
 const p=r.rows[0];if(!p)throw reject('Proposal expired, already executed or invalid');
 try{
  const result=p.action==='BUY'?
    await executePaperBuy({marketId:p.market_id,side:p.side,stake:Number(p.stake),source:'MANUAL',clientOrderId:p.client_order_id}):
    await executePaperClose({marketId:p.market_id,side:p.side,clientOrderId:p.client_order_id});
  await query("UPDATE ai_action_proposals SET status='EXECUTED',order_id=$2,updated_at=now() WHERE id=$1",[id,result.orderId]);
  return {ok:true,status:'EXECUTED',result};
 }catch(err){
  await query("UPDATE ai_action_proposals SET status='REJECTED',error=$2,updated_at=now() WHERE id=$1",[id,String(err.message).slice(0,500)]);
  throw err;
 }
}
export async function listProposals(){
 const r=await query("SELECT id,market_id,action,side,stake,status,preview,created_at,expires_at,order_id FROM ai_action_proposals WHERE account_id=1 ORDER BY created_at DESC LIMIT 40");
 return r.rows;
}
