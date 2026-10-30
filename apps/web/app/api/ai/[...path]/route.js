import {authenticate} from '../../../../lib/auth.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function base(){
  const raw=process.env.AI_ENGINE_URL||'';
  if(!raw)throw Error('AI_ENGINE_URL not configured');
  const u=new URL(raw),parts=u.hostname.split('.').map(Number);
  const privateIP=parts.length===4&&parts.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&
    (parts[0]===10||parts[0]===127||(parts[0]===192&&parts[1]===168)||(parts[0]===172&&parts[1]>=16&&parts[1]<=31));
  if(u.protocol!=='http:'||(!privateIP&&u.hostname!=='localhost')||u.username||u.password||u.search||u.hash||u.pathname!=='/')
    throw Error('AI_ENGINE_URL must be a private LAN HTTP endpoint');
  return u.origin;
}
async function handler(req){
  if(!authenticate(req))return reply({error:'Login required'},401);
  const route=new URL(req.url).pathname.slice('/api/ai/'.length);
  if(req.method==='POST'){
    const origin=req.headers.get('origin');
    if(origin){
      const host=(req.headers.get('x-forwarded-host')||req.headers.get('host')||'').split(',')[0].trim();
      try{if(!host||new URL(origin).host!==host)return reply({error:'Cross-origin request blocked'},403)}
      catch{return reply({error:'Invalid Origin'},403)}
    }
  }
  if(req.method==='GET'&&route==='config'){
    let url='Not configured';try{url=base()}catch{}
    return reply({provider:'ollama',engineUrl:url,mode:'PAPER_ONLY'});
  }
  const path=route==='models'&&req.method==='GET'?'/v1/models':route==='capabilities'&&req.method==='GET'?'/v1/capabilities':route==='chat'&&req.method==='POST'?'/v1/chat/stream':null;
  if(!path)return reply({error:'Not found'},404);
  const token=process.env.AI_SHARED_TOKEN||'';
  if(token.length<24)return reply({error:'AI_SHARED_TOKEN not configured'},503);
  let payload;
  if(req.method==='POST'){
    let source='';try{source=await req.text()}catch{return reply({error:'Invalid request'},400)}
    if(source.length>100000)return reply({error:'Chat request too large'},413);
    try{payload=JSON.parse(source)}catch{return reply({error:'Invalid JSON'},400)}
    if(typeof payload?.model!=='string'||!/^[A-Za-z0-9_./:-]{1,128}$/.test(payload.model)||
      !Array.isArray(payload.messages)||payload.messages.length<1||payload.messages.length>24||
      payload.messages.some(m=>!['user','assistant'].includes(m?.role)||typeof m?.content!=='string'||m.content.length<1||m.content.length>8000)||
      (payload.context!==undefined&&(typeof payload.context!=='string'||payload.context.length>4000)))
      return reply({error:'Invalid chat payload'},400);
    payload={model:payload.model,messages:payload.messages,context:payload.context||''};
  }
  let url;try{url=base()+path}catch(e){return reply({error:e.message},503)}
  try{
    const response=await fetch(url,{method:req.method,redirect:'error',cache:'no-store',
      headers:{Authorization:'Bearer '+token,...(payload?{'Content-Type':'application/json'}:{})},
      body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(req.method==='POST'?120000:12000)});
    if(!response.ok)return reply({error:'AI Engine returned '+response.status},502);
    if(req.method==='POST')return new Response(response.body,{status:200,headers:{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'}});
    return reply(await response.json());
  }catch{return reply({error:'AI Engine unavailable on LAN'},502)}
}
export {handler as GET,handler as POST};
