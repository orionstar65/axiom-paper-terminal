/** Optional DB-backed integration check: node --env-file=apps/web/.env.local --test packages/db/src/schema.test.mjs */
import {test} from 'node:test';import assert from 'node:assert/strict';
import {ensureAccount,query,transaction,database} from './index.mjs';
if(!process.env.DATABASE_URL)test('DB tests skipped: set DATABASE_URL and apply migrations', {skip:true},()=>{});
else test('transactional paper account exists and rollback is atomic',async()=>{
  await ensureAccount();const before=await query('SELECT cash FROM accounts WHERE id=1');
  await assert.rejects(transaction(async client=>{await client.query('UPDATE accounts SET cash=cash-1 WHERE id=1');throw Error('rollback probe')}),/rollback probe/);
  const after=await query('SELECT cash FROM accounts WHERE id=1');assert.equal(String(before.rows[0].cash),String(after.rows[0].cash));await database().end();
});
