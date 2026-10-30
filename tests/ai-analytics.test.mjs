import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseReport,reportNames} from '../apps/web/lib/ai-analytics.mjs';
import {validEngineUrl} from '../apps/web/lib/ai-state.mjs';
test('Analytics is restricted to reviewed reports',()=>{
 assert.equal(reportNames.length,6);
 assert.equal(chooseReport('Show my daily P&L'),'daily_pnl');
 assert.equal(chooseReport('Which category loses most'),'pnl_by_category');
 assert.equal(chooseReport('Show my open positions'),'open_positions');
});
test('AI URL is restricted to private LAN endpoints',()=>{
 assert.equal(validEngineUrl('http://192.168.1.20:8765'),'http://192.168.1.20:8765');
 assert.throws(()=>validEngineUrl('https://public.example.com'));
 assert.throws(()=>validEngineUrl('http://169.254.1.2:8765'));
 assert.throws(()=>validEngineUrl('http://192.168.1.20:8765/secret'));
});
