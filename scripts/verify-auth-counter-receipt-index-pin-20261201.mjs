// Only the receipt-index audit delta. No network, credentials, DB or deployment.
import assert from 'node:assert/strict';
import {concurrentCounterBatch,validateConcurrentReceipt} from './lib/auth-counter-concurrent-migration-20261201.mjs';
import {createCounterIndex,createCounterTable} from './lib/auth-counter-layout-migration-20261201.mjs';
const variant='CREATE INDEX idx_api_rate_limits_updated_at\n  ON api_rate_limits  ( updated_at )';
assert.notEqual(variant,createCounterIndex);
for(const direction of ['forward','rollback']){
 const sourceWithout=direction==='rollback';
 const step=Object.freeze({stepId:'11111111-2222-4333-8444-555555555555',attemptId:'fixture-index-pin',direction,
  expectedTableSql:createCounterTable('api_rate_limits',sourceWithout),expectedIndexSql:variant});
 // Use actual existing batch builder to establish that this formatting is approved,
 // and verify the exact source SQL pin is retained in the schema guard.
 const batch=concurrentCounterBatch(step);
 assert.ok(batch.some(q=>q.params.includes(variant)));
 assert.ok(batch.some(q=>q.sql===createCounterIndex));
 const base={step_id:step.stepId,attempt_id:step.attemptId,direction};
 const cancelled={...base,status:'cancelled',tableSql:step.expectedTableSql,indexSql:variant};
 assert.equal(validateConcurrentReceipt(cancelled,step).status,'cancelled');
 assert.throws(()=>validateConcurrentReceipt({...cancelled,indexSql:createCounterIndex},step),/RECEIPT_INDEX_DRIFT/);
 assert.throws(()=>validateConcurrentReceipt({...cancelled,indexSql:'CREATE INDEX changed ON api_rate_limits(count)'},step),/RECEIPT_INDEX_DRIFT/);
 const {expectedIndexSql:unused,...missing}=step;
 assert.throws(()=>validateConcurrentReceipt(cancelled,missing),/RECEIPT_SOURCE_INDEX_PIN_REQUIRED/);
 assert.throws(()=>validateConcurrentReceipt(cancelled,{...step,expectedIndexSql:''}),/RECEIPT_SOURCE_INDEX_PIN_REQUIRED/);
 const committed={...base,status:'committed',tableSql:createCounterTable('api_rate_limits',!sourceWithout),indexSql:createCounterIndex};
 assert.equal(validateConcurrentReceipt(committed,step).status,'committed');
 assert.throws(()=>validateConcurrentReceipt({...committed,indexSql:variant},step),/RECEIPT_INDEX_DRIFT/);
 assert.throws(()=>validateConcurrentReceipt({...cancelled,tableSql:committed.tableSql},step),/RECEIPT_LAYOUT_DRIFT/);
}
console.log('CANCELLED_EXACT_APPROVED_SOURCE_INDEX=PASS; COMMITTED_GENERATED_INDEX=PASS; FORWARD_ROLLBACK=PASS; MISSING_PIN_AND_DRIFT_REJECTED=PASS; OFFLINE_ONLY=1; LIVE_WRITES=0; DEPLOY=0');
