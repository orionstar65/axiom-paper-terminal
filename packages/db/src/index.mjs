import pg from 'pg';
import {DEFAULT_RISK, INITIAL_CASH} from '@axiom/core';
const {Pool}=pg;
let pool;
export function database(){
  if(!process.env.DATABASE_URL)throw Error('DATABASE_URL is missing. Configure PostgreSQL and apply migrations.');
  if(!pool)pool=new Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:9000,idleTimeoutMillis:12000});
  return pool;
}
export const query=(sql,params=[])=>database().query(sql,params);
export async function transaction(fn){const client=await database().connect();try{await client.query('BEGIN');const result=await fn(client);await client.query('COMMIT');return result;}catch(err){await client.query('ROLLBACK');throw err;}finally{client.release();}}
export async function ensureAccount(){
  await query('INSERT INTO accounts(id,cash,initial_cash) VALUES(1,$1,$1) ON CONFLICT DO NOTHING',[INITIAL_CASH]);
  await query('INSERT INTO risk_settings(account_id,rules) VALUES(1,$1::jsonb) ON CONFLICT DO NOTHING',[JSON.stringify(DEFAULT_RISK)]);
}
export async function activity(client,kind,message,metadata={}){await client.query('INSERT INTO activity(account_id,kind,message,metadata) VALUES(1,$1,$2,$3::jsonb)',[kind,String(message).slice(0,1000),JSON.stringify(metadata)]);}
export function marketFromRow(r){return {id:r.id,conditionId:r.condition_id,title:r.title,slug:r.slug,description:r.description,category:r.category,endDate:new Date(r.end_date).toISOString(),yesTokenId:r.yes_token_id,noTokenId:r.no_token_id,indicativeYes:r.indicative_yes==null?null:Number(r.indicative_yes),volume24h:Number(r.volume_24h),liquidity:Number(r.liquidity),active:r.active,closed:r.closed,lastSeenAt:new Date(r.last_seen_at).toISOString()};}
export async function saveMarkets(markets){
  if(!markets.length)return;
  const payload=markets.map(m=>({id:m.id,condition_id:m.conditionId,title:m.title,slug:m.slug,description:m.description,category:m.category,
    end_date:m.endDate,yes_token_id:m.yesTokenId,no_token_id:m.noTokenId,indicative_yes:m.indicativeYes,
    volume_24h:m.volume24h,liquidity:m.liquidity,active:m.active,closed:m.closed}));
  await transaction(async client=>{
    await client.query(`INSERT INTO markets(id,condition_id,title,slug,description,category,end_date,yes_token_id,no_token_id,indicative_yes,volume_24h,liquidity,active,closed,last_seen_at,updated_at)
      SELECT id,condition_id,title,slug,description,category,end_date,yes_token_id,no_token_id,indicative_yes,volume_24h,liquidity,active,closed,now(),now()
      FROM jsonb_to_recordset($1::jsonb) AS x(id text,condition_id text,title text,slug text,description text,category text,end_date timestamptz,yes_token_id text,no_token_id text,indicative_yes numeric,volume_24h numeric,liquidity numeric,active boolean,closed boolean)
      ON CONFLICT(id) DO UPDATE SET condition_id=EXCLUDED.condition_id,title=EXCLUDED.title,slug=EXCLUDED.slug,description=EXCLUDED.description,category=EXCLUDED.category,end_date=EXCLUDED.end_date,yes_token_id=EXCLUDED.yes_token_id,no_token_id=EXCLUDED.no_token_id,indicative_yes=EXCLUDED.indicative_yes,volume_24h=EXCLUDED.volume_24h,liquidity=EXCLUDED.liquidity,active=EXCLUDED.active,closed=EXCLUDED.closed,last_seen_at=now(),updated_at=now()`,[JSON.stringify(payload)]);
    await activity(client,'market','Refreshed '+markets.length+' real Polymarket listings');
  });
}
export async function loadMarket(id,executor=database()){
  const {rows}=await executor.query('SELECT * FROM markets WHERE id=$1',[String(id)]);
  return rows[0]?marketFromRow(rows[0]):null;
}
export async function saveQuote(marketId,side,book){
  await query(`INSERT INTO quotes(token_id,market_id,side,best_bid,best_ask,bid_depth_usd,ask_depth_usd,book_hash,book_timestamp,fetched_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now())
    ON CONFLICT(market_id,side) DO UPDATE SET token_id=EXCLUDED.token_id,best_bid=EXCLUDED.best_bid,best_ask=EXCLUDED.best_ask,bid_depth_usd=EXCLUDED.bid_depth_usd,ask_depth_usd=EXCLUDED.ask_depth_usd,book_hash=EXCLUDED.book_hash,book_timestamp=EXCLUDED.book_timestamp,fetched_at=now()`,
    [book.tokenId,marketId,side,Number.isFinite(book.bestBid)?book.bestBid:null,Number.isFinite(book.bestAsk)?book.bestAsk:null,book.bidDepthUSD,book.askDepthUSD,book.hash,Number.isFinite(book.timestamp)?new Date(book.timestamp):null]);
  if(Number.isFinite(book.timestamp)){
    try{
      await query("INSERT INTO market_book_history(market_id,side,best_bid,best_ask,bid_depth_usd,ask_depth_usd,book_timestamp,book_hash,volume24h,liquidity) SELECT $1,$2,$3,$4,$5,$6,$7,$8,m.volume_24h,m.liquidity FROM markets m WHERE m.id=$1 ON CONFLICT DO NOTHING",
        [marketId,side,Number.isFinite(book.bestBid)?book.bestBid:null,Number.isFinite(book.bestAsk)?book.bestAsk:null,book.bidDepthUSD,book.askDepthUSD,new Date(book.timestamp),book.hash||'']);
    }catch(err){console.warn('Market history capture failed',err.message)}
  }
}
export async function listMarkets({search='',category='All',offset=0,limit=40}={}){
  const safeOffset=Math.max(0,Math.min(10000,Math.trunc(offset)||0));const safeLimit=Math.max(1,Math.min(80,Math.trunc(limit)||40));
  const {rows}=await query(`SELECT m.*, (f.fair_yes)::float8 AS fair_yes, f.rationale, (w.market_id IS NOT NULL) AS watched,
       (qy.best_bid)::float8 AS yes_bid, (qy.best_ask)::float8 AS yes_ask, qy.book_timestamp AS yes_book_time
     FROM markets m LEFT JOIN forecasts f ON f.market_id=m.id AND f.account_id=1
     LEFT JOIN watchlist w ON w.market_id=m.id AND w.account_id=1
     LEFT JOIN quotes qy ON qy.market_id=m.id AND qy.side='YES'
     WHERE m.active=true AND m.closed=false AND m.title ILIKE $1
       AND ($2='All' OR m.category=$2 OR ($2='Watchlist' AND w.market_id IS NOT NULL))
     ORDER BY m.volume_24h DESC,m.id DESC LIMIT $3 OFFSET $4`,['%'+String(search).slice(0,80).replaceAll('%','\\%').replaceAll('_','\\_')+'%',category,safeLimit,safeOffset]);
  return rows.map(r=>({...marketFromRow(r),fairYes:r.fair_yes??null,rationale:r.rationale??'',watched:r.watched,yesBid:r.yes_bid??null,yesAsk:r.yes_ask??null,yesBookTime:r.yes_book_time?new Date(r.yes_book_time).toISOString():null}));
}
