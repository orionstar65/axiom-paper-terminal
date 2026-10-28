import {createHmac,createHash,timingSafeEqual,randomBytes} from 'node:crypto';
import {query} from '@axiom/db';
const COOKIE='axiom_session';
export const sessionCookie=()=>COOKIE;
function secret(){const v=process.env.SESSION_SECRET;if(!v||v.length<32)throw Error('SESSION_SECRET must be at least 32 characters');return v;}
function passwordEnv(){const v=process.env.AXIOM_PASSWORD;if(!v||v.length<12)throw Error('AXIOM_PASSWORD must be at least 12 characters');return v;}
const sign=data=>createHmac('sha256',secret()).update(data).digest('hex');
function constantEqual(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y);}
export function verifyPassword(candidate){return typeof candidate==='string'&&constantEqual(candidate,passwordEnv());}
export function issueSession(){const payload=Buffer.from(JSON.stringify({exp:Date.now()+86400000,nonce:randomBytes(12).toString('hex')})).toString('base64url');return payload+'.'+sign(payload);}
export function authenticate(req){try{
  const token=req.cookies.get(COOKIE)?.value||'';const [payload,signature]=token.split('.');
  if(!payload||!signature||!constantEqual(signature,sign(payload)))return false;
  const data=JSON.parse(Buffer.from(payload,'base64url').toString());return Number.isFinite(data.exp)&&data.exp>Date.now()&&data.exp<Date.now()+86400000+10000;
}catch{return false}}
function ipHash(req){const raw=String(req.headers.get('x-forwarded-for')||req.headers.get('x-real-ip')||'unknown').split(',')[0].trim().slice(0,120);return createHash('sha256').update(secret()+':'+raw).digest('hex');}
export async function tooManyLoginFailures(req){const r=await query("SELECT count(*)::int AS count FROM login_failures WHERE ip_hash=$1 AND created_at>now()-interval '15 minutes'",[ipHash(req)]);return r.rows[0].count>=8;}
export async function recordFailedLogin(req){await query('INSERT INTO login_failures(ip_hash) VALUES($1)',[ipHash(req)]);await query("DELETE FROM login_failures WHERE created_at<now()-interval '2 days'");}
