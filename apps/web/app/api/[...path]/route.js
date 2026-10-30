import {NextResponse} from 'next/server';
import {authenticate,verifyPassword,issueSession,sessionCookie,recordFailedLogin,tooManyLoginFailures} from '../../../lib/auth.mjs';
import {ensureAccount,query} from '@axiom/db';
import {dashboard,marketsView,syncMarkets,liveQuote,executePaperBuy,executePaperClose,settleVerifiedMarket,saveForecast,removeForecast,setWatchlist,setRisk,setBotEnabled,setEmergency,scanBot,snapshotResearchMarkets,verifyResearchOutcomes,monitorPaperPositions} from '@axiom/engine';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const json=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function numberParam(value){if(value===null||value===undefined||value==='')return NaN;return Number(value)}
function pathOf(request){return new URL(request.url).pathname.replace(/^\/api\/?/,'');}
async function input(req){try{const text=await req.text();if(text.length>12000)throw Error('Payload exceeds 12KB');return text?JSON.parse(text):{};}catch(e){throw Object.assign(new Error('Invalid or oversized JSON payload'),{status:400})}}
function checkOrigin(req){
  const origin=req.headers.get('origin');
  if(!origin)return;
  const host=(req.headers.get('x-forwarded-host')||req.headers.get('host')||'').split(',')[0].trim();
  let originHost='';
  try{originHost=new URL(origin).host;}catch{throw Object.assign(new Error('Cross-origin mutation blocked'),{status:403});}
  if(!host||originHost!==host)throw Object.assign(new Error('Cross-origin mutation blocked'),{status:403});
}
const csvCell=x=>'"'+String(x??'').replaceAll('"','""')+'"';
async function exportCSV(resource){
  const columns=resource==='orders'?[['created_at','Timestamp'],['action','Action'],['market_id','Market'],['side','Side'],['source','Source'],['requested_amount','Requested USD'],['filled_notional','Filled USD'],['shares','Shares'],['avg_price','Price'],['fee','Fee USD'],['realized_pnl','Realized P&L'],['partial','Partial']]:[['created_at','Timestamp'],['kind','Type'],['message','Message'],['metadata','Metadata']];
  const result=await query(resource==='orders'?'SELECT * FROM paper_orders WHERE account_id=1 ORDER BY created_at DESC LIMIT 10000':'SELECT * FROM activity WHERE account_id=1 ORDER BY id DESC LIMIT 10000');
  const body=[columns.map(x=>csvCell(x[1])).join(','),...result.rows.map(r=>columns.map(([key])=>csvCell(r[key] instanceof Date?r[key].toISOString():typeof r[key]==='object'?JSON.stringify(r[key]):r[key])).join(','))].join('\r\n');
  return new Response(body,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="axiom-${resource}.csv"`,'Cache-Control':'no-store'}});
}
async function handler(req){
  try{
    const route=pathOf(req),method=req.method,url=new URL(req.url);
    if(method!=='GET')checkOrigin(req);
    if(route==='health'&&method==='GET')return json({status:'ok',mode:'PAPER_ONLY',realMoneyTrading:false});
    if(route==='cron/research'&&method==='GET'){
      const secret=process.env.CRON_SECRET;
      if(!secret||secret.length<24||req.headers.get('authorization')!=='Bearer '+secret)
        return json({error:'Unauthorized research request'},401);
      const snapshot=await snapshotResearchMarkets();
      const outcome=await verifyResearchOutcomes();
      const monitoring=await monitorPaperPositions();
      return json({ok:true,snapshot,outcome,monitoring});
    }
    if(route==='cron/scan'&&method==='GET'){
      const secret=process.env.CRON_SECRET;
      if(!secret||secret.length<24||req.headers.get('authorization')!==`Bearer ${secret}`)return json({error:'Unauthorized cron request'},401);
      return json(await scanBot());
    }
    if(route==='auth/login'&&method==='POST'){
      const body=await input(req);
      if(await tooManyLoginFailures(req))return json({error:'Too many login attempts. Try again later.'},429);
      if(!verifyPassword(body.password)){
        await recordFailedLogin(req);return json({error:'Incorrect password'},401);
      }
      const res=json({ok:true});res.cookies.set(sessionCookie(),issueSession(),{httpOnly:true,secure:process.env.NODE_ENV==='production'&&process.env.AXIOM_SECURE_COOKIES!=='false',sameSite:'strict',path:'/',maxAge:60*60*24});return res;
    }
    if(route==='auth/me'&&method==='GET')return json({authenticated:authenticate(req)});
    if(route==='auth/logout'&&method==='POST'){const res=json({ok:true});res.cookies.set(sessionCookie(),'',{path:'/',maxAge:0});return res;}
    if(!authenticate(req))return json({error:'Login required'},401);
    await ensureAccount();
    if(route==='dashboard'&&method==='GET')return json(await dashboard());
    if(route==='markets'&&method==='GET')return json(await marketsView({search:url.searchParams.get('search')||'',category:url.searchParams.get('category')||'All',offset:numberParam(url.searchParams.get('offset'))||0,limit:40}));
    if(route==='markets/sync'&&method==='POST')return json(await syncMarkets());
    if(route==='quote'&&method==='GET')return json(await liveQuote(url.searchParams.get('marketId'),url.searchParams.get('side'),numberParam(url.searchParams.get('stake'))));
    if(route==='forecasts'&&method==='PUT'){const b=await input(req);return json(await saveForecast(String(b.marketId||''),Number(b.fairYes),String(b.rationale||'')));}
    if(route==='forecasts'&&method==='DELETE'){const b=await input(req);return json(await removeForecast(String(b.marketId||'')));}
    if(route==='watchlist'&&method==='PUT'){const b=await input(req);return json(await setWatchlist(String(b.marketId||''),b.watch===true));}
    if(route==='orders'&&method==='POST'){
      const b=await input(req),id=String(b.marketId||''),side=String(b.side||'');
      const key=req.headers.get('idempotency-key')||null;
      if(key&&(!/^[a-zA-Z0-9_-]{8,100}$/.test(key)))return json({error:'Invalid idempotency key'},400);
      if(b.action==='BUY')return json(await executePaperBuy({marketId:id,side,stake:Number(b.stake),clientOrderId:key}));
      if(b.action==='CLOSE')return json(await executePaperClose({marketId:id,side,clientOrderId:key}));
      if(b.action==='SETTLE')return json(await settleVerifiedMarket(id));
      return json({error:'Unknown paper order action'},400);
    }
    if(route==='risk'&&method==='PUT'){const b=await input(req);return json(await setRisk(b.settings||{}));}
    if(route==='bot'&&method==='PUT'){const b=await input(req);return json(await setBotEnabled(b.enabled===true));}
    if(route==='bot/scan'&&method==='POST')return json(await scanBot());
    if(route==='emergency'&&method==='PUT'){const b=await input(req);return json(await setEmergency(b.rearm===true,b.confirmation||''));}
    if(route==='export/orders'&&method==='GET')return exportCSV('orders');
    if(route==='export/activity'&&method==='GET')return exportCSV('activity');
    return json({error:'Not found'},404);
  }catch(err){
    const status=Number.isInteger(err.status)?err.status:500;
    if(status===500)console.error('AXIOM API',err);
    return json({error:status===500?'Server error. Check logs and database configuration.':err.message},status);
  }
}
export {handler as GET,handler as POST,handler as PUT,handler as DELETE};
