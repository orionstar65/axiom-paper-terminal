import {spawnSync} from 'node:child_process';
import {readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
const scan=dir=>{for(const f of readdirSync(dir)){const file=join(dir,f);if(statSync(file).isDirectory())scan(file);else if(/\.(mjs|js|jsx)$/.test(f)){
 if(f.endsWith('.jsx'))continue;const r=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});if(r.status!==0){console.error('FAIL',file,r.stderr);process.exitCode=1}else console.log('OK',file);
}}};
['packages','scripts','apps/web'].forEach(scan);
