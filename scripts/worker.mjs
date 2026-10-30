/** LAN worker for paper-bot scans and independent read-only research collection. */
const base=process.env.AXIOM_BASE_URL||'http://127.0.0.1:3000';
const secret=process.env.CRON_SECRET;
const interval=Math.max(60000,Number(process.env.SCAN_INTERVAL_MS||300000));
if(!secret||secret.length<24){console.error('Set a strong CRON_SECRET');process.exit(1)}
async function task(route){
 try{
  const response=await fetch(base.replace(/\/$/,'')+'/api/cron/'+route,{
   headers:{Authorization:'Bearer '+secret},signal:AbortSignal.timeout(55000)});
  console.log(new Date().toISOString(),route,response.status,(await response.text()).slice(0,500));
 }catch(err){console.error(new Date().toISOString(),route,'worker error',err.message)}
}
let running=false;
async function cycle(){
 if(running)return;
 running=true;
 try{await task('research');await task('scan')}
 finally{running=false}
}
console.log('Axiom LAN worker; research monitoring and Paper Trading scan interval',interval,'ms');
await cycle();
setInterval(cycle,interval);
