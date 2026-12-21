import assert from 'node:assert/strict';
import {LIMITS as L,assessAdmission,boundedMigrationBatch} from './lib/auth-counter-rollout-admission-20261201.mjs';
import {createCounterTable,createCounterIndex} from './lib/auth-counter-layout-migration-20261201.mjs';
const now=1700000000000;
const db=(role,layout='rowid')=>({role,layout,asOf:now,rows:53,capped:false,maxKeyBytes:100,fileBytes:3000000,rollbackGrowthBound:500,expired:53,hourlyArrivalBound:243});
const e={rolloutAttempt:{firstStartedAt:now,identityConfirmed:true,initialRows:{'preview-rate':53,canonical:53}},inventoryComplete:true,compatibleVersionsConfirmed:true,exclusiveMigrationWindowConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000,remainingReadRows:1000000,remainingWriteRows:100000,dbs:[db('preview-rate'),db('canonical')]};
assert.equal(assessAdmission(e,now).ready,true);
for(const key of ['inventoryComplete','compatibleVersionsConfirmed','exclusiveMigrationWindowConfirmed','temporarySpaceAndQuotaConfirmed','cleanupOwnerRuntimeConfirmed','growthBoundConfirmed','accountUsageFreshAndComplete']){
 assert.equal(assessAdmission({...e,[key]:false},now).ready,false,key);
}
for(const [key,value] of [['rows',501],['maxKeyBytes',1025],['rollbackGrowthBound',501],['expired',1001],['hourlyArrivalBound',501],['fileBytes',16000001],['capped',true],['asOf',now-300001]]){
 assert.equal(assessAdmission({...e,dbs:[{...e.dbs[0],[key]:value},e.dbs[1]]},now).ready,false,key);
}
const options=(role,direction,evidence)=>({role,direction,evidence,now,expectedTableSql:createCounterTable('api_rate_limits',direction==='rollback'),expectedIndexSql:createCounterIndex});
assert.throws(()=>boundedMigrationBatch(options('canonical','forward',e)),/PREVIEW_FIRST/);
const forward=boundedMigrationBatch(options('preview-rate','forward',e));
assert.equal(forward[3].params[0],1024);
assert.match(forward[3].sql,/length\(CAST\(scope AS BLOB\)\)/);
const mixed={...e,dbs:[db('preview-rate','without-rowid'),db('canonical')]};
assert.doesNotThrow(()=>boundedMigrationBatch(options('canonical','forward',mixed)));
const both={...e,dbs:[db('preview-rate','without-rowid'),db('canonical','without-rowid')]};
assert.throws(()=>boundedMigrationBatch(options('preview-rate','rollback',both)),/CANONICAL_ROLLBACK_FIRST/);
assert.doesNotThrow(()=>boundedMigrationBatch(options('canonical','rollback',both)));
const reverse=boundedMigrationBatch(options('preview-rate','rollback',mixed));
assert.equal(reverse[2].params[0],1001);
// Incident recovery must not depend on a healthy cleanup owner or future growth forecast.
const incident={...both,cleanupOwnerRuntimeConfirmed:false,growthBoundConfirmed:false,remainingReadRows:40000,remainingWriteRows:14000,dbs:[{...both.dbs[0],rows:850,expired:850},{...both.dbs[1],rows:1000,expired:1000,rollbackGrowthBound:500,hourlyArrivalBound:9000}]};
assert.equal(assessAdmission(incident,now).ready,false);
assert.doesNotThrow(()=>boundedMigrationBatch(options('canonical','rollback',incident)));
assert.throws(()=>boundedMigrationBatch(options('canonical','rollback',{...incident,dbs:[incident.dbs[0],{...incident.dbs[1],rows:1001}]})),/ROW_CAP/);
assert.throws(()=>boundedMigrationBatch(options('canonical','rollback',{...incident,exclusiveMigrationWindowConfirmed:false})),/FENCE/);
const recoveredCanonical={...incident,dbs:[incident.dbs[0],{...incident.dbs[1],layout:'rowid',rows:1500}]};
assert.doesNotThrow(()=>boundedMigrationBatch(options('preview-rate','rollback',recoveredCanonical)));
console.log(JSON.stringify({forward,reverse,limits:L}));
