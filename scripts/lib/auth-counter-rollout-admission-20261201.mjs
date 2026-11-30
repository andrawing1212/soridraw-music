// Source-only rollout admission. Never connects to D1 or deploys anything.
// Numbers below are conservative proposed admission limits, not provider guarantees.
import assert from 'node:assert/strict';
import {migrationBatch,createCounterTable} from './auth-counter-layout-migration-20261201.mjs';
export const LIMITS=Object.freeze({
 forwardRows:500,reverseRows:1000,keyBytes:1024,rollbackGrowth:500,
 dbBytes:16_000_000,reserveBytesPerDb:64_000_000,freeDbBytes:500_000_000,
 freeAccountBytes:5_000_000_000,forwardRead:10000,forwardWrite:3000,
 reverseRead:20000,reverseWrite:7000,cleanupCapacity:5000,
 hourlyArrival:500,cleanupBacklog:1000,rollbackWindowMs:3600000,
 qaMaxWallMs:15000,snapshotMaxAgeMs:300000
});
const roles=['preview-rate','canonical'];
const integer=(n)=>Number.isSafeInteger(n)&&n>=0;
// Read schema and bounded aggregates in one SQLite statement/snapshot. No DDL.
export const ADMISSION_SNAPSHOT_SQL="SELECT COUNT(*) AS n, COALESCE(MAX(length(CAST(scope AS BLOB))+length(CAST(subject AS BLOB))+length(CAST(action AS BLOB))),0) AS keyBytes, COALESCE(SUM(CASE WHEN updated_at < ? THEN 1 ELSE 0 END),0) AS expired, (SELECT sql FROM sqlite_schema WHERE type='table' AND name='api_rate_limits') AS tableSql FROM (SELECT scope,subject,action,updated_at FROM api_rate_limits LIMIT 1001)";
const normalize=s=>s.toLowerCase().replace(/[\s"\x60\[\]]/g,'').replace(/;$/,'');
export function actualLayout(sql){
 assert.ok(typeof sql==='string'&&sql.length>0,'LAYOUT_SCHEMA_UNAVAILABLE');
 const s=normalize(sql);
 if(s===normalize(createCounterTable('api_rate_limits',false)))return 'rowid';
 if(s===normalize(createCounterTable('api_rate_limits',true)))return 'without-rowid';
 throw Error('LAYOUT_SCHEMA_UNKNOWN');
}
export function remainingBudget(dbs,direction){
 assert.ok(Array.isArray(dbs)&&dbs.length===2&&roles.every(r=>dbs.filter(d=>d?.role===r).length===1),'DB_ROLES');
 assert.ok(dbs.every(d=>['rowid','without-rowid'].includes(d.layout)),'LAYOUT_UNKNOWN');
 assert.ok(['forward','rollback'].includes(direction),'INVALID_DIRECTION');
 const changed=dbs.filter(d=>d.layout==='without-rowid').length;
 const pending=direction==='forward'?2-changed:0;
 const reverse=direction==='forward'?2:changed;
 const cleanup=direction==='forward'?4:0;
 const L=LIMITS;
 return {pending,reverse,read:pending*L.forwardRead+reverse*L.reverseRead+cleanup*(4*L.cleanupCapacity+20),write:pending*L.forwardWrite+reverse*L.reverseWrite+cleanup*L.cleanupCapacity};
}
export function assessAdmission(input,now,{direction='forward',role}={}){
 const rollback=direction==='rollback';
 const fail=[];
 const require=(v,why)=>{if(!v)fail.push(why);};
 const L=LIMITS;
 require(integer(now),'CLOCK_UNKNOWN');
 require(input?.inventoryComplete===true,'EXTERNAL_ACCESSOR_INVENTORY_UNCONFIRMED');
 require(input?.compatibleVersionsConfirmed===true,'COMPATIBLE_VERSIONS_NOT_ACTIVE');
 require(input?.exclusiveMigrationWindowConfirmed===true,'WRITER_AND_DEPLOY_FENCE_UNCONFIRMED');
 require(input?.temporarySpaceAndQuotaConfirmed===true,'TEMP_SPACE_AND_ACCOUNT_QUOTA_UNCONFIRMED');
 if(!rollback){
  require(input?.cleanupOwnerRuntimeConfirmed===true,'CLEANUP_OWNER_RUNTIME_UNCONFIRMED');
  require(input?.growthBoundConfirmed===true,'FUTURE_GROWTH_BOUND_UNCONFIRMED');
 }
 require(input?.accountUsageFreshAndComplete===true,'ACCOUNT_USAGE_UNCONFIRMED');
 const account=input?.accountBytes,read=input?.remainingReadRows,write=input?.remainingWriteRows;
 let budget=null;
 try{budget=remainingBudget(input?.dbs,direction);}catch{fail.push('DB_ROLES_OR_LAYOUT_UNKNOWN');}
 require(budget!==null&&integer(account)&&account+budget.reverse*L.reserveBytesPerDb<=L.freeAccountBytes,'ACCOUNT_STORAGE_HEADROOM');
 require(budget!==null&&integer(read)&&read>=budget.read,'ACCOUNT_READ_HEADROOM');
 require(budget!==null&&integer(write)&&write>=budget.write,'ACCOUNT_WRITE_HEADROOM');
 // A durable attempt record is pinned BEFORE the first forward batch is sent.
 // The timestamp is conservatively the dispatch start, never refreshed per DB.
 const attempt=input?.rolloutAttempt;
 if(!rollback){
  // An inverted layout is recovery-only, never an admissible forward state.
  require(!(input?.dbs?.find?.(d=>d.role==='preview-rate')?.layout==='rowid'&&input?.dbs?.find?.(d=>d.role==='canonical')?.layout==='without-rowid'),'INVERTED_LAYOUT_RECOVERY_ONLY');
  const start=attempt?.firstStartedAt;
  const valid=integer(start)&&start>0&&integer(now)&&start<=now;
  require(valid,'FIRST_TRANSITION_TIME_REQUIRED');
  // Leave time for every remaining forward and possible reverse batch.
  require(valid&&budget!==null&&budget.pending>0&&now-start+(budget.pending+budget.reverse)*L.qaMaxWallMs<=L.rollbackWindowMs,'ROLLBACK_WINDOW_EXHAUSTED');
  require(roles.every(r=>integer(attempt?.initialRows?.[r])&&attempt.initialRows[r]<=L.forwardRows),'INITIAL_ROW_BASELINE_REQUIRED');
  require(attempt?.identityConfirmed===true,'ROLLOUT_ATTEMPT_NOT_PINNED');
 }
 for(const r of roles){
  const d=input?.dbs?.find?.(x=>x.role===r);
  if(!d){fail.push(r+':MISSING');continue;}
  const cap=d.layout==='without-rowid'?L.reverseRows:L.forwardRows;
  require(['rowid','without-rowid'].includes(d.layout),r+':LAYOUT');
  require(integer(d.asOf)&&integer(now)&&now>=d.asOf&&now-d.asOf<=L.snapshotMaxAgeMs,r+':STALE_SNAPSHOT');
  // A non-target legacy DB cannot block recovery of a changed DB by growing.
  if(rollback&&r!==role)continue;
  require(integer(d.rows)&&d.rows<=cap&&d.capped===false,r+':ROW_CAP');
  require(integer(d.maxKeyBytes)&&d.maxKeyBytes<=L.keyBytes,r+':KEY_WIDTH');
  require(integer(d.fileBytes)&&d.fileBytes<=L.dbBytes&&d.fileBytes+L.reserveBytesPerDb<=L.freeDbBytes,r+':STORAGE_HEADROOM');
  if(!rollback){
   const initial=attempt?.initialRows?.[r];
   const used=integer(initial)&&integer(d.rows)?Math.max(0,d.rows-initial):NaN;
   // First step pins both fresh baselines. Later steps use the SAME record;
   // current row counts cannot silently reset already consumed recovery room.
   if(budget?.pending===2)require(d.rows===initial,r+':INITIAL_ROW_BASELINE_DRIFT');
   else require(integer(attempt?.firstStartedAt)&&d.asOf>=attempt.firstStartedAt,r+':POST_TRANSITION_SNAPSHOT_REQUIRED');
   require(integer(used)&&used<L.rollbackGrowth&&integer(d.rollbackGrowthBound)&&used+d.rollbackGrowthBound<=L.rollbackGrowth&&integer(d.rows)&&d.rows+d.rollbackGrowthBound<=L.reverseRows,r+':ROLLBACK_RESERVE');
   require(integer(d.expired)&&integer(d.rows)&&d.expired<=d.rows&&d.expired<=L.cleanupBacklog,r+':BACKLOG');
   require(integer(d.hourlyArrivalBound)&&d.hourlyArrivalBound<=L.hourlyArrival&&integer(d.expired)&&d.expired+2*d.hourlyArrivalBound<=L.cleanupCapacity,r+':CLEANUP_RECOVERY');
  }
 }
 return {ready:fail.length===0,reasons:fail,budget};
}
// The existing atomic migration batch is retained. A new atomic guard checks
// width AFTER its bounded count guard, before copying rows. No remote executor.
export function boundedMigrationBatch({role,direction,evidence,now,expectedTableSql,expectedIndexSql}){
 assert.ok(roles.includes(role)&&['forward','rollback'].includes(direction),'INVALID_STEP');
 const status=assessAdmission(evidence,now,{direction,role});
 assert.ok(status.ready,status.reasons.join(';'));
 const d=evidence.dbs.find(x=>x.role===role);
 const expected=direction==='forward'?'rowid':'without-rowid';
 assert.equal(d.layout,expected,'STEP_LAYOUT_DRIFT');
 // Enforce preview-first for forward; canonical-first for rollback when both changed.
 const other=evidence.dbs.find(x=>x.role!==role);
 if(direction==='forward'&&role==='canonical')assert.equal(other.layout,'without-rowid','PREVIEW_FIRST');
 if(direction==='rollback'&&role==='preview-rate')assert.equal(other.layout,'rowid','CANONICAL_ROLLBACK_FIRST');
 const maxRows=direction==='forward'?LIMITS.forwardRows:LIMITS.reverseRows;
 const batch=migrationBatch({from:expected,expectedTableSql,expectedIndexSql,maxRows});
 const i=batch.findIndex(x=>x.sql.startsWith('CREATE TABLE api_rate_limits_w2_stage_'));
 assert.equal(i,3,'ATOMIC_BATCH_SHAPE_DRIFT');
 const width={sql:'INSERT INTO api_rate_limits_w2_guard_20261201(ok) SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM api_rate_limits WHERE length(CAST(scope AS BLOB))+length(CAST(subject AS BLOB))+length(CAST(action AS BLOB)) > ?) THEN 1 ELSE 0 END',params:[LIMITS.keyBytes]};
 return [...batch.slice(0,i),width,...batch.slice(i)];
}
