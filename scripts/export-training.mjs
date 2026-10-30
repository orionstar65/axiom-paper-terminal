/** Export verified, point-in-time binary research examples as a small CSV.
 * No model fitting occurs here. Requires migrated PostgreSQL and enough resolved markets.
 * IMPORTANT: scheduled end_date is only a proxy for actual resolution time; use with caution.
 */
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {query,database} from '@axiom/db';

const out=process.argv[2];
if(!out){console.error('Usage: npm run ai:export-training -- /path/to/data.csv');process.exit(2)}
const sql=[
"WITH candidate AS (",
" SELECT DISTINCT ON(h.market_id) h.market_id,h.fetched_at,m.end_date,l.resolved_yes,",
" (h.best_bid+h.best_ask)/2 AS yes_mid,(h.best_ask-h.best_bid) AS spread,",
" h.volume24h,h.liquidity,h.bid_depth_usd AS bid_depth,h.ask_depth_usd AS ask_depth",
" FROM market_book_history h",
" JOIN markets m ON m.id=h.market_id",
" JOIN ai_event_labels l ON l.market_id=h.market_id",
" WHERE h.side='YES' AND h.best_bid>0 AND h.best_ask<1",
" AND h.best_ask>h.best_bid AND h.fetched_at<m.end_date-interval '24 hours'",
" AND h.volume24h IS NOT NULL AND h.liquidity IS NOT NULL",
" ORDER BY h.market_id,h.fetched_at DESC",
")",
"SELECT market_id,fetched_at AS observed_at,end_date AS resolved_at,",
"CASE WHEN resolved_yes THEN 1 ELSE 0 END AS resolved_yes,",
"yes_mid::float8,spread::float8,volume24h::float8,liquidity::float8,",
"EXTRACT(EPOCH FROM (end_date-fetched_at))/3600 AS hours_to_close,",
"bid_depth::float8,ask_depth::float8 FROM candidate ORDER BY resolved_at"
].join('\n');
const columns=['market_id','observed_at','resolved_at','resolved_yes','yes_mid','spread','volume24h','liquidity','hours_to_close','bid_depth','ask_depth'];
const cell=x=>'"'+String(x??'').replaceAll('"','""')+'"';
try{
 const result=await query(sql);
 const contents=[columns.join(','),...result.rows.map(r=>columns.map(x=>cell(r[x] instanceof Date?r[x].toISOString():r[x])).join(','))].join('\n')+'\n';
 await writeFile(resolve(out),contents,{encoding:'utf8',mode:0o600});
 console.log('Exported '+result.rows.length+' uniquely labeled event examples to '+resolve(out));
 console.log('Research warning: scheduled market end_date is not necessarily the actual resolution date.');
 console.log('Training rejects fewer than 90 independently labeled events. Do not use output to auto-trade.');
}catch(err){console.error(err.message);process.exitCode=1}
finally{await database().end()}
