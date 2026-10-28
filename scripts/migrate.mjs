import {readFile} from 'node:fs/promises';
import {readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import pg from 'pg';
if(!process.env.DATABASE_URL){console.error('DATABASE_URL missing');process.exit(1)}
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:2});
try{const root=resolve('packages/db/migrations');for(const filename of (await readdir(root)).filter(f=>f.endsWith('.sql')).sort()){
 const sql=await readFile(resolve(root,filename),'utf8');await pool.query(sql);console.log('Applied:',filename);
}console.log('Migrations completed.');}catch(err){console.error('Migration failed:',err.message);process.exitCode=1;}finally{await pool.end()}
