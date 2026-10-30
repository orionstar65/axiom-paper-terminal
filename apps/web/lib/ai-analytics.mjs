import {query,ensureAccount} from '@axiom/db';
// Only reviewed SQL templates execute; no arbitrary SQL from user or model.
const REPORTS={
 overview:{description:'Current paper balances and exposure',
 sql:"SELECT a.cash::float8,a.initial_cash::float8,a.realized_pnl::float8,a.bot_enabled,a.emergency,(SELECT count(*)::int FROM positions WHERE account_id=1) AS positions,(SELECT coalesce(sum(cost_basis),0)::float8 FROM positions WHERE account_id=1) AS open_exposure FROM accounts a WHERE a.id=1"},
 pnl_by_category:{description:'Realized P&L by category (90 days)',
 sql:"SELECT m.category,count(*)::int AS closes,sum(o.realized_pnl)::float8 AS realized_pnl,sum(o.fee)::float8 AS fees FROM paper_orders o JOIN markets m ON m.id=o.market_id WHERE o.account_id=1 AND o.action IN ('CLOSE','SETTLE') AND o.created_at>=now()-interval '90 days' GROUP BY m.category ORDER BY realized_pnl ASC"},
 recent_orders:{description:'Recent paper trades (90 days, maximum 40)',
 sql:"SELECT o.created_at,o.action,o.side,m.title,m.category,o.filled_notional::float8 AS notional,o.fee::float8,o.realized_pnl::float8 FROM paper_orders o JOIN markets m ON m.id=o.market_id WHERE o.account_id=1 AND o.created_at>=now()-interval '90 days' ORDER BY o.created_at DESC LIMIT 40"},
 open_positions:{description:'Open positions with latest cached mark timestamps',
 sql:"SELECT m.title,m.category,p.side,p.shares::float8,p.cost_basis::float8,p.opened_at,q.best_bid::float8,q.book_timestamp FROM positions p JOIN markets m ON m.id=p.market_id LEFT JOIN quotes q ON q.market_id=p.market_id AND q.side=p.side WHERE p.account_id=1 ORDER BY p.opened_at DESC LIMIT 40"},
 daily_pnl:{description:'Realized P&L per UTC day (30 days)',
 sql:"SELECT date_trunc('day',o.created_at) AS utc_day,sum(o.realized_pnl)::float8 AS realized_pnl,count(*)::int AS closing_orders FROM paper_orders o WHERE o.account_id=1 AND o.action IN ('CLOSE','SETTLE') AND o.created_at>=now()-interval '30 days' GROUP BY 1 ORDER BY 1"},
 risk:{description:'Risk limits and bot status',
 sql:"SELECT a.bot_enabled,a.emergency,a.last_scan_at,r.rules FROM accounts a JOIN risk_settings r ON r.account_id=a.id WHERE a.id=1"}
};
export const reportNames=Object.keys(REPORTS);
export function chooseReport(question){
 const q=String(question).toLowerCase();
 if(/categor|sector|group.*(loss|pnl)|which.*(loss|profit)/.test(q))return 'pnl_by_category';
 if(/daily|day by day|30 day|each day/.test(q))return 'daily_pnl';
 if(/risk|limit|stop|bot state/.test(q))return 'risk';
 if(/position|holding|exposure/.test(q))return 'open_positions';
 if(/order|trade history|recent trades|fees/.test(q))return 'recent_orders';
 return 'overview';
}
export async function runReport(report){
 if(!Object.hasOwn(REPORTS,report))throw Object.assign(Error('Unknown report'),{status:400});
 await ensureAccount();
 const entry=REPORTS[report];
 const r=await query(entry.sql);
 return {report,description:entry.description,sql:entry.sql,rows:r.rows,asOf:new Date().toISOString(),
 note:'Paper Trading only. Book marks may be stale and unrealized P&L is not included in realized results. UTC date boundaries.'};
}
