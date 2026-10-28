/** Optional local/Docker worker. For Vercel use its authenticated cron route instead. */
const base=process.env.AXIOM_BASE_URL||'http://127.0.0.1:3000';
const secret=process.env.CRON_SECRET;
const interval=Math.max(60000,Number(process.env.SCAN_INTERVAL_MS||300000));
if(!secret||secret.length<24){console.error('Set a strong CRON_SECRET');process.exit(1)}
async function scan(){try{const r=await fetch(base.replace(/\/$/,'')+'/api/cron/scan',{headers:{Authorization:'Bearer '+secret},signal:AbortSignal.timeout(50000)});
 console.log(new Date().toISOString(),'scan',r.status,(await r.text()).slice(0,500));
}catch(e){console.error(new Date().toISOString(),'worker error',e.message)}}
console.log('Axiom paper worker running, interval',interval,'ms');
await scan();setInterval(scan,interval);
