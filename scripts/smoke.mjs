/** Non-mutating smoke test; requires a running web server and AXIOM_PASSWORD. */
const base=process.env.AXIOM_BASE_URL||'http://127.0.0.1:3000';
const pass=process.env.AXIOM_PASSWORD;
if(!pass){console.error('AXIOM_PASSWORD missing');process.exit(1)}
let failure=false;
async function check(label,url,options,expected=200){const res=await fetch(base+url,options);const out=await res.json();if(res.status!==expected){failure=true;console.error('FAIL',label,res.status,out)}else console.log('OK',label,res.status);return {res,out}}
try{
 await check('public health','/api/health');
 await check('dashboard private','/api/dashboard',undefined,401);
 const {res}=await check('login','/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:pass})});
 const cookie=res.headers.get('set-cookie')?.split(';')[0];if(!cookie)throw Error('Missing session cookie');
 await check('account dashboard','/api/dashboard',{headers:{Cookie:cookie}});
 await check('market scanner','/api/markets?category=All',{headers:{Cookie:cookie}});
 await check('current login','/api/auth/me',{headers:{Cookie:cookie}});
 if(failure)process.exitCode=1;
}catch(err){console.error('Smoke test failed:',err.message);process.exitCode=1}
