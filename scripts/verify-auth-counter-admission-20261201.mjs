import assert from 'node:assert/strict';
import {LIMITS as L,assessAdmission,boundedMigrationBatch} from './lib/auth-counter-rollout-admission-20261201.mjs';
import {createCounterTable,createCounterIndex} from './lib/auth-counter-layout-migration-20261201.mjs';
const now=1700000000000;
const db=(role,layout='rowid')=>({role,layout,asOf:now,rows:53,capped:false,maxKeyBytes:100,fileBytes:3000000,rollbackGrowthBound:500,expired:53,hourlyArrivalBound:243});
const e={inventoryComplete:true,compatibleVersionsConfirmed:true,exclusiveMigrationWindowConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000,remainingReadRows:1000000,remainingWriteRows:100000,dbs:[db('preview-rate'),db('canonical')]};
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
console.log(JSON.stringify({forward,reverse,limits:L}));
