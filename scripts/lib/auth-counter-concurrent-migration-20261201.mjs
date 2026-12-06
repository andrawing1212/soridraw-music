// Candidate only: no remote endpoint, credentials, launcher or activation.
// Reuse the audited atomic copy. Compatible ordinary DML may run before or
// after the batch; an exclusive ADMIN/DDL fence is still required.
// One extra small receipt table per DB, no per-user reads/writes or polling.
import assert from 'node:assert/strict';
import {migrationBatch,createCounterIndex} from './auth-counter-layout-migration-20261201.mjs';
import {actualLayout,LIMITS} from './auth-counter-rollout-admission-20261201.mjs';
export const RECEIPTS='soridraw_counter_transition_20261201';
const GUARD='api_rate_limits_w2_guard_20261201';
export const RECEIPT_SCHEMA="CREATE TABLE "+RECEIPTS+" (step_id TEXT NOT NULL PRIMARY KEY, attempt_id TEXT NOT NULL, direction TEXT NOT NULL CHECK(direction IN ('forward','rollback')), status TEXT NOT NULL CHECK(status IN ('committed','cancelled'))) WITHOUT ROWID";
const stmt=(sql,...params)=>({sql,params});
const create=()=>stmt(RECEIPT_SCHEMA.replace('CREATE TABLE ','CREATE TABLE IF NOT EXISTS '));
const schemaGuard=()=>stmt("INSERT INTO "+GUARD+"(ok) SELECT CASE WHEN (SELECT sql FROM sqlite_schema WHERE type='table' AND name=?)=? AND NOT EXISTS (SELECT 1 FROM sqlite_schema WHERE name<>? AND (tbl_name=? OR instr(lower(coalesce(sql,'')),?)>0)) THEN 1 ELSE 0 END",RECEIPTS,RECEIPT_SCHEMA,RECEIPTS,RECEIPTS,RECEIPTS);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function identity({stepId,attemptId,direction}){
 assert.ok(typeof stepId==='string'&&uuid.test(stepId)&&typeof attemptId==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(attemptId)&&['forward','rollback'].includes(direction),'TRANSITION_IDENTITY');
 return [stepId,attemptId,direction];
}
const read=stepId=>stmt("SELECT step_id,attempt_id,direction,status,(SELECT sql FROM sqlite_schema WHERE type='table' AND name='api_rate_limits') AS tableSql,(SELECT sql FROM sqlite_schema WHERE type='index' AND name='idx_api_rate_limits_updated_at' AND tbl_name='api_rate_limits') AS indexSql FROM "+RECEIPTS+" WHERE step_id=?",stepId);
// Call only after the existing external admission (budget, compatible
// accessors, DDL exclusivity, growth reserve, etc.) is independently proven.
// The immutable step identity must be saved to the remote journal BEFORE
// dispatch. Never retry an uncertain migration with a different step ID.
export function concurrentCounterBatch({stepId,attemptId,direction,expectedTableSql,expectedIndexSql}){
 const ids=identity({stepId,attemptId,direction});
 const forward=direction==='forward';
 const batch=migrationBatch({from:forward?'rowid':'without-rowid',expectedTableSql,expectedIndexSql,maxRows:forward?LIMITS.forwardRows:LIMITS.reverseRows});
 const i=batch.findIndex(q=>q.sql.startsWith('CREATE TABLE api_rate_limits_w2_stage_20261201'));
 assert.equal(i,3,'ATOMIC_BATCH_SHAPE_DRIFT');
 const width=stmt("INSERT INTO "+GUARD+"(ok) SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM api_rate_limits WHERE length(CAST(scope AS BLOB))+length(CAST(subject AS BLOB))+length(CAST(action AS BLOB)) > ?) THEN 1 ELSE 0 END",LIMITS.keyBytes);
 // A duplicate committed/cancelled step aborts the ENTIRE transaction.
 // The committed marker becomes visible only if the copy and all DDL commit.
 return [...batch.slice(0,i),width,create(),schemaGuard(),
  stmt("INSERT INTO "+RECEIPTS+" (step_id,attempt_id,direction,status) VALUES (?,?,?,'committed')",...ids),
  ...batch.slice(i,-1),read(stepId),batch.at(-1)];
}
// Separate approved recovery-only action for a pending immutable step.
// If migration wins first, the committed marker survives. If cancellation
// wins first, a delayed migration with the same step ID cannot commit.
// Do not confuse a failed HTTP reply with a negative receipt. Do not remove
// markers while delayed requests could exist. No automatic cancel or retry.
export function settleConcurrentCounterBatch(step){
 const ids=identity(step);
 return [stmt("CREATE TABLE "+GUARD+" (ok INTEGER NOT NULL CHECK(ok=1))"),
  create(),schemaGuard(),
  stmt("INSERT INTO "+RECEIPTS+" (step_id,attempt_id,direction,status) VALUES (?,?,?,'cancelled') ON CONFLICT(step_id) DO NOTHING",...ids),
  stmt("INSERT INTO "+GUARD+"(ok) SELECT CASE WHEN EXISTS (SELECT 1 FROM "+RECEIPTS+" WHERE step_id=? AND attempt_id=? AND direction=?) THEN 1 ELSE 0 END",...ids),
  read(step.stepId),stmt("DROP TABLE "+GUARD)];
}
export function validateConcurrentReceipt(row,step){
 const [id,attempt,direction]=identity(step);
 assert.ok(row?.step_id===id&&row.attempt_id===attempt&&row.direction===direction&&['committed','cancelled'].includes(row.status),'RECEIPT_IDENTITY');
 const layout=actualLayout(row.tableSql);
 const expected=(direction==='forward')===(row.status==='committed')?'without-rowid':'rowid';
 assert.equal(layout,expected,'RECEIPT_LAYOUT_DRIFT');
 // Cancellation preserves the exact approved source definition, including
 // formatting. Never derive this pin from the receipt being validated.
 const indexPin=row.status==='cancelled'?step.expectedIndexSql:createCounterIndex;
 assert.ok(typeof indexPin==='string'&&indexPin.trim().length>0,'RECEIPT_SOURCE_INDEX_PIN_REQUIRED');
 assert.equal(row.indexSql,indexPin,'RECEIPT_INDEX_DRIFT');
 return {stepId:id,attemptId:attempt,direction,status:row.status,layout};
}
