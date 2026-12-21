// Only audit findings 1-3. No network, D1 writes or previous physical QA replay.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {LIMITS as L,ADMISSION_SNAPSHOT_SQL,actualLayout,remainingBudget,assessAdmission,boundedMigrationBatch} from './lib/auth-counter-rollout-admission-20261201.mjs';
import {createCounterTable,createCounterIndex} from './lib/auth-counter-layout-migration-20261201.mjs';
const fixtures=JSON.parse(execFileSync('python3',['-c',String.raw`
import sqlite3, json, sys
x=json.load(sys.stdin)
out=[]
for ddl in x['schemas']:
    c=sqlite3.connect(':memory:')
    c.row_factory=sqlite3.Row
    c.execute(ddl)
    out.append(dict(c.execute(x['sql'],(0,)).fetchone()))
    c.execute("INSERT INTO api_rate_limits VALUES ('u','a','b',0,1,0)")
    out.append(dict(c.execute(x['sql'],(1,)).fetchone()))
    c.close()
print(json.dumps(out))
`],{input:JSON.stringify({sql:ADMISSION_SNAPSHOT_SQL,schemas:[createCounterTable('api_rate_limits',false),createCounterTable('api_rate_limits',true),createCounterTable('"api_rate_limits"',true)]}),encoding:'utf8'}));
assert.deepEqual(fixtures.map(x=>actualLayout(x.tableSql)),['rowid','rowid','without-rowid','without-rowid','without-rowid','without-rowid']);
assert.deepEqual(fixtures.map(x=>x.n),[0,1,0,1,0,1]);
for(const x of [null,undefined,'','CREATE TABLE api_rate_limits (x INTEGER) WITHOUT ROWID',createCounterTable('api_rate_limits',true)+' STRICT'])assert.throws(()=>actualLayout(x),/LAYOUT_SCHEMA/);
const start=1700000000000,now=start+60000;
const db=(role,layout='rowid',rows=53)=>({role,layout,asOf:now,rows,capped:false,maxKeyBytes:41,fileBytes:3000000,rollbackGrowthBound:100,expired:0,hourlyArrivalBound:100});
const initialRows={'preview-rate':53,canonical:53};
const common={rolloutAttempt:{firstStartedAt:start,identityConfirmed:true,initialRows},inventoryComplete:true,compatibleVersionsConfirmed:true,exclusiveMigrationWindowConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000};
const initial=[db('preview-rate'),db('canonical')],mixed=[db('preview-rate','without-rowid',70),db('canonical')],both=[mixed[0],db('canonical','without-rowid',70)];
const evidence=(dbs,direction)=>{const b=remainingBudget(dbs,direction);return {...common,dbs,remainingReadRows:b.read,remainingWriteRows:b.write};};
const step=(role,direction,e,clock=now)=>boundedMigrationBatch({role,direction,evidence:e,now:clock,expectedTableSql:createCounterTable('api_rate_limits',direction==='rollback'),expectedIndexSql:createCounterIndex});
assert.deepEqual(remainingBudget(initial,'forward'),{pending:2,reverse:2,read:140080,write:40000});
assert.deepEqual(remainingBudget(mixed,'forward'),{pending:1,reverse:2,read:130080,write:37000});
assert.deepEqual(remainingBudget(both,'rollback'),{pending:0,reverse:2,read:40000,write:14000});
assert.deepEqual(remainingBudget(mixed,'rollback'),{pending:0,reverse:1,read:20000,write:7000});
assert.doesNotThrow(()=>step('preview-rate','forward',evidence(initial,'forward')));
assert.throws(()=>step('canonical','forward',evidence(initial,'forward')),/PREVIEW_FIRST/);
assert.doesNotThrow(()=>step('canonical','forward',evidence(mixed,'forward')));
assert.throws(()=>step('canonical','forward',{...evidence(mixed,'forward'),remainingReadRows:130079}),/READ_HEADROOM/);
assert.throws(()=>step('canonical','forward',{...evidence(mixed,'forward'),remainingWriteRows:36999}),/WRITE_HEADROOM/);
assert.throws(()=>step('preview-rate','rollback',evidence(both,'rollback')),/CANONICAL_ROLLBACK_FIRST/);
assert.doesNotThrow(()=>step('canonical','rollback',evidence(both,'rollback')));
assert.doesNotThrow(()=>step('preview-rate','rollback',evidence(mixed,'rollback')));
assert.throws(()=>step('preview-rate','rollback',{...evidence(mixed,'rollback'),remainingWriteRows:6999}),/WRITE_HEADROOM/);
assert.throws(()=>step('canonical','forward',{...evidence(mixed,'forward'),dbs:[{...mixed[0],layout:null},mixed[1]]}),/LAYOUT/);
assert.throws(()=>step('canonical','forward',{...evidence(mixed,'forward'),rolloutAttempt:undefined}),/FIRST_TRANSITION_TIME_REQUIRED/);
assert.throws(()=>step('canonical','forward',{...evidence(mixed,'forward'),rolloutAttempt:{...common.rolloutAttempt,firstStartedAt:now+1}}),/FIRST_TRANSITION_TIME_REQUIRED/);
assert.throws(()=>step('canonical','forward',{...evidence(mixed,'forward'),rolloutAttempt:{...common.rolloutAttempt,identityConfirmed:false}}),/ATTEMPT_NOT_PINNED/);
const refresh=(e,clock)=>({...e,dbs:e.dbs.map(d=>({...d,asOf:clock}))});
const last=start+L.rollbackWindowMs-3*L.qaMaxWallMs;
assert.doesNotThrow(()=>step('canonical','forward',refresh(evidence(mixed,'forward'),last),last));
assert.throws(()=>step('canonical','forward',refresh(evidence(mixed,'forward'),last+1),last+1),/ROLLBACK_WINDOW_EXHAUSTED/);
const expired=start+L.rollbackWindowMs+1;
assert.throws(()=>step('canonical','forward',refresh(evidence(mixed,'forward'),expired),expired),/ROLLBACK_WINDOW_EXHAUSTED/);
assert.doesNotThrow(()=>step('preview-rate','rollback',refresh({...evidence(mixed,'rollback'),rolloutAttempt:undefined},expired),expired));
const growth=(rows,bound)=>({...evidence(mixed,'forward'),dbs:[{...mixed[0],rows,rollbackGrowthBound:bound},mixed[1]]});
assert.doesNotThrow(()=>step('canonical','forward',growth(452,101)));
assert.throws(()=>step('canonical','forward',growth(452,102)),/ROLLBACK_RESERVE/);
assert.throws(()=>step('canonical','forward',growth(553,0)),/ROLLBACK_RESERVE/);
assert.doesNotThrow(()=>step('preview-rate','rollback',{...evidence(mixed,'rollback'),dbs:[{...mixed[0],rows:553,rollbackGrowthBound:0},mixed[1]]}));
assert.throws(()=>step('preview-rate','forward',{...evidence(initial,'forward'),dbs:[{...initial[0],rows:54},initial[1]]}),/INITIAL_ROW_BASELINE_DRIFT/);
console.log('AUDIT_DELTA_ACTUAL_SCHEMA_REMAINING_BUDGET_PINNED_WINDOW=PASS; LIVE_WRITES=0; DEPLOY=0');
